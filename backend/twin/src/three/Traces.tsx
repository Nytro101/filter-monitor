import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SEGS, TRACE_MATS, TOP, BOARD_Z, pinWorld, compWorld } from './Board'
import { boardLift } from './explode'
import { wireEnds, wirePoint } from './Unit'
import { E, netI, updateModel } from '../circuit/model'
import { CSTEPS, NET_INFO, type NetClass } from '../data/circuit'
import { COMP, HARNESS, NETS, NET_OF, NET_BY } from '../pcb/design'
import { anim, store } from '../store'

type Route = { net: string; cls: NetClass; pts: THREE.Vector3[]; cum: number[]; len: number }
const routes: Route[] = SEGS.map((s) => {
  const pts = s.pts.map(([x, z]) => new THREE.Vector3(x, TOP + 0.03, z + BOARD_Z))
  const cum = [0]
  for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + pts[k].distanceTo(pts[k - 1]))
  return { net: s.net, cls: s.cls, pts, cum, len: cum[cum.length - 1] }
})
function pointAt(r: Route, s: number, out: THREE.Vector3) {
  const d = s * r.len
  for (let k = 1; k < r.pts.length; k++) {
    if (d <= r.cum[k] || k === r.pts.length - 1) {
      const t = (d - r.cum[k - 1]) / Math.max(1e-6, r.cum[k] - r.cum[k - 1])
      return out.copy(r.pts[k - 1]).lerp(r.pts[k], Math.min(1, Math.max(0, t)))
    }
  }
  return out.copy(r.pts[0])
}
const frac = (i: number) => (i > 0 ? Math.min(1, Math.max(0.12, Math.log10(i / 1e-7) / 6.5)) : 0)
// current flows away from the source pin of each net; low-side nets (coils, ULN outputs) flow toward the switch
const REVERSE = new Set(['VB_COIL', 'VA_COIL', 'PG_COIL', 'BAR_K', 'UV_K', 'PUMP_K', 'PD1', 'PD2', 'PDREF', 'PDFL'])

const MAXP = 1800
const WIRE_DOTS = 8
const tmpC = new THREE.Color()

export function CircuitLayer() {
  const group = useRef<THREE.Group>(null)
  const inst = useRef<THREE.InstancedMesh>(null)
  const wdots = useRef<THREE.InstancedMesh>(null)
  const slots = useMemo(() => {
    const s: { r: number; o: number }[] = []
    routes.forEach((r, ri) => { const n = Math.max(2, Math.round(r.len / 0.28)); for (let i = 0; i < n; i++) s.push({ r: ri, o: i / n }) })
    return s.slice(0, MAXP)
  }, [])
  const phase = useRef(new Float32Array(routes.length))
  const wphase = useRef(new Float32Array(HARNESS.length))
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), v: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), z: new THREE.Matrix4().makeScale(0, 0, 0) }), [])

  useFrame((_, dt) => {
    const s = store.get()
    if (group.current) group.current.position.y = boardLift(anim.explode)
    const circuit = s.mode === 'circuit'
    const selNet = s.selPin ? NET_OF[s.selPin] : null
    const focus = circuit ? new Set<string>(CSTEPS[s.cstep].nets) : null
    const slow = s.slow ? 0.25 : 1
    // trace glow: by step in circuit mode, by selected net in inspect mode
    for (const n of NETS) {
      const m = TRACE_MATS[n.name]
      if (n.cls === 'gnd') continue
      const i = netI(n.name), f = frac(i)
      let t = 0
      if (circuit) t = focus!.has(n.cls) ? 0.18 + 1.3 * f : 0.03
      if (selNet) t = n.name === selNet ? 1.2 + 0.5 * Math.sin(anim.time * 5) : circuit ? t * 0.4 : 0
      m.emissiveIntensity += (t - m.emissiveIntensity) * Math.min(1, dt * 8)
    }
    const showDots = circuit || !!selNet
    const m = inst.current
    if (m) {
      let n = 0
      routes.forEach((r, ri) => { phase.current[ri] = (phase.current[ri] + (dt * slow * (0.3 + 2.0 * frac(netI(r.net))) * (REVERSE.has(r.net) ? -1 : 1)) / Math.max(0.3, r.len) + 10) % 1 })
      if (showDots) for (const sl of slots) {
        const r = routes[sl.r], f = frac(netI(r.net))
        const on = selNet ? r.net === selNet : focus!.has(r.cls)
        if (!on || f <= 0 || sl.o > 0.2 + f * 0.8) continue
        pointAt(r, (sl.o + phase.current[sl.r]) % 1, tmp.v)
        const sc = 0.5 + f * 0.7
        tmp.m.makeScale(sc, sc, sc).setPosition(tmp.v)
        m.setMatrixAt(n, tmp.m)
        m.setColorAt(n, tmpC.set(NET_INFO[r.cls].color).multiplyScalar(1.3 + 1.6 * f))
        n++
      }
      for (let i = n; i < MAXP; i++) m.setMatrixAt(i, tmp.z)
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    // current along the harness wires
    const w = wdots.current
    if (w) {
      let n = 0
      HARNESS.forEach((wire, wi) => {
        const net = NET_OF[wire.pin]
        if (!net || !showDots) return
        const cls = NET_BY[net].cls
        const on = selNet ? net === selNet : cls !== 'gnd' && focus!.has(cls as NetClass)
        const f = frac(netI(net))
        if (!on || f <= 0 || cls === 'gnd') return
        if ((wire.land.ex === 'pod' && !s.isef) || (wire.land.ex === 'pump' && !s.pitcher)) return
        wphase.current[wi] = (wphase.current[wi] + dt * slow * (0.15 + 0.7 * f) * (REVERSE.has(net) ? -1 : 1) + 10) % 1
        wireEnds(wire, anim.explode, tmp.a, tmp.b)
        const idx = parseInt(wire.pin.split('.')[1], 10) - 1
        for (let k = 0; k < WIRE_DOTS && n < w.count; k++) {
          wirePoint(wire, idx, tmp.a, tmp.b, (k / WIRE_DOTS + wphase.current[wi]) % 1, tmp.v)
          tmp.m.makeScale(0.6 + f * 0.6, 0.6 + f * 0.6, 0.6 + f * 0.6).setPosition(tmp.v)
          w.setMatrixAt(n, tmp.m)
          w.setColorAt(n, tmpC.set(NET_INFO[cls as NetClass].color).multiplyScalar(1.3 + 1.6 * f))
          n++
        }
      })
      for (let i = n; i < w.count; i++) w.setMatrixAt(i, tmp.z)
      w.instanceMatrix.needsUpdate = true
      if (w.instanceColor) w.instanceColor.needsUpdate = true
    }
  })

  return (
    <>
      <group ref={group}>
        <instancedMesh ref={inst} args={[undefined, undefined, MAXP]} frustumCulled={false} renderOrder={8}>
          <sphereGeometry args={[0.04, 8, 6]} />
          <meshBasicMaterial toneMapped={false} transparent depthWrite={false} />
        </instancedMesh>
      </group>
      <instancedMesh ref={wdots} args={[undefined, undefined, HARNESS.length * WIRE_DOTS]} frustumCulled={false} renderOrder={8}>
        <sphereGeometry args={[0.055, 8, 6]} />
        <meshBasicMaterial toneMapped={false} transparent depthWrite={false} />
      </instancedMesh>
      <MeterProbe />
      <FlybackGlow />
    </>
  )
}

