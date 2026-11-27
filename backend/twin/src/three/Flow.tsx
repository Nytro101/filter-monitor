import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CURVES, FLOWS, CELL, XCURVES, XFLOWS, FILTER } from './paths'
import { SIM, SPEEDS, stepSim, notify } from '../sim/sim'
import { LIVE } from '../sim/live'
import { anim, store } from '../store'
import { canvasTexture } from './materials'

const MAX = 1800
type Kind = 'before' | 'after' | 'drain'
type P = { path: string; u: number; len: number; s: number; j: THREE.Vector3; kind: Kind; d: number; a: number; salt: boolean; leak: boolean; fine: boolean; v: number }
const COL = {
  before: new THREE.Color(1.7, 1.05, 0.38),
  after: new THREE.Color(0.35, 1.45, 1.15),
  drain: new THREE.Color(0.75, 0.95, 1.25),
}
const KAOLIN = new THREE.Color(1.25, 0.82, 0.45)
const SALT = new THREE.Color(2.6, 2.6, 2.6)
const FINE = new THREE.Color(0.08, 0.07, 0.06)
const ALL: Record<string, THREE.CurvePath<THREE.Vector3>> = { ...CURVES, ...XCURVES }
const LEN = Object.fromEntries(Object.entries(ALL).map(([k, c]) => [k, c.getLength()]))
const SAMPLE = new Set(['sampleA', 'sampleB', 'drain', 'xDrain', 'xDrainFall'])

