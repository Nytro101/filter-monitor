import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Edges, Line, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { MAT, canvasTexture, labelTexture } from './materials'
import { Part } from './Part'
import { Board, pinWorld } from './Board'
import { exOffset } from './explode'
import { HARNESS, NET_OF, type Wire } from '../pcb/design'
import { CURVES, FLOWS, TY, LY, CELL } from './paths'
import { anim, store, useStore } from '../store'

type V3 = [number, number, number]
type Hole = { kind: 'rect'; u: number; v: number; w: number; h: number; r?: number } | { kind: 'circle'; u: number; v: number; r: number }

/** flat panel with real cutouts, extruded with a small chamfer */
function Panel({ w, h, t = 0.25, holes = [], position, rotation = [0, 0, 0], material }: { w: number; h: number; t?: number; holes?: Hole[]; position: V3; rotation?: V3; material: THREE.Material }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.lineTo(-w / 2, -h / 2)
    for (const o of holes) {
      const p = new THREE.Path()
      if (o.kind === 'circle') p.absarc(o.u, o.v, o.r, 0, Math.PI * 2, true)
      else {
        const r = Math.min(o.r ?? 0.04, o.w / 2, o.h / 2), x0 = o.u - o.w / 2, y0 = o.v - o.h / 2, x1 = o.u + o.w / 2, y1 = o.v + o.h / 2
        p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.quadraticCurveTo(x1, y0, x1, y0 + r); p.lineTo(x1, y1 - r); p.quadraticCurveTo(x1, y1, x1 - r, y1)
        p.lineTo(x0 + r, y1); p.quadraticCurveTo(x0, y1, x0, y1 - r); p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0)
      }
      s.holes.push(p)
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1, curveSegments: 24 })
    g.translate(0, 0, -t / 2)
    return g
  }, [w, h, t, holes])
  return <mesh geometry={geo} position={position} rotation={rotation} material={material} castShadow receiveShadow />
}

const PORTS = [
  { x: -5, name: 'IN' }, { x: -3, name: 'TO FILTER' }, { x: -0.5, name: 'FROM FILTER' }, { x: 1.5, name: 'DRAIN' }, { x: 5, name: 'OUT' },
]

function Shell() {
  const backLabel = useMemo(() => labelTexture('back', PORTS.map((p) => ({ t: p.name, x: (7 - p.x) / 14 })), 2048, 96, '#53627a'), [])
  const logo = useMemo(() => canvasTexture('logo', 512, 160, (g, w, h) => {
    g.fillStyle = '#1b2a40'; g.font = '700 84px "Geist", sans-serif'; g.textBaseline = 'middle'; g.fillText('FM-1', 6, h / 2 - 18)
    g.fillStyle = '#6b7c94'; g.font = '500 30px "Geist", sans-serif'; g.fillText('FILTER MONITOR', 10, h / 2 + 44)
    g.fillStyle = '#4cc2a8'; g.fillRect(w - 70, 26, 8, 60)
  }), [])
  const frontHoles = useMemo<Hole[]>(() => [{ kind: 'rect', u: -4.6, v: 1.37, w: 0.95, h: 0.38, r: 0.17 }, { kind: 'rect', u: 1.2, v: 2.25, w: 6, h: 0.16, r: 0.06 }], [])
  const backHoles = useMemo<Hole[]>(() => PORTS.map((p) => ({ kind: 'circle', u: -p.x, v: TY - 3.3, r: 0.56 })), [])
  const leftHoles = useMemo<Hole[]>(() => [{ kind: 'rect', u: 1.2, v: -0.8, w: 3.0, h: 3.0, r: 0.1 }, { kind: 'circle', u: -2.8, v: 1.42, r: 0.33 }], [])
  const rightHoles = useMemo<Hole[]>(() => [...[-3.2, -2.8, -2.4, -2.0, -1.6, -1.2].map((u): Hole => ({ kind: 'rect', u: -u, v: 1.4, w: 0.16, h: 1.8, r: 0.08 })), { kind: 'rect', u: -0.6, v: -0.9, w: 1.3, h: 0.8, r: 0.1 }], [])
  return (
    <>
      <Part id="shell-front" pick="shell" ex="front">
        <Panel w={14} h={5.4} position={[0, 3.3, 4.375]} holes={frontHoles} material={MAT.shell} />
        <mesh position={[4.2, 4.6, 4.52]}><planeGeometry args={[3.6, 1.12]} /><meshStandardMaterial map={logo} transparent roughness={0.5} /></mesh>
        {/* light bar behind the front slot */}
        <mesh position={[1.2, 5.55, 4.22]} userData={{ keepMat: true }}><boxGeometry args={[5.9, 0.12, 0.08]} /><LightBarMaterial /></mesh>
        <mesh position={[1.2, 5.55, 4.15]} material={MAT.pcbGreen}><boxGeometry args={[6.1, 0.3, 0.05]} /></mesh>
        <mesh position={[0, 5.92, 4.15]} material={MAT.shellDark}><boxGeometry args={[13.5, 0.16, 0.2]} /></mesh>
      </Part>
      <Part id="shell-back" pick="shell" ex="back">
        <Panel w={14} h={5.4} position={[0, 3.3, -4.375]} rotation={[0, Math.PI, 0]} holes={backHoles} material={MAT.shell} />
        <mesh position={[0, 2.75, -4.52]} rotation={[0, Math.PI, 0]}><planeGeometry args={[14, 0.66]} /><meshStandardMaterial map={backLabel} transparent roughness={0.6} /></mesh>
        <mesh position={[0, 5.92, -4.15]} material={MAT.shellDark}><boxGeometry args={[13.5, 0.16, 0.2]} /></mesh>
      </Part>
      <Part id="shell-left" pick="shell" ex="left">
        <Panel w={8.5} h={5.4} position={[-6.875, 3.3, 0]} rotation={[0, -Math.PI / 2, 0]} holes={leftHoles} material={MAT.shell} />
      </Part>
      <Part id="shell-right" pick="shell" ex="right">
        <Panel w={8.5} h={5.4} position={[6.875, 3.3, 0]} rotation={[0, Math.PI / 2, 0]} holes={rightHoles} material={MAT.shell} />
      </Part>
    </>
  )
}