/** red meter probe resting on whichever pin is being measured */
function MeterProbe() {
  const tip = useRef<THREE.Group>(null)
  useFrame(() => {
    const s = store.get(), g = tip.current
    if (!g) return
    g.visible = !!s.probe && s.mode !== 'teardown'
    if (s.probe) { pinWorld(s.probe, anim.explode, g.position, 0.02); g.position.y += Math.sin(anim.time * 3) * 0.02 }
  })
  return (
    <group ref={tip} visible={false}>
      <mesh position={[0, 0.16, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.03, 0.3, 12]} /><meshStandardMaterial color="#c9ced3" metalness={1} roughness={0.25} /></mesh>
      <mesh position={[0, 0.62, 0]}><cylinderGeometry args={[0.055, 0.04, 0.65, 16]} /><meshStandardMaterial color="#d4332a" roughness={0.35} /></mesh>
      <mesh position={[0, 1.6, 0]}><cylinderGeometry args={[0.016, 0.016, 1.3, 8]} /><meshStandardMaterial color="#d4332a" roughness={0.5} /></mesh>
    </group>
  )
}

/** flyback diodes flash when their coil switches off */
function FlybackGlow() {
  const refs = useRef<(THREE.Mesh | null)[]>([])
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const f = [E.fly.vb, E.fly.va, E.fly.ping]
    ;['D3', 'D4', 'D5'].forEach((ref, i) => {
      const m = refs.current[i]
      if (!m) return
      compWorld(COMP[ref], anim.explode, v)
      m.position.set(v.x, v.y + 0.16, v.z)
      ;(m.material as THREE.MeshBasicMaterial).color.setRGB(3.2 * f[i], 0.4 * f[i], 1.0 * f[i])
      m.visible = f[i] > 0.01
    })
  })
  return <>{[0, 1, 2].map((i) => (
    <mesh key={i} ref={(m) => { refs.current[i] = m }} rotation={[0, 0, Math.PI / 2]} visible={false}>
      <cylinderGeometry args={[0.17, 0.17, 0.56, 20]} />
      <meshBasicMaterial toneMapped={false} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  ))}</>
}

/** runs the electrical model every frame */
export function ModelDriver() {
  useFrame((_, dt) => updateModel(dt * (store.get().slow ? 0.25 : 1)))
  return null
}
