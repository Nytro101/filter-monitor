import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { MAT, canvasTexture } from './materials'
import { FILTER, TEE_A, TEE_B, TAP, TAP_END, BUCKET, BUCKET_H, XCURVES } from './paths'
import { anim, useStore } from '../store'
import { SIM, pingP, useSim } from '../sim/sim'
import { useTick } from '../ui/Schematic'

/* Real-scale bench rig around the FM-1 unit (all sizes in cm). */

const FY = FILTER.y, FZ = FILTER.z, FX = (FILTER.x0 + FILTER.x1) / 2, FLEN = FILTER.x1 - FILTER.x0

const glowTex = () => canvasTexture('glow', 128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
})
function benchTex() {
  const t = canvasTexture('bench-speckle', 256, 256, (g, w, h) => {
    g.fillStyle = '#1d2a3a'; g.fillRect(0, 0, w, h)
    const dots = ['#2d3d52', '#16202c', '#3b4d63']
    for (let i = 0; i < 5000; i++) { g.globalAlpha = Math.random() * 0.55; g.fillStyle = dots[i % 3]; const s = 1 + Math.random() * 2.2; g.fillRect(Math.random() * w, Math.random() * h, s, s) }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 3)
  return t
}
function pegTex() {
  const t = canvasTexture('pegboard', 128, 128, (g, w, h) => {
    g.fillStyle = '#16233a'; g.fillRect(0, 0, w, h); g.fillStyle = '#0a1222'
    for (let x = 16; x < w; x += 32) for (let y = 16; y < h; y += 32) { g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill() }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(16, 5)
  return t
}

function Cyl({ r, l, axis = 'y', mat, pos, seg = 32 }: { r: number; l: number; axis?: 'x' | 'y' | 'z'; mat: THREE.Material; pos: [number, number, number]; seg?: number }) {
  const rot: [number, number, number] = axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0]
  return <mesh position={pos} rotation={rot} material={mat} castShadow receiveShadow><cylinderGeometry args={[r, r, l, seg]} /></mesh>
}

function Hose({ name, r = 0.45 }: { name: string; r?: number }) {
  const geo = useMemo(() => { const c = XCURVES[name]; return new THREE.TubeGeometry(c, Math.max(40, Math.round(c.getLength() * 2)), r, 14, false) }, [name, r])
  return <mesh geometry={geo} material={MAT.tube} renderOrder={3} />
}

function Bench() {
  const bm = useMemo(() => new THREE.MeshStandardMaterial({ map: benchTex(), roughness: 0.85 }), [])
  const pm = useMemo(() => new THREE.MeshStandardMaterial({ map: pegTex(), roughness: 0.9 }), [])
  return (
    <group>
      <mesh position={[-2, -1.5, -4]} material={bm} receiveShadow><boxGeometry args={[150, 3, 72]} /></mesh>
      <mesh position={[-2, 25, -40]} material={pm} receiveShadow><planeGeometry args={[150, 53]} /></mesh>
      <mesh position={[-2, 51.5, -39]} material={MAT.graphite}><boxGeometry args={[150, 2, 3]} /></mesh>
    </group>
  )
}

function Tap() {
  const { x, z } = TAP
  return (
    <group>
      <Cyl r={4} l={0.8} mat={MAT.chrome} pos={[x, 0.4, z]} seg={48} />
      <Cyl r={1.5} l={FY + 6} mat={MAT.chrome} pos={[x, (FY + 6) / 2, z]} />
      <mesh position={[x, FY + 6, z]} material={MAT.chrome} castShadow><sphereGeometry args={[1.9, 24, 16]} /></mesh>
      <mesh position={[x, FY + 7.6, z + 2.8]} rotation={[-0.25, 0, 0]} material={MAT.chrome} castShadow><boxGeometry args={[0.8, 0.8, 7]} /></mesh>
      <Cyl r={1.2} l={5} axis="x" mat={MAT.chrome} pos={[x + 2.2, FY, z]} />
      {/* faucet adapter, hose barb to 1/4" tube */}
      <Cyl r={0.9} l={1.6} axis="x" mat={MAT.whitePlastic} pos={[TAP_END.x - 0.4, FY, z]} />
    </group>
  )
}

function BallValve({ pos, open, axis = 'x' }: { pos: [number, number, number]; open: () => boolean; axis?: 'x' | 'z' }) {
  const lever = useRef<THREE.Group>(null)
  useFrame((_, dt) => { if (lever.current) lever.current.rotation.y += ((open() ? 0 : Math.PI / 2) - lever.current.rotation.y) * Math.min(1, dt * 5) })
  return (
    <group position={pos}>
      <mesh material={MAT.brass} castShadow><sphereGeometry args={[1.5, 24, 16]} /></mesh>
      <Cyl r={1.05} l={4.2} axis={axis} mat={MAT.brass} pos={[0, 0, 0]} />
      <Cyl r={0.35} l={1.6} mat={MAT.steel} pos={[0, 1.6, 0]} />
      <group ref={lever} position={[0, 2.4, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[2.6, 0, 0]} material={MAT.red} castShadow><boxGeometry args={[6, 0.5, 1.1]} /></mesh>
      </group>
    </group>
  )
}

function Filter() {
  const cakeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b98d5a', roughness: 1, transparent: true, opacity: 0, depthWrite: false }), [])
  const oringMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.6 }), [])
  const cake = useRef<THREE.Mesh>(null)
  const ring = useRef<THREE.Mesh>(null)
  const cut = useRef(false)
  useFrame((_, dt) => {
    const v = SIM.vis
    cakeMat.opacity += (0.92 * v.cake - cakeMat.opacity) * Math.min(1, dt * 3)
    if (cake.current) cake.current.scale.set(1 + v.cake * 0.05, 1, 1 + v.cake * 0.05)
    const isCut = v.leakKind === 'oring'
    if (isCut !== cut.current && ring.current) {
      cut.current = isCut
      ring.current.geometry.dispose()
      ring.current.geometry = new THREE.TorusGeometry(3.55, 0.32, 12, 48, isCut ? Math.PI * 1.7 : Math.PI * 2)
      oringMat.color.set(isCut ? '#d8432c' : '#111'); oringMat.emissive.set(isCut ? '#ff3b1f' : '#000'); oringMat.emissiveIntensity = isCut ? 0.9 : 0
    }
  })
  const bypassGeo = useMemo(() => new THREE.TubeGeometry(XCURVES.xBypass, 120, 0.62, 16, false), [])
  return (
    <group>
      {/* clear 10" style housing: sump, caps, ports */}
      <mesh position={[FX, FY, FZ]} rotation={[0, 0, Math.PI / 2]} material={MAT.glass} renderOrder={2}><cylinderGeometry args={[FILTER.r, FILTER.r, FLEN - 4, 48, 1, true]} /></mesh>
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <Cyl r={4.7} l={1.4} axis="x" mat={MAT.white} pos={[FX + sx * (FLEN / 2 - 1.4), FY, FZ]} seg={48} />
          <Cyl r={1.0} l={2.2} axis="x" mat={MAT.white} pos={[FX + sx * (FLEN / 2 + 0.1), FY, FZ]} />
          <Cyl r={3.15} l={0.7} axis="x" mat={MAT.grey} pos={[FX + sx * 9.85, FY, FZ]} seg={48} />
        </group>
      ))}
      {/* carbon block (6 cm OD, 19 cm) with its center core */}
      <Cyl r={3.0} l={19} axis="x" mat={MAT.carbon} pos={[FX, FY, FZ]} seg={48} />
      <Cyl r={0.9} l={19.2} axis="x" mat={MAT.blackPlastic} pos={[FX, FY, FZ]} />
      <mesh ref={cake} position={[FX, FY, FZ]} rotation={[0, 0, Math.PI / 2]} material={cakeMat} renderOrder={2}><cylinderGeometry args={[3.12, 3.12, 18.6, 48, 1, true]} /></mesh>
      <mesh ref={ring} position={[FX - 10.4, FY, FZ]} rotation={[0, Math.PI / 2, 0]} material={oringMat}><torusGeometry args={[3.55, 0.32, 12, 48]} /></mesh>
      <mesh position={[FX + 10.4, FY, FZ]} rotation={[0, Math.PI / 2, 0]} material={MAT.blackPlastic}><torusGeometry args={[3.55, 0.32, 12, 48]} /></mesh>
      {/* tees, couplers to the housing ports, bypass loop */}
      {[TEE_A, TEE_B].map((p, i) => (
        <group key={i}>
          <mesh position={p.toArray()} material={MAT.white} castShadow><boxGeometry args={[2.6, 2.6, 2.6]} /></mesh>
          <Cyl r={0.62} l={3} axis="x" mat={MAT.tube} pos={[p.x + (i ? -2.4 : 2.4), FY, FZ]} />
        </group>
      ))}
      <mesh geometry={bypassGeo} material={MAT.tube} renderOrder={3} />
      <BallValve pos={[FX, FY + 13, FZ]} open={() => SIM.vis.leakKind === 'bypass'} />
      {/* saddle stands */}
      {[FX - 8, FX + 8].map((x) => (
        <group key={x}>
          <mesh position={[x, (FY - FILTER.r) / 2, FZ]} material={MAT.graphite} castShadow><boxGeometry args={[1, FY - FILTER.r, 5]} /></mesh>
          <mesh position={[x, 0.15, FZ]} material={MAT.graphite} receiveShadow><boxGeometry args={[3, 0.3, 8]} /></mesh>
          <mesh position={[x, FY - FILTER.r - 0.2, FZ]} material={MAT.graphite}><boxGeometry args={[1.4, 0.8, 6]} /></mesh>
        </group>
      ))}
    </group>
  )
}