function LightBarMaterial() {
  const m = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    if (!m.current) return
    const k = (0.85 + 0.15 * Math.sin(anim.time * 1.6)) * (store.get().xray ? 0.08 : 1)
    m.current.color.setRGB(0.4 * k * 2.2, 0.83 * k * 2.2, 1 * k * 2.2)
  })
  return <meshBasicMaterial ref={m} toneMapped={false} />
}

function Base() {
  return (
    <Part id="base" ex="base">
      <RoundedBox args={[14.2, 0.6, 9.2]} radius={0.12} smoothness={3} position={[0, 0.3, 0]} castShadow receiveShadow><primitive object={MAT.graphite} attach="material" /></RoundedBox>
      <mesh position={[-2, 0.62, 3.2]} material={MAT.copper}><boxGeometry args={[3, 0.02, 1.2]} /></mesh>
      {([[-6.3, -3.9], [6.3, -3.9], [-6.3, 3.9], [6.3, 3.9]] as [number, number][]).map(([x, z]) => <mesh key={x + '' + z} position={[x, -0.08, z]} material={MAT.blackPlastic}><cylinderGeometry args={[0.45, 0.5, 0.16, 24]} /></mesh>)}
    </Part>
  )
}

function Lid() {
  const lid = useStore((s) => s.lid)
  return (
    <Part id="lid" ex="lid" show={lid}>
      <RoundedBox args={[14.2, 0.35, 9.2]} radius={0.1} smoothness={3} position={[0, 6.18, 0]} castShadow><primitive object={MAT.smoke} attach="material" /></RoundedBox>
      {([[-6.6, -4.1], [6.6, -4.1], [-6.6, 4.1], [6.6, 4.1]] as [number, number][]).map(([x, z]) => <mesh key={x + '' + z} position={[x, 6.37, z]} material={MAT.steel}><cylinderGeometry args={[0.16, 0.16, 0.03, 20]} /></mesh>)}
    </Part>
  )
}