/** water particles through the manifold, and in Simulate mode the whole tap → filter → bucket chain */
export function Flow() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const parts = useRef<P[]>([])
  const acc = useRef({ a: 0, b: 0, salt: 0 })
  const tmpM = useMemo(() => new THREE.Matrix4(), [])
  const tmpV = useMemo(() => new THREE.Vector3(), [])
  const tmpC = useMemo(() => new THREE.Color(), [])
  const zero = useMemo(() => new THREE.Matrix4().makeScale(0, 0, 0), [])

  const spawn = (path: string, kind: Kind, d = 0, salt = false) => {
    if (parts.current.length >= MAX) return
    parts.current.push({ path, u: 0, len: LEN[path], s: 0.75 + Math.random() * 0.5, j: new THREE.Vector3((Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.18), kind, d, a: Math.random() * Math.PI * 2, salt, leak: false, fine: false, v: 0.7 + Math.random() * 0.6 })
  }

  useFrame((_, dt) => {
    const m = mesh.current
    if (!m) return
    const st = store.get()
    const simMode = st.mode === 'simulate'
    const v = SIM.vis
    const paused = simMode && SPEEDS[SIM.speed].v === 0
    const on = st.flow && !st.pitcher && !paused
    const fk = simMode ? 0.45 + 0.55 * Math.min(1.2, v.flow / 1.9) : 1
    if (simMode) {
      if (on && !v.outClosed) {
        acc.current.a += dt * 45 * fk
        const dirty = v.pulseUntil > SIM.clock ? 1 : Math.min(0.6, v.turbIn / 6)
        while (acc.current.a > 1) { acc.current.a--; spawn('xTap', 'before', dirty) }
      }
      const salt = v.salt
      if (salt && on && salt.n > 0) {
        acc.current.salt += dt * 220
        while (acc.current.salt > 1 && salt.n > 0) { acc.current.salt--; salt.n--; spawn('xTap', 'before', 0, true) }
      }
    } else if (on) {
      acc.current.a += dt * 10
      acc.current.b += dt * 10
      while (acc.current.a > 1) { acc.current.a--; spawn('in', 'before') }
      while (acc.current.b > 1) { acc.current.b--; spawn('fromFilter', 'after') }
    }
    const list = parts.current
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]
      const isX = p.path[0] === 'x'
      if (!simMode && isX) { list.splice(i, 1); continue }
      const sample = SAMPLE.has(p.path)
      const xf = isX ? XFLOWS[p.path] : null
      let speed = (sample ? 2.0 : isX ? 15 : 3.4) * (on ? 1 : 0) * (st.slow ? 0.35 : 1)
      if (simMode) {
        if (!sample) speed *= fk * (v.outClosed ? 0 : 1)
        if (xf?.slow) speed *= xf.slow * (p.salt ? p.v / (1 + v.cake * 0.8) : 1)
        if (xf?.grav) speed = (on ? 1 : 0) * (12 + 70 * p.u)
      }
      p.u += (speed * dt) / p.len
      if (p.u >= 1) {
        let next: string | null = null
        switch (p.path) {
          case 'xTap': next = 'in'; break
          case 'in': next = anim.vb > 0.5 && Math.random() < 0.35 ? 'sampleB' : 'toFilter'; break
          case 'toFilter': next = simMode ? 'xToFilter' : null; break
          case 'xToFilter':
            if (v.leakKind && Math.random() < Math.max(0.04, v.f) * 1.6) { next = v.leakKind === 'bypass' ? 'xBypass' : 'xGap'; p.leak = true }
            else next = 'xFilter'
            break
          case 'xFilter':
            p.kind = 'after'
            p.d *= 1 - v.eta
            if (!p.salt && Math.random() < v.fines * 0.05) p.fine = true
            next = 'xFromFilter'; break
          case 'xGap': case 'xBypass': next = 'xFromFilter'; break
          case 'xFromFilter': next = 'fromFilter'; break
          case 'fromFilter':
            if (p.salt && v.salt) { v.salt.hits.push(SIM.clock - v.salt.t0) }
            next = anim.va > 0.5 && Math.random() < 0.35 ? 'sampleA' : 'out'; break
          case 'out': next = simMode ? 'xOut' : null; break
          case 'xOut': next = 'xOutFall'; break
          case 'sampleA': case 'sampleB': next = 'drain'; p.kind = 'drain'; break
          case 'drain': next = simMode ? 'xDrain' : null; break
          case 'xDrain': next = 'xDrainFall'; break
        }
        if (!next) { list.splice(i, 1); continue }
        p.path = next; p.u = 0; p.len = LEN[next]
      }
    }
    let n = 0
    for (const p of list) {
      ALL[p.path].getPointAt(Math.min(1, p.u), tmpV)
      const xf = p.path[0] === 'x' ? XFLOWS[p.path] : null
      if (xf?.spin) {
        // spread across the annulus by rotating around the filter axis
        const dy = tmpV.y - FILTER.y, dz = tmpV.z - FILTER.z
        const c = Math.cos(p.a), s = Math.sin(p.a)
        tmpV.y = FILTER.y + dy * c - dz * s
        tmpV.z = FILTER.z + dy * s + dz * c
      }
      tmpV.add(p.j)
      const sc = p.s * (xf ? (xf.spin ? 4.5 : 3.2) : 1) * (p.salt ? 1.1 : 1)
      tmpM.makeScale(sc, sc, sc).setPosition(tmpV)
      m.setMatrixAt(n, tmpM)
      if (p.salt) tmpC.copy(SALT)
      else if (p.fine) tmpC.copy(FINE)
      else tmpC.copy(COL[p.leak && p.kind !== 'drain' ? 'before' : p.kind]).lerp(KAOLIN, Math.min(1, p.d * 1.2))
      m.setColorAt(n, tmpC)
      n++
    }
    for (let i = n; i < MAX; i++) m.setMatrixAt(i, zero)
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  })

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MAX]} frustumCulled={false} renderOrder={5}>
      <sphereGeometry args={[0.085, 10, 8]} />
      <meshBasicMaterial toneMapped={false} transparent opacity={0.95} depthWrite={false} />
    </instancedMesh>
  )
}

const glow = () => canvasTexture('glow', 128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
})