function Bucket() {
  const water = useRef<THREE.Mesh>(null)
  useFrame(() => { if (water.current) water.current.position.y = 1 + Math.min(BUCKET_H - 3, (SIM.sim?.Vm ?? 0) / 45) + Math.sin(anim.time * 3) * 0.03 })
  return (
    <group position={BUCKET.toArray()}>
      <mesh position={[0, BUCKET_H / 2, 0]} castShadow receiveShadow><cylinderGeometry args={[8.2, 7, BUCKET_H, 48, 1, true]} /><meshStandardMaterial color="#dfe3e6" roughness={0.5} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, BUCKET_H, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[8.2, 0.25, 8, 64]} /><meshStandardMaterial color="#cfd4d7" roughness={0.5} /></mesh>
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[7, 48]} /><meshStandardMaterial color="#cfd4d7" roughness={0.6} /></mesh>
      <mesh ref={water} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[7.5, 48]} /><meshPhysicalMaterial color="#3c8fd0" roughness={0.05} transparent opacity={0.75} clearcoat={1} /></mesh>
    </group>
  )
}

function KaolinCloud() {
  const m = useRef<THREE.SpriteMaterial>(null)
  const s = useRef<THREE.Sprite>(null)
  const tex = useMemo(glowTex, [])
  useFrame(() => {
    const c = SIM.vis.cloud
    if (m.current) m.current.opacity = c * 0.8
    if (s.current) s.current.scale.set(10 + 8 * (1 - c), 7 + 5 * (1 - c), 1)
  })
  return <sprite ref={s} position={[TAP_END.x + 4, FY, TAP_END.z]}><spriteMaterial ref={m} map={tex} color="#c9a06e" transparent opacity={0} depthWrite={false} /></sprite>
}