function Ports() {
  return (
    <Part id="ports" ex="ports">
      {PORTS.map((p) => (
        <group key={p.name} position={[p.x, TY, -4.6]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={MAT.whitePlastic} castShadow><cylinderGeometry args={[0.5, 0.5, 1.0, 32]} /></mesh>
          <mesh position={[0, 0, -0.55]} rotation={[Math.PI / 2, 0, 0]} material={MAT.blueCollet}><cylinderGeometry args={[0.42, 0.42, 0.16, 32]} /></mesh>
          <mesh position={[0, 0, 0.42]} rotation={[Math.PI / 2, 0, 0]} material={MAT.steelDark}><cylinderGeometry args={[0.56, 0.56, 0.08, 6]} /></mesh>
        </group>
      ))}
    </Part>
  )
}

function Manifold() {
  const tubes = useMemo(() => Object.entries(CURVES).map(([k, c]) => ({ k, g: new THREE.TubeGeometry(c, Math.round(c.getLength() * 8), 0.19, 12, false) })), [])
  return (
    <Part id="manifold">
      <mesh position={[0, 1.5, -0.9]} material={MAT.acrylic} renderOrder={2}>
        <boxGeometry args={[12.4, 1.6, 6.4]} />
        <Edges threshold={15} color="#bfe6ff" />
      </mesh>
      {tubes.map(({ k, g }) => <mesh key={k} geometry={g} material={k === 'drain' ? MAT.channel : MAT.channel} renderOrder={1} />)}
      {/* flow meter chamber */}
      <mesh position={[3.2, TY, -1.2]} material={MAT.channel}><cylinderGeometry args={[0.62, 0.62, 0.8, 32]} /></mesh>
      {/* level marks so the two levels read clearly */}
      <mesh position={[6.21, TY, -0.9]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[6.2, 0.04]} /><meshBasicMaterial color="#4cc2a8" transparent opacity={0.5} /></mesh>
      <mesh position={[6.21, LY, -0.9]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[6.2, 0.04]} /><meshBasicMaterial color="#d9953a" transparent opacity={0.5} /></mesh>
      {([[-5.9, -3.8], [5.9, -3.8], [-5.9, 2.0], [5.9, 2.0]] as [number, number][]).map(([x, z]) => <mesh key={x + '' + z} position={[x, 2.32, z]} material={MAT.steel}><cylinderGeometry args={[0.17, 0.17, 0.06, 6]} /></mesh>)}
    </Part>
  )
}

/** solenoid valve sitting on the manifold top */
function Valve({ id, x, z, rot = 0, which }: { id: string; x: number; z: number; rot?: number; which: 'vb' | 'va' | 'ping' }) {
  const ring = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    if (!ring.current) return
    const on = which === 'vb' ? anim.vb : which === 'va' ? anim.va : 0
    ring.current.color.setRGB(0.08 + on * 0.25, 0.12 + on * 1.25, 0.12 + on * 0.8)
  })
  return (
    <Part id={id} ex={id}>
      <group position={[x, 2.3, z]} rotation={[0, rot, 0]}>
        <RoundedBox args={[1.7, 0.75, 0.9]} radius={0.05} smoothness={2} position={[0, 0.375, 0]} castShadow><primitive object={MAT.brass} attach="material" /></RoundedBox>
        {[-0.6, 0.6].map((s) => <mesh key={s} position={[s, 0.38, 0.46]} rotation={[Math.PI / 2, 0, 0]} material={MAT.steelDark}><cylinderGeometry args={[0.12, 0.12, 0.04, 6]} /></mesh>)}
        <mesh position={[0, 0.8, 0]} material={MAT.steelDark}><cylinderGeometry args={[0.3, 0.3, 0.12, 24]} /></mesh>
        <mesh position={[0, 1.35, 0]} material={MAT.coil} castShadow><cylinderGeometry args={[0.45, 0.45, 1.0, 32]} /></mesh>
        <mesh position={[0, 0.88, 0]} userData={{ keepMat: true }}><torusGeometry args={[0.46, 0.035, 8, 40]} /><meshBasicMaterial ref={ring} toneMapped={false} /></mesh>
        <mesh position={[0, 1.88, 0]} material={MAT.steel}><cylinderGeometry args={[0.2, 0.2, 0.08, 6]} /></mesh>
        {[-0.18, 0.18].map((s) => <mesh key={s} position={[s, 1.92, 0.2]} material={MAT.gold}><boxGeometry args={[0.07, 0.22, 0.02]} /></mesh>)}
      </group>
    </Part>
  )
}