/** IR beam across the cell, scatter halo, and the UV fluorescence flash */
export function Optics() {
  const beam = useRef<THREE.MeshBasicMaterial>(null)
  const halo = useRef<THREE.SpriteMaterial>(null)
  const side = useRef<THREE.MeshBasicMaterial>(null)
  const uvCone = useRef<THREE.MeshBasicMaterial>(null)
  const fl = useRef<THREE.SpriteMaterial>(null)
  const tex = useMemo(() => glow(), [])
  useFrame(() => {
    const b = anim.beam
    const scat = anim.side === 0 ? 1 : 0.28 // before water scatters more than filtered water
    if (beam.current) beam.current.color.setRGB(3.0 * b, 0.35 * b, 0.7 * b)
    if (halo.current) { halo.current.opacity = b * (0.35 + 0.65 * scat); halo.current.color.setRGB(2.2, 1.1, 0.6) }
    if (side.current) side.current.opacity = b * scat * 0.5
    if (uvCone.current) uvCone.current.opacity = anim.uv * 0.45
    if (fl.current) fl.current.opacity = anim.uv * (anim.side === 0 ? 0.9 : 0.45)
  })
  return (
    <group>
      <mesh position={[2.9, CELL.y, CELL.z]} rotation={[0, 0, Math.PI / 2]} renderOrder={6}>
        <cylinderGeometry args={[0.07, 0.07, 1.1, 12, 1, true]} />
        <meshBasicMaterial ref={beam} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <sprite position={CELL.toArray()} scale={[1.1, 1.1, 1]} renderOrder={7}>
        <spriteMaterial ref={halo} map={tex} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0} />
      </sprite>
      {/* scattered light heading to the 90-degree detector */}
      <mesh position={[2.9, CELL.y, CELL.z + 0.3]} rotation={[Math.PI / 2, 0, 0]} renderOrder={6}>
        <coneGeometry args={[0.28, 0.55, 20, 1, true]} />
        <meshBasicMaterial ref={side} color={[2.0, 1.0, 0.5]} toneMapped={false} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[2.9, CELL.y + 0.3, CELL.z]} renderOrder={6}>
        <coneGeometry args={[0.45, 0.7, 24, 1, true]} />
        <meshBasicMaterial ref={uvCone} color={[1.3, 0.5, 2.8]} toneMapped={false} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <sprite position={CELL.toArray()} scale={[1.3, 1.3, 1]} renderOrder={7}>
        <spriteMaterial ref={fl} map={tex} color={[0.5, 1.1, 2.6]} toneMapped={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0} />
      </sprite>
    </group>
  )
}

const smooth = (t: number, a: number, b: number, e = 0.35) => {
  if (t < a - e || t > b + e) return 0
  if (t < a) return (t - (a - e)) / e
  if (t > b) return 1 - (t - b) / e
  return 1
}

/** one measurement cycle every 10 s: V before open, read; V after open, read */
export function CycleClock() {
  useFrame((_, dt) => {
    const st = store.get()
    anim.time += dt
    const sdt = dt * (st.slow ? 0.25 : 1)
    const k = 1 - Math.exp(-dt * 4)
    anim.explode += (st.explode - anim.explode) * k
    if (st.mode === 'simulate') {
      const v = SIM.vis
      SIM.clock += dt
      v.cloud = Math.max(0, v.cloud - dt * 0.22)
      if (v.ping && v.outClosed && SIM.clock - v.ping.t0 > 1.5) { v.outClosed = false; notify() }
      const dur = SPEEDS[SIM.speed].dur
      if (isFinite(dur) && SIM.sim && !SIM.done) {
        const nc = anim.cycle + (dt * 10) / dur
        if (nc >= 10) {
          // a slow frame can cover several cycles; run each one so no reading is skipped
          const n = Math.min(20, Math.floor(nc / 10))
          for (let i = 0; i < n; i++) stepSim()
          anim.cycle = nc % 10
          notify()
        } else anim.cycle = nc
      } else if (LIVE.on) anim.cycle = (anim.cycle + dt) % 10 // live: the valves keep cycling at real speed
    } else if (!st.flow || st.pitcher) { anim.vb = 0; anim.va = 0; anim.beam = 0; anim.uv = 0; return }
    else anim.cycle = (anim.cycle + sdt) % 10
    const t = anim.cycle
    anim.vb = smooth(t, 0.4, 4.2, 0.2)
    anim.va = smooth(t, 5.2, 9.0, 0.2)
    anim.side = t < 5 ? 0 : 1
    anim.beam = smooth(t, 2.2, 3.8, 0.15) + smooth(t, 7.0, 8.6, 0.15)
    anim.uv = st.isef ? smooth(t, 4.0, 4.4, 0.1) + smooth(t, 8.8, 9.2, 0.1) : 0
  })
  return null
}

export { FLOWS }