/** name labels with live values, like a bench diagram */
function Tags() {
  useTick(150)
  useSim(() => SIM.hist.length)
  const labels = useStore((s) => s.labels)
  if (!labels) return null
  const L = SIM.hist[SIM.hist.length - 1]
  const v = SIM.vis, truth = SIM.truth
  let p1 = L ? L.a.p1 : 0, p2 = L ? L.a.p2 : 0
  if (v.ping && SIM.clock - v.ping.t0 < 6) { const pp = pingP(SIM.clock - v.ping.t0); p1 = pp[0]; p2 = pp[1] }
  const narrow = window.innerWidth < 640
  const tag = (pos: [number, number, number], name: string, val?: string, warn = false) => (
    <Html key={name} position={pos} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
      <div className={'rig-chip' + (warn ? ' warn' : '')}><span>{name}</span>{val && !narrow && <i>{val}</i>}</div>
    </Html>
  )
  const pulse = v.pulseUntil > SIM.clock
  return (
    <>
      {tag([TAP.x, FY + 12, TAP.z], 'Tap, about 55 psi', pulse ? 'kaolin pulse' : truth ? `${(L?.tb.true_turb_ntu ?? 1.2).toFixed(2)} NTU (truth)` : undefined, pulse)}
      {tag([FX, FY + 7.5, FZ], 'Carbon block filter', `${L ? (L.a.p1 - L.a.p2).toFixed(1) : '--'} psi drop · cake ${Math.round(v.cake * 100)}%`)}
      {tag([FX, FY + 18.5, FZ], 'Bypass valve', v.leakKind === 'bypass' ? (truth ? `open, ${Math.round(v.f * 100)}% skips the block` : 'open') : 'closed', v.leakKind === 'bypass')}
      {v.leakKind === 'oring' && tag([FX - 10.4, FY - 6.5, FZ + 2], 'O-ring cut', truth ? `${Math.round(v.f * 100)}% slips around` : undefined, true)}
      {tag([-15, 4, 4], 'FM-1 unit', `P1 ${p1.toFixed(1)} · P2 ${p2.toFixed(1)} psi · ${L ? L.a.flow.toFixed(2) : '--'} L/min`)}
      {tag([15, 3, 4], 'Shared IR cell', L ? `scatter ${L.b.ir_scatter} → ${L.a.ir_scatter}` : undefined)}
      {tag([BUCKET.x, BUCKET_H + 4, BUCKET.z], 'Outlet and drain', `${(SIM.sim?.Vm ?? 0).toFixed(0)} L`)}
    </>
  )
}

/** the real setup around the unit, shown only while simulating */
export function Rig() {
  const mode = useStore((s) => s.mode)
  if (mode !== 'simulate') return null
  return (
    <group>
      <Bench />
      <Tap />
      {['xTap', 'xToFilter', 'xFromFilter', 'xOut', 'xDrain'].map((n) => <Hose key={n} name={n} />)}
      <Filter />
      <Bucket />
      <KaolinCloud />
      <Tags />
    </group>
  )
}