function Transducer({ id, x, z }: { id: string; x: number; z: number }) {
  return (
    <Part id={id} ex={id}>
      <group position={[x, 2.3, z]}>
        <mesh position={[0, 0.17, 0]} material={MAT.steel} castShadow><cylinderGeometry args={[0.52, 0.52, 0.34, 6]} /></mesh>
        <mesh position={[0, 0.95, 0]} material={MAT.steel} castShadow><cylinderGeometry args={[0.44, 0.44, 1.2, 32]} /></mesh>
        <mesh position={[0, 1.15, 0]} material={MAT.blueCollet}><cylinderGeometry args={[0.445, 0.445, 0.14, 32]} /></mesh>
        <mesh position={[0, 1.7, 0]} material={MAT.blackPlastic}><cylinderGeometry args={[0.24, 0.3, 0.3, 6]} /></mesh>
        <mesh position={[0, 2.06, 0]} material={MAT.cable}><cylinderGeometry args={[0.1, 0.1, 0.45, 16]} /></mesh>
      </group>
    </Part>
  )
}

function FlowMeter() {
  const rotor = useRef<THREE.Group>(null)
  useFrame((_, dt) => { if (rotor.current && store.get().flow) rotor.current.rotation.y += dt * 9 })
  return (
    <Part id="flow" ex="flow">
      <group ref={rotor} position={[3.2, TY, -1.2]}>
        <mesh material={MAT.whitePlastic}><cylinderGeometry args={[0.12, 0.12, 0.6, 16]} /></mesh>
        {Array.from({ length: 6 }, (_, i) => (
          <group key={i} rotation={[0, (i * Math.PI) / 3, 0]}><mesh position={[0.3, 0, 0]} material={MAT.whitePlastic}><boxGeometry args={[0.48, 0.5, 0.05]} /></mesh></group>
        ))}
        <mesh position={[0.5, 0.18, 0]} material={MAT.steelDark}><boxGeometry args={[0.1, 0.12, 0.1]} /></mesh>
      </group>
      <mesh position={[3.2, 2.33, -1.2]} material={MAT.pcbGreen}><boxGeometry args={[0.9, 0.06, 0.7]} /></mesh>
      <mesh position={[3.2, 2.4, -1.2]} material={MAT.blackPlastic}><boxGeometry args={[0.22, 0.08, 0.14]} /></mesh>
    </Part>
  )
}

function Probes() {
  return (
    <>
      <Part id="temp" ex="temp">
        <mesh position={[4.2, 2.42, -1.2]} material={MAT.steel}><cylinderGeometry args={[0.26, 0.26, 0.24, 6]} /></mesh>
        <mesh position={[4.2, 2.6, -1.2]} material={MAT.steel}><cylinderGeometry args={[0.13, 0.13, 1.8, 20]} /></mesh>
        <mesh position={[4.2, 3.7, -1.2]} material={MAT.blackPlastic}><cylinderGeometry args={[0.17, 0.17, 0.6, 20]} /></mesh>
      </Part>
      <Part id="cond" ex="cond">
        <mesh position={[5, 2.45, -3.3]} material={MAT.whitePlastic}><cylinderGeometry args={[0.36, 0.36, 0.3, 24]} /></mesh>
        {[-0.14, 0.14].map((s) => <mesh key={s} position={[5 + s, 2.3, -3.3]} material={MAT.gold}><cylinderGeometry args={[0.05, 0.05, 1.4, 10]} /></mesh>)}
      </Part>
      <Part id="salt" ex="salt">
        <mesh position={[-5, 2.4, -3.6]} material={MAT.steel}><cylinderGeometry args={[0.34, 0.34, 0.2, 6]} /></mesh>
        <mesh position={[-5, 2.58, -3.6]} material={MAT.rubberRed}><cylinderGeometry args={[0.24, 0.27, 0.2, 24]} /></mesh>
      </Part>
    </>
  )
}

function OpticalCell() {
  const isef = useStore((s) => s.isef)
  return (
    <>
      <Part id="cell" ex="cell">
        <RoundedBox args={[2.2, 1.8, 1.8]} radius={0.05} smoothness={2} position={[2.9, 3.2, 1.3]} castShadow><primitive object={MAT.petg} attach="material" /></RoundedBox>
        {/* screws holding the cell to the manifold */}
        {[[1.95, 0.5], [3.85, 0.5], [1.95, 2.1], [3.85, 2.1]].map(([x, z]) => <mesh key={x + '' + z} position={[x, 4.11, z]} material={MAT.steel}><cylinderGeometry args={[0.1, 0.1, 0.03, 12]} /></mesh>)}
        {/* cell interconnect board: LED and photodiode leads land here, harness J10 plugs on top */}
        <mesh position={[3.55, 4.13, 1.3]} material={MAT.pcbGreen}><boxGeometry args={[0.6, 0.05, 1.62]} /></mesh>
        {Array.from({ length: 8 }, (_, i) => <mesh key={i} position={[3.72, 4.16, 1.3 + (i - 3.5) * 0.18]} material={MAT.gold}><boxGeometry args={[0.14, 0.012, 0.1]} /></mesh>)}
      </Part>
      <Part id="cellwater" pick="cell" ex="cellwater" ghostable={false}>
        <mesh position={CELL.toArray()} userData={{ keepMat: true }}><boxGeometry args={[1.0, 1.0, 1.0]} /><CellWaterMaterial /></mesh>
        {/* glass windows on all four optical faces */}
        {([[2.38, 1.3, 1], [3.42, 1.3, 1], [2.9, 1.82, 0], [2.9, 0.78, 0]] as number[][]).map(([x, z, ax], i) => (
          <mesh key={i} position={[x, 3.2, z]} rotation={[0, ax ? Math.PI / 2 : 0, 0]} material={MAT.glass}><planeGeometry args={[0.8, 0.8]} /></mesh>
        ))}
      </Part>
      <Part id="led" ex="led">
        <group position={[2.05, 3.2, 1.3]} rotation={[0, 0, -Math.PI / 2]}>
          <mesh material={MAT.ledEpoxy}><cylinderGeometry args={[0.25, 0.25, 0.45, 24]} /></mesh>
          <mesh position={[0, 0.225, 0]} material={MAT.ledEpoxy}><sphereGeometry args={[0.25, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
          <mesh position={[0, -0.23, 0]} material={MAT.ledEpoxy}><cylinderGeometry args={[0.29, 0.29, 0.06, 24]} /></mesh>
          <mesh position={[0, 0.05, 0]} userData={{ keepMat: true }}><boxGeometry args={[0.1, 0.06, 0.1]} /><LedDieMaterial color={[2.6, 0.3, 0.6]} channel="beam" /></mesh>
          {[-0.08, 0.08].map((s) => <mesh key={s} position={[s, -0.55, 0]} material={MAT.steel}><boxGeometry args={[0.03, 0.6, 0.03]} /></mesh>)}
        </group>
      </Part>
      <Part id="pd1" ex="pd1">
        <group position={[3.56, 3.2, 1.3]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh material={MAT.pdBody}><boxGeometry args={[0.54, 0.43, 0.12]} /></mesh>
          <mesh position={[0, 0, 0.061]} material={MAT.pdWindow}><planeGeometry args={[0.3, 0.3]} /></mesh>
        </group>
      </Part>
      <Part id="pd2" ex="pd2">
        <group position={[2.9, 3.2, 1.86]} rotation={[0, Math.PI, 0]}>
          <mesh material={MAT.pdBody}><boxGeometry args={[0.54, 0.43, 0.12]} /></mesh>
          <mesh position={[0, 0, 0.061]} material={MAT.pdWindow}><planeGeometry args={[0.3, 0.3]} /></mesh>
        </group>
      </Part>
      <Part id="pdref" ex="pdref">
        <group position={[2.0, 3.75, 0.7]} rotation={[-0.6, Math.PI / 2, 0]}>
          <mesh material={MAT.pdBody}><boxGeometry args={[0.4, 0.32, 0.1]} /></mesh>
          <mesh position={[0, 0, 0.051]} material={MAT.pdWindow}><planeGeometry args={[0.22, 0.22]} /></mesh>
        </group>
        <mesh position={[2.0, 3.55, 0.9]} material={MAT.blackPlastic}><cylinderGeometry args={[0.1, 0.1, 0.06, 16]} /></mesh>
      </Part>
      <Part id="uv" ex="uv" show={isef}>
        <group position={[2.9, 3.95, 1.3]}>
          <mesh material={MAT.ledEpoxy}><cylinderGeometry args={[0.22, 0.22, 0.35, 24]} /></mesh>
          <mesh position={[0, -0.2, 0]} userData={{ keepMat: true }}><sphereGeometry args={[0.22, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /><LedDieMaterial color={[1.4, 0.6, 2.8]} channel="uv" /></mesh>
          <mesh position={[0, -0.38, 0]} material={MAT.filterUV}><cylinderGeometry args={[0.32, 0.32, 0.04, 24]} /></mesh>
        </group>
        <group position={[2.9, 3.2, 0.7]}>
          <mesh material={MAT.filterYellow}><boxGeometry args={[0.6, 0.6, 0.04]} /></mesh>
          <mesh position={[0, 0, -0.1]} material={MAT.pdBody}><boxGeometry args={[0.54, 0.43, 0.12]} /></mesh>
        </group>
      </Part>
    </>
  )
}

function CellWaterMaterial() {
  const m = useRef<THREE.MeshBasicMaterial>(null)
  const before = useMemo(() => new THREE.Color(1.0, 0.68, 0.32), [])
  const after = useMemo(() => new THREE.Color(0.3, 0.75, 1.0), [])
  useFrame(() => {
    if (!m.current) return
    m.current.color.copy(anim.side === 0 ? before : after)
    m.current.opacity = 0.18 + 0.22 * Math.max(anim.vb, anim.va, anim.beam)
  })
  return <meshBasicMaterial ref={m} transparent depthWrite={false} />
}

function LedDieMaterial({ color, channel }: { color: V3; channel: 'beam' | 'uv' }) {
  const m = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    if (!m.current) return
    const on = channel === 'beam' ? anim.beam : anim.uv
    m.current.color.setRGB(0.08 + color[0] * on, 0.05 + color[1] * on, 0.08 + color[2] * on)
  })
  return <meshBasicMaterial ref={m} toneMapped={false} />
}

function IsefParts() {
  const isef = useStore((s) => s.isef)
  const ide = useMemo(() => canvasTexture('ide', 256, 256, (g) => {
    g.fillStyle = '#1b1d22'; g.fillRect(0, 0, 256, 256)
    g.fillStyle = '#e2b75c'
    g.fillRect(16, 20, 224, 18); g.fillRect(16, 218, 224, 18)
    for (let i = 0; i < 12; i++) { const x = 24 + i * 18; g.fillRect(x, i % 2 ? 38 : 56, 8, 162) }
  }), [])
  return (
    <>
      <Part id="chem" ex="chem" show={isef}>
        <mesh position={[1.3, 2.36, 0.95]} material={MAT.ceramic}><boxGeometry args={[0.8, 0.1, 0.55]} /></mesh>
        <mesh position={[1.3, 2.42, 0.95]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.5, 0.35]} /><meshStandardMaterial map={ide} roughness={0.4} metalness={0.5} /></mesh>
      </Part>
      <Part id="coupon" ex="coupon" show={isef}>
        <mesh position={[5, 2.38, -1.2]} material={MAT.whitePlastic}><boxGeometry args={[0.9, 0.14, 0.9]} /></mesh>
        <mesh position={[5, 2.46, -1.2]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.7, 0.7]} /><meshStandardMaterial map={ide} roughness={0.35} metalness={0.6} /></mesh>
      </Part>
      <Part id="piezo" ex="piezo" show={isef}>
        <mesh position={[-2, 1.5, 2.33]} rotation={[Math.PI / 2, 0, 0]} material={MAT.brass}><cylinderGeometry args={[0.7, 0.7, 0.03, 40]} /></mesh>
        <mesh position={[-2, 1.5, 2.36]} rotation={[Math.PI / 2, 0, 0]} material={MAT.whitePlastic}><cylinderGeometry args={[0.5, 0.5, 0.03, 40]} /></mesh>
      </Part>
      <Part id="pod" ex="pod" show={isef}>
        <group position={[8.9, 0, 0.5]}>
          <RoundedBox args={[3.2, 3.6, 3.4]} radius={0.08} smoothness={2} position={[0, 2.4, 0]}><primitive object={MAT.smoke} attach="material" /></RoundedBox>
          <mesh position={[0, 0.65, 0]} material={MAT.graphite}><boxGeometry args={[3.2, 0.1, 3.4]} /></mesh>
          {/* camera board + sensor (lens removed for lensless holography) */}
          <mesh position={[0, 0.9, 0]} material={MAT.pcbGreen}><boxGeometry args={[2.5, 0.08, 2.4]} /></mesh>
          <mesh position={[0, 1.0, 0]} material={MAT.pdBody}><boxGeometry args={[0.8, 0.12, 0.8]} /></mesh>
          <mesh position={[0, 1.07, 0]} material={MAT.pdWindow}><boxGeometry args={[0.45, 0.02, 0.35]} /></mesh>
          {/* stopped-flow glass cell */}
          <mesh position={[0, 1.22, 0]} material={MAT.glass}><boxGeometry args={[2.2, 0.12, 0.9]} /></mesh>
          <mesh position={[0, 1.22, 0]} userData={{ keepMat: true }}><boxGeometry args={[2.0, 0.05, 0.5]} /><meshBasicMaterial color="#4ab8ff" transparent opacity={0.35} /></mesh>
          {/* LED + 15 µm pinhole */}
          <mesh position={[0, 3.6, 0]} material={MAT.blackPlastic}><cylinderGeometry args={[0.4, 0.4, 0.4, 24]} /></mesh>
          <mesh position={[0, 3.38, 0]} material={MAT.steel}><cylinderGeometry args={[0.3, 0.3, 0.03, 24]} /></mesh>
          <mesh position={[0, 2.3, 0]} userData={{ keepMat: true }}><coneGeometry args={[0.6, 2.1, 32, 1, true]} /><meshBasicMaterial color="#9fe6ff" transparent opacity={0.12} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} /></mesh>
        </group>
      </Part>
    </>
  )
}

function PitcherBay() {
  const pitcher = useStore((s) => s.pitcher)
  const cover = useRef<THREE.Group>(null)
  const mod = useRef<THREE.Group>(null)
  const rollers = useRef<THREE.Group>(null)
  const k = useRef(0)
  useFrame((_, dt) => {
    k.current += ((store.get().pitcher ? 1 : 0) - k.current) * (1 - Math.exp(-dt * 3))
    if (cover.current) { cover.current.position.x = -k.current * 2.4; cover.current.rotation.y = k.current * 0.5 }
    if (mod.current) { mod.current.position.x = -k.current * 4.2; mod.current.visible = k.current > 0.02 }
    anim.pitcherK = k.current
    if (rollers.current) rollers.current.rotation.x += dt * 4 * k.current
  })
  return (
    <>
      <Part id="pbay" ex="pbay">
        <group ref={cover}>
          <RoundedBox args={[0.22, 2.9, 2.9]} radius={0.04} smoothness={2} position={[-7.06, 2.5, 1.2]} castShadow><primitive object={MAT.shellDark} attach="material" /></RoundedBox>
          {[[1.6, -0.1], [1.6, 2.5], [3.4, -0.1], [3.4, 2.5]].map(([y, z]) => <mesh key={y + '' + z} position={[-7.18, 1.0 + y - 0.9, z]} rotation={[0, 0, Math.PI / 2]} material={MAT.steel}><cylinderGeometry args={[0.11, 0.11, 0.04, 12]} /></mesh>)}
        </group>
      </Part>
      <Part id="pump" ex="pump" show={pitcher}>
        <group ref={mod} position={[0, 0, 0]}>
          <group position={[-6.1, 2.5, 1.2]}>
            <mesh position={[0.6, 0, 0]} material={MAT.graphite}><boxGeometry args={[0.12, 2.6, 2.6]} /></mesh>
            <mesh position={[1.4, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.blackPlastic} castShadow><cylinderGeometry args={[0.6, 0.6, 1.5, 32]} /></mesh>
            <mesh position={[-0.05, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.glass}><cylinderGeometry args={[0.9, 0.9, 0.7, 40]} /></mesh>
            <group ref={rollers}>
              {[0, 1, 2].map((i) => <mesh key={i} position={[-0.05, Math.cos((i * 2 * Math.PI) / 3) * 0.55, Math.sin((i * 2 * Math.PI) / 3) * 0.55]} rotation={[0, 0, Math.PI / 2]} material={MAT.whitePlastic}><cylinderGeometry args={[0.16, 0.16, 0.5, 16]} /></mesh>)}
            </group>
            <mesh position={[-0.05, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={MAT.tube}><torusGeometry args={[0.74, 0.1, 10, 40, Math.PI * 1.3]} /></mesh>
          </group>
          {[0.6, 1.8].map((z) => <mesh key={z} position={[-6.5, 1.0, z]} material={MAT.tube}><cylinderGeometry args={[0.12, 0.12, 2.2, 12]} /></mesh>)}
        </group>
      </Part>
    </>
  )
}

/** every wire of every connector, pin to terminal, following the explode */
function Harness() {
  const isef = useStore((s) => s.isef)
  const pitcher = useStore((s) => s.pitcher)
  const list = HARNESS.filter((w) => (w.land.ex !== 'pod' || isef) && (w.land.ex !== 'pump' || pitcher))
  return <group>{list.map((w) => <WireLine key={w.pin} w={w} />)}</group>
}
const SEG = 28
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpO = new THREE.Vector3(), tmpC1 = new THREE.Vector3(), tmpC2 = new THREE.Vector3(), tmpP = new THREE.Vector3()
export function wireEnds(w: Wire, e: number, a: THREE.Vector3, b: THREE.Vector3) {
  pinWorld(w.pin, e, a, 0.72)
  exOffset(w.land.ex, e, tmpO)
  b.set(...w.land.at).add(tmpO)
  if (w.land.ex === 'pump') b.x -= anim.pitcherK * 4.2
}
export function wirePoint(_w: Wire, idx: number, a: THREE.Vector3, b: THREE.Vector3, t: number, out: THREE.Vector3) {
  const lift = Math.max(0.6, Math.min(2.2, a.distanceTo(b) * 0.35))
  const spread = (idx - 1) * 0.05
  tmpC1.copy(a); tmpC1.y += lift
  tmpC2.copy(b); tmpC2.y += lift * 0.8 + 0.2
  tmpC1.x += spread; tmpC2.x += spread
  const u = 1 - t
  return out.set(0, 0, 0).addScaledVector(a, u * u * u).addScaledVector(tmpC1, 3 * u * u * t).addScaledVector(tmpC2, 3 * u * t * t).addScaledVector(b, t * t * t)
}
function WireLine({ w }: { w: Wire }) {
  const ref = useRef<any>(null)
  const idx = parseInt(w.pin.split('.')[1], 10) - 1
  const init = useMemo(() => Array.from({ length: SEG + 1 }, () => new THREE.Vector3()), [])
  const arr = useMemo(() => new Float32Array((SEG + 1) * 3), [])
  const last = useRef(-1)
  useFrame(() => {
    const key = anim.explode * 1000 + anim.pitcherK
    if (!ref.current || Math.abs(key - last.current) < 1e-4) return
    last.current = key
    wireEnds(w, anim.explode, tmpA, tmpB)
    for (let i = 0; i <= SEG; i++) { wirePoint(w, idx, tmpA, tmpB, i / SEG, tmpP); arr[i * 3] = tmpP.x; arr[i * 3 + 1] = tmpP.y; arr[i * 3 + 2] = tmpP.z }
    ref.current.geometry.setPositions(arr)
  })
  const hi = useStore((s) => (s.selPin && NET_OF[s.selPin] && NET_OF[s.selPin] === NET_OF[w.pin]) || s.hoverPin === w.pin)
  return <Line ref={ref} points={init} color={hi ? '#ffffff' : w.color} lineWidth={hi ? 0.075 : 0.05} worldUnits />
}

export function Unit() {
  return (
    <group>
      <Base />
      <Manifold />
      <Ports />
      <Valve id="vb" x={-4.4} z={0.6} which="vb" />
      <Valve id="va" x={0.1} z={0.6} which="va" />
      <Valve id="vping" x={5} z={-2.3} rot={Math.PI / 2} which="ping" />
      <Transducer id="p1" x={-5} z={-2.8} />
      <Transducer id="p2" x={-0.5} z={-2.8} />
      <FlowMeter />
      <Probes />
      <OpticalCell />
      <IsefParts />
      <PitcherBay />
      <Board />
      <Harness />
      <Shell />
      <Lid />
    </group>
  )
}

export { FLOWS }
