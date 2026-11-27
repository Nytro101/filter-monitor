import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Html, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { MAT, canvasTexture, chipTexture } from './materials'
import { Part } from './Part'
import { COMPS, COMP, NETS, NET_OF, NET_BY, allPins, netSegments, padSize, pinBoard, pinName, rotXZ, splitPin, type Comp, type XZ } from '../pcb/design'
import { boardLift, compLift, lv } from './explode'
import { anim, store, useStore } from '../store'
import { NET_INFO } from '../data/circuit'

export const BOARD_Y = 4.4
export const BOARD_Z = 0.1
export const BOARD_W = 12.6
export const BOARD_D = 8
const T = 0.16
export const TOP = BOARD_Y + T / 2

/** how far each kind of part rises at the "every part" level */
export function liftK(c: Comp) {
  const k: Partial<Record<Comp['pkg'], number>> = { jst: 0.7, ecap: 1.3, to220: 1.2, ind: 1.25, nano: 1.5, jack: 0.9, soic18w: 1.05, to263_5: 1.1, to92: 1.0, do41: 0.85 }
  return k[c.pkg] ?? 0.9
}
/** world position of a pin, following board and component lift; y = height above the pad */
export function pinWorld(id: string, e: number, out = new THREE.Vector3(), y = 0) {
  const [c, p] = splitPin(id)
  const [x, z] = pinBoard(c, p)
  return out.set(x, TOP + boardLift(e) + compLift(e, liftK(c)) + y, z + BOARD_Z)
}
export function compWorld(c: Comp, e: number, out = new THREE.Vector3()) {
  return out.set(c.x, TOP + boardLift(e) + compLift(e, liftK(c)), c.z + BOARD_Z)
}

/* ---------------- shared trace materials so the circuit layer can light nets ---------------- */
export const TRACE_MATS: Record<string, THREE.MeshStandardMaterial> = {}
for (const n of NETS) TRACE_MATS[n.name] = new THREE.MeshStandardMaterial({ color: '#c27a3e', metalness: 0.85, roughness: 0.32, emissive: n.cls === 'gnd' ? '#000' : NET_INFO[n.cls as keyof typeof NET_INFO].color, emissiveIntensity: 0 })
export const SEGS = netSegments()

/* ---------------- silkscreen + soldermask texture ---------------- */
const SILK = '#e9f1ff'
function boardTexture() {
  const W = 3072, H = 1950, sx = W / BOARD_W, sz = H / BOARD_D
  const px = (x: number) => (x + BOARD_W / 2) * sx
  const pz = (z: number) => (z + BOARD_D / 2) * sz
  return canvasTexture('board3', W, H, (g) => {
    g.fillStyle = '#0a2754'; g.fillRect(0, 0, W, H)
    g.fillStyle = '#0c2c5e'; g.fillRect(28, 28, W - 56, H - 56)
    // analog guard ring outline
    g.strokeStyle = '#163f7f'; g.lineWidth = 6; g.setLineDash([18, 12]); g.strokeRect(px(0.15), pz(-0.75), px(5.0) - px(0.15), pz(2.75) - pz(-0.75)); g.setLineDash([])
    g.textAlign = 'center'; g.textBaseline = 'middle'
    for (const c of COMPS) {
      // footprint outline around pins + body
      const pts = allPins(c).map((id) => pinBoard(c, id.slice(c.ref.length + 1)))
      let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), z0 = Math.min(...pts.map((p) => p[1])), z1 = Math.max(...pts.map((p) => p[1]))
      const pad = c.pkg === 'nano' ? 0.2 : c.pkg === 'ecap' || c.pkg === 'ind' ? (c.size ?? 0.6) / 2 + 0.04 : 0.12
      x0 = Math.min(x0, c.x - pad) - 0.06; x1 = Math.max(x1, c.x + pad) + 0.06; z0 = Math.min(z0, c.z - pad) - 0.06; z1 = Math.max(z1, c.z + pad) + 0.06
      if (c.pkg === 'to220') z0 = c.z - 0.35
      g.strokeStyle = SILK; g.globalAlpha = 0.8; g.lineWidth = 3
      g.strokeRect(px(x0), pz(z0), px(x1) - px(x0), pz(z1) - pz(z0))
      // pin-1 marker
      if (c.pkg !== 'nano' && c.pins.length > 2) { const p1 = pinBoard(c, '1'); g.fillStyle = SILK; g.beginPath(); g.arc(px(p1[0]) + (p1[0] < c.x ? -16 : 16), pz(p1[1]), 6, 0, 7); g.fill() }
      if (c.pkg === 'smb' || c.pkg === 'do41') { const k = pinBoard(c, '1'); g.fillRect(px(k[0]) - 3, pz(k[1]) - 18, 6, 36) }
      if (c.pkg === 'ecap') { const p = pinBoard(c, '1'); g.font = '700 26px "Geist", sans-serif'; g.fillStyle = SILK; g.fillText('+', px(p[0]) - 18, pz(p[1]) - 20) }
      g.fillStyle = SILK; g.font = '600 26px "Geist Mono", monospace'
      g.fillText(c.ref, px((x0 + x1) / 2), pz(z0) - 18)
      g.globalAlpha = 1
    }
    g.fillStyle = SILK; g.globalAlpha = 0.72; g.textAlign = 'left'
    g.font = '700 44px "Geist", sans-serif'
    g.fillText('POWER 12V', px(-6.05), pz(-0.25))
    g.fillText('ANALOG', px(0.35), pz(2.55))
    g.fillText('VALVE DRIVE', px(-0.55), pz(-1.15))
    g.font = '700 54px "Geist", sans-serif'; g.fillText('FM-1 MAIN', px(-1.4), pz(3.05))
    g.font = '500 32px "Geist Mono", monospace'; g.fillText('rev D concept · 4 layer · 1.6 mm · ENIG', px(-1.4), pz(3.4))
    g.globalAlpha = 1
    for (const [x, z] of [[-5.95, -3.65], [5.95, -3.65], [-5.95, 3.65], [5.95, 3.65]] as XZ[]) {
      g.fillStyle = '#d8b25e'; g.beginPath(); g.arc(px(x), pz(z), 40, 0, 7); g.fill()
      g.fillStyle = '#0b0e13'; g.beginPath(); g.arc(px(x), pz(z), 24, 0, 7); g.fill()
    }
  })
}

/* ---------------- copper: traces, pads, vias ---------------- */
function Copper() {
  const traces = useMemo(() => {
    const list: { geo: THREE.BoxGeometry; pos: THREE.Vector3; rot: number; net: string }[] = []
    for (const s of SEGS)
      for (let k = 1; k < s.pts.length; k++) {
        const a = s.pts[k - 1], b = s.pts[k], len = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (len < 1e-3) continue
        list.push({ geo: new THREE.BoxGeometry(len + s.w, 0.012, s.w), pos: new THREE.Vector3((a[0] + b[0]) / 2, TOP + 0.006, (a[1] + b[1]) / 2 + BOARD_Z), rot: -Math.atan2(b[1] - a[1], b[0] - a[0]), net: s.net })
      }
    return list
  }, [])
  // pads: one instanced mesh for SMD (boxes) and one for through-hole (rings)
  const smd = useRef<THREE.InstancedMesh>(null)
  const th = useRef<THREE.InstancedMesh>(null)
  const vias = useRef<THREE.InstancedMesh>(null)
  const pads = useMemo(() => {
    const s: { x: number; z: number; w: number; d: number; r: number }[] = [], t: { x: number; z: number; r: number }[] = [], v: XZ[] = []
    for (const c of COMPS) for (const id of allPins(c)) {
      const [w, d, hole] = padSize(c), [x, z] = pinBoard(c, id.slice(c.ref.length + 1))
      if (hole) t.push({ x, z, r: w / 2 }); else s.push({ x, z, w, d, r: ((c.rot ?? 0) * Math.PI) / 180 })
      if (NET_OF[id] === 'GND' && !hole) { const [ox, oz] = rotXZ([0, d / 2 + 0.07], c.rot); v.push([x + ox * 0, z + 0.09 * Math.sign(oz || 1)]) }
    }
    for (const sg of SEGS) if (sg.pts.length === 3 && sg.w < 0.07) v.push(sg.pts[1])
    return { s, t, v }
  }, [])
  useEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
    pads.s.forEach((p, i) => { e.set(0, p.r, 0); q.setFromEuler(e); m.compose(new THREE.Vector3(p.x, TOP + 0.004, p.z + BOARD_Z), q, new THREE.Vector3(p.w, 1, p.d)); smd.current!.setMatrixAt(i, m) })
    pads.t.forEach((p, i) => { m.compose(new THREE.Vector3(p.x, TOP + 0.005, p.z + BOARD_Z), new THREE.Quaternion(), new THREE.Vector3(p.r * 2, 1, p.r * 2)); th.current!.setMatrixAt(i, m) })
    pads.v.forEach(([x, z], i) => { m.compose(new THREE.Vector3(x, TOP + 0.005, z + BOARD_Z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)); vias.current!.setMatrixAt(i, m) })
    for (const r of [smd, th, vias]) r.current!.instanceMatrix.needsUpdate = true
  }, [pads])
  return (
    <group>
      {traces.map((t, i) => <mesh key={i} geometry={t.geo} material={TRACE_MATS[t.net]} position={t.pos} rotation={[0, t.rot, 0]} userData={{ keepMat: true }} />)}
      <instancedMesh ref={smd} args={[undefined, undefined, pads.s.length]} material={MAT.gold} userData={{ keepMat: true }}><boxGeometry args={[1, 0.01, 1]} /></instancedMesh>
      <instancedMesh ref={th} args={[undefined, undefined, pads.t.length]} material={MAT.gold} userData={{ keepMat: true }}><cylinderGeometry args={[0.5, 0.5, 0.012, 20]} /></instancedMesh>
      <instancedMesh ref={vias} args={[undefined, undefined, pads.v.length]} material={MAT.gold} userData={{ keepMat: true }}><cylinderGeometry args={[0.045, 0.045, 0.012, 12]} /></instancedMesh>
    </group>
  )
}

/* ---------------- component bodies ---------------- */
function useChipMats(text: string, sub = '') {
  return useMemo(() => {
    const top = new THREE.MeshStandardMaterial({ map: chipTexture(text, sub), roughness: 0.55 })
    return [MAT.blackPlastic, MAT.blackPlastic, top, MAT.blackPlastic, MAT.blackPlastic, MAT.blackPlastic]
  }, [text, sub])
}
function pkgLocal(c: Comp, id: string): XZ {
  const [bx, bz] = pinBoard(c, id.slice(c.ref.length + 1))
  return rotXZ([bx - c.x, bz - c.z], -(c.rot ?? 0))
}
function Body({ c }: { c: Comp }) {
  const mats = useChipMats(c.value.replace('-E/SN', '').replace('IDGS', '').replace('ADWR', 'A').replace('S-5.0', ''), c.pkg === 'to263_5' ? '-5.0' : '')
  switch (c.pkg) {
    case 'soic8': case 'soic18w': case 'vssop10': {
      const [w, d, h] = c.pkg === 'soic8' ? [0.39, 0.49, 0.15] : c.pkg === 'soic18w' ? [0.75, 1.155, 0.23] : [0.3, 0.3, 0.09]
      return (
        <group>
          <mesh position={[0, h / 2 + 0.02, 0]} material={mats} castShadow><boxGeometry args={[w, h, d]} /></mesh>
          <mesh position={[-w / 2 + 0.06, h + 0.021, -d / 2 + 0.06]} material={MAT.steelDark}><cylinderGeometry args={[0.025, 0.025, 0.004, 12]} /></mesh>
          {allPins(c).map((id) => { const [x, z] = pkgLocal(c, id); const s = Math.sign(x); return <mesh key={id} position={[x - s * 0.03, 0.035, z]} material={MAT.steel}><boxGeometry args={[c.pkg === 'vssop10' ? 0.07 : 0.11, 0.025, c.pkg === 'vssop10' ? 0.012 : 0.04]} /></mesh> })}
        </group>)
    }
    case 'r0805': case 'c0805': case 'r1206': {
      const big = c.pkg === 'r1206', w = big ? 0.32 : 0.2, d = big ? 0.16 : 0.125
      return (
        <group>
          <mesh position={[0, 0.035, 0]} material={c.pkg === 'c0805' ? MAT.ceramic : MAT.resistor}><boxGeometry args={[w * 0.72, c.pkg === 'c0805' ? 0.08 : 0.055, d]} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} position={[s * w * 0.42, 0.035, 0]} material={MAT.steel}><boxGeometry args={[w * 0.16, c.pkg === 'c0805' ? 0.082 : 0.058, d]} /></mesh>)}
        </group>)
    }
    case 'smb': return (
      <group>
        <mesh position={[0, 0.11, 0]} material={MAT.blackPlastic}><boxGeometry args={[0.43, 0.2, 0.36]} /></mesh>
        <mesh position={[-0.13, 0.212, 0]} material={MAT.steelDark}><boxGeometry args={[0.05, 0.005, 0.34]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[s * 0.22, 0.03, 0]} material={MAT.steel}><boxGeometry args={[0.1, 0.04, 0.2]} /></mesh>)}
      </group>)
    case 'do41': return (
      <group>
        <mesh position={[0, 0.16, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.blackPlastic} castShadow><cylinderGeometry args={[0.13, 0.13, 0.5, 20]} /></mesh>
        <mesh position={[0.18, 0.16, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.steel}><cylinderGeometry args={[0.135, 0.135, 0.06, 20]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} position={[s * 0.33, 0.09, 0]} rotation={[0, 0, s * 0.5]} material={MAT.steel}><cylinderGeometry args={[0.022, 0.022, 0.2, 8]} /></mesh>)}
      </group>)
    case 'ecap': {
      const d = c.size ?? 0.6
      return (
        <group>
          <mesh position={[0, 0.05, 0]} material={MAT.blackPlastic}><boxGeometry args={[d * 1.02, 0.1, d * 1.02]} /></mesh>
          <mesh position={[0, d * 0.55 + 0.1, 0]} material={MAT.electrolytic} castShadow><cylinderGeometry args={[d / 2, d / 2, d * 1.1, 32]} /></mesh>
          <mesh position={[0, d * 1.1 + 0.105, 0]} material={MAT.steel}><cylinderGeometry args={[d / 2 - 0.02, d / 2 - 0.02, 0.01, 32]} /></mesh>
          <mesh position={[d * 0.36, d * 0.55 + 0.1, 0]} material={MAT.shellDark}><boxGeometry args={[0.04, d * 1.1, d * 0.4]} /></mesh>
        </group>)
    }
    case 'ind': {
      const s = c.size ?? 1
      return (
        <group>
          <RoundedBox args={[s, s * 0.55, s]} radius={0.03} smoothness={2} position={[0, s * 0.275 + 0.01, 0]} castShadow><meshStandardMaterial color="#2b2d31" roughness={0.6} /></RoundedBox>
          <mesh position={[0, s * 0.55 + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[s * 0.7, s * 0.35]} /><meshStandardMaterial map={chipTexture(c.value.split(' ')[0], '')} roughness={0.6} transparent opacity={0.95} /></mesh>
        </group>)
    }
    case 'to220': return (
      <group>
        <mesh position={[0, 0.65, 0]} castShadow material={[MAT.blackPlastic, MAT.blackPlastic, MAT.blackPlastic, MAT.blackPlastic, mats[2], MAT.blackPlastic]}><boxGeometry args={[1.0, 0.9, 0.45]} /></mesh>
        <mesh position={[0, 1.4, -0.16]} material={MAT.steel} castShadow><boxGeometry args={[1.0, 0.65, 0.13]} /></mesh>
        <mesh position={[0, 1.5, -0.16]} rotation={[Math.PI / 2, 0, 0]} material={MAT.blackPlastic}><cylinderGeometry args={[0.18, 0.18, 0.14, 20]} /></mesh>
        {allPins(c).map((id) => { const [x, z] = pkgLocal(c, id); return <group key={id}><mesh position={[x, 0.2, 0.18]} material={MAT.steel}><boxGeometry args={[0.07, 0.04, 0.3]} /></mesh><mesh position={[x, 0.1, z]} material={MAT.steel}><boxGeometry args={[0.06, 0.2, 0.03]} /></mesh></group> })}
      </group>)
    case 'to92': return (
      <group>
        <mesh position={[0, 0.48, 0]} rotation={[0, Math.PI / 2, 0]} material={MAT.blackPlastic} castShadow><cylinderGeometry args={[0.24, 0.24, 0.5, 24, 1, false, 0, Math.PI]} /></mesh>
        <mesh position={[0, 0.48, 0]} material={mats}><boxGeometry args={[0.48, 0.5, 0.02]} /></mesh>
        {allPins(c).map((id) => { const [x] = pkgLocal(c, id); return <mesh key={id} position={[x, 0.12, 0]} material={MAT.steel}><boxGeometry args={[0.035, 0.24, 0.035]} /></mesh> })}
      </group>)
    case 'to263_5': return (
      <group>
        <mesh position={[0, 0.2, 0]} castShadow material={mats}><boxGeometry args={[1.0, 0.36, 0.9]} /></mesh>
        <mesh position={[0, 0.03, -0.55]} material={MAT.steel}><boxGeometry args={[0.95, 0.04, 0.3]} /></mesh>
        {allPins(c).map((id) => { const [x, z] = pkgLocal(c, id); return <mesh key={id} position={[x, 0.05, z - 0.09]} material={MAT.steel}><boxGeometry args={[0.07, 0.03, 0.22]} /></mesh> })}
      </group>)
    case 'jst': {
      const n = c.n ?? 2, w = n * 0.25 + 0.24
      return (
        <group>
          <mesh position={[0, 0.35, 0]} material={MAT.jst} castShadow><boxGeometry args={[w, 0.7, 0.575]} /></mesh>
          <mesh position={[0, 0.52, -0.16]} material={MAT.jst}><boxGeometry args={[w - 0.08, 0.36, 0.12]} /></mesh>
          {allPins(c).map((id) => { const [x, z] = pkgLocal(c, id); return <mesh key={id} position={[x, 0.5, z]} material={MAT.gold}><boxGeometry args={[0.064, 0.55, 0.064]} /></mesh> })}
          <mesh position={[pkgLocal(c, `${c.ref}.1`)[0], 0.705, 0.22]} material={MAT.blackPlastic}><boxGeometry args={[0.06, 0.01, 0.06]} /></mesh>
        </group>)
    }
    case 'jack': return (
      <group>
        <mesh position={[0, 0.55, 0]} material={MAT.blackPlastic} castShadow><boxGeometry args={[1.4, 1.1, 0.9]} /></mesh>
        <mesh position={[-0.71, 0.6, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.steelDark}><cylinderGeometry args={[0.3, 0.3, 0.04, 24]} /></mesh>
        <mesh position={[-0.71, 0.6, 0]} rotation={[0, 0, Math.PI / 2]} material={MAT.gold}><cylinderGeometry args={[0.1, 0.1, 0.05, 16]} /></mesh>
      </group>)
    case 'nano': return <NanoBody c={c} />
  }
}
function NanoBody({ c }: { c: Comp }) {
  const tex = useMemo(() => chipTexture('ESP32-S3', 'Nano'), [])
  return (
    <group position={[0, 0.25, 0]}>
      {[-1, 1].map((s) => <mesh key={s} position={[s * 0.762, -0.12, 0]} material={MAT.blackPlastic}><boxGeometry args={[0.25, 0.26, 3.9]} /></mesh>)}
      <RoundedBox args={[1.8, 0.16, 4.5]} radius={0.03} smoothness={2} position={[0, 0.08, 0]} castShadow><primitive object={MAT.arduino} attach="material" /></RoundedBox>
      {allPins(c).map((id) => { const [x, z] = pkgLocal(c, id); return <mesh key={id} position={[x, 0.08, z]} material={MAT.gold}><boxGeometry args={[0.1, 0.36, 0.1]} /></mesh> })}
      <mesh position={[0, 0.3, -1.1]} castShadow material={[MAT.rfShield, MAT.rfShield, new THREE.MeshStandardMaterial({ map: tex, color: '#dfe5ea', metalness: 0.85, roughness: 0.3 }), MAT.rfShield, MAT.rfShield, MAT.rfShield]}><boxGeometry args={[1.3, 0.28, 1.55]} /></mesh>
      <mesh position={[0, 0.27, 2.1]} material={MAT.steel} castShadow><boxGeometry args={[0.9, 0.32, 0.75]} /></mesh>
      <mesh position={[0, 0.27, 2.48]} material={MAT.blackPlastic}><boxGeometry args={[0.7, 0.14, 0.02]} /></mesh>
      <mesh position={[0.35, 0.2, 0.6]} material={MAT.blackPlastic}><boxGeometry args={[0.5, 0.1, 0.5]} /></mesh>
      <mesh position={[0.4, 0.19, 1.5]}><boxGeometry args={[0.15, 0.08, 0.1]} /><meshStandardMaterial color="#2a2a2a" emissive="#40ff90" emissiveIntensity={2} toneMapped={false} /></mesh>
    </group>
  )
}
/** one component: placed, rotated, lifting at the "every part" level */
function CompMesh({ c }: { c: Comp }) {
  const g = useRef<THREE.Group>(null)
  const k = liftK(c)
  useFrame(() => { if (g.current) g.current.position.y = TOP + compLift(anim.explode, k) })
  return (
    <group ref={g} position={[c.x, TOP, c.z + BOARD_Z]} rotation={[0, ((c.rot ?? 0) * Math.PI) / 180, 0]} userData={{ comp: c.ref }}>
      <Body c={c} />
    </group>
  )
}

/* ---------------- seat lines: each lifted pin drawn back to its pad ---------------- */
function SeatLines() {
  const ref = useRef<THREE.LineSegments>(null)
  const pins = useMemo(() => COMPS.flatMap((c) => allPins(c).map((id) => ({ id, c, k: liftK(c), xz: pinBoard(c, id.slice(c.ref.length + 1)) }))), [])
  const geo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pins.length * 6), 3)); return g }, [pins])
  useFrame(() => {
    const e2 = lv(anim.explode).e2
    if (!ref.current) return
    ref.current.visible = e2 > 0.02
    ;(ref.current.material as THREE.LineBasicMaterial).opacity = 0.2 * e2
    const a = geo.attributes.position as THREE.BufferAttribute
    pins.forEach((p, i) => { const up = compLift(anim.explode, p.k); a.setXYZ(i * 2, p.xz[0], TOP, p.xz[1] + BOARD_Z); a.setXYZ(i * 2 + 1, p.xz[0], TOP + up, p.xz[1] + BOARD_Z) })
    a.needsUpdate = true
  })
  return <lineSegments ref={ref} geometry={geo} frustumCulled={false}><lineBasicMaterial color="#6fb6e6" transparent opacity={0} depthWrite={false} /></lineSegments>
}

/* ---------------- 4-layer stack at the last explode level ---------------- */
function planeTexture(kind: 'gnd' | 'pwr' | 'bot') {
  const W = 1536, H = 975, sx = W / BOARD_W, sz = H / BOARD_D
  const px = (x: number) => (x + BOARD_W / 2) * sx, pz = (z: number) => (z + BOARD_D / 2) * sz
  return canvasTexture('plane-' + kind, W, H, (g) => {
    if (kind === 'bot') { g.fillStyle = '#0a2754'; g.fillRect(0, 0, W, H) }
    else { g.fillStyle = kind === 'gnd' ? '#c98a4b' : '#b9773d'; g.fillRect(14, 14, W - 28, H - 28) }
    const holes: XZ[] = []
    for (const c of COMPS) for (const id of allPins(c)) { const [, , th] = padSize(c); if (th || kind !== 'bot') holes.push(pinBoard(c, id.slice(c.ref.length + 1))) }
    if (kind === 'pwr') {
      const zone = (x0: number, z0: number, x1: number, z1: number, col: string, t: string) => { g.fillStyle = col; g.fillRect(px(x0), pz(z0), px(x1) - px(x0), pz(z1) - pz(z0)); g.fillStyle = '#20140a'; g.font = '700 44px "Geist", sans-serif'; g.textAlign = 'center'; g.fillText(t, px((x0 + x1) / 2), pz((z0 + z1) / 2)) }
      zone(-6.1, -3.9, -0.4, -0.5, '#d1874a', '+12 V')
      zone(-0.3, -3.9, 6.1, -2.4, '#c98647', '+12 V coils')
      zone(-6.1, -0.4, -0.3, 3.9, '#b8915c', '+3.3 V')
      zone(0.15, -0.75, 5.0, 2.75, '#a99a6a', '+3.3 V analog')
      zone(5.1, -2.3, 6.1, 3.9, '#c1925a', '+5 V')
      zone(-0.2, -0.3, 0.1, 3.9, '#c1925a', '')
    }
    if (kind === 'gnd') { g.fillStyle = '#20140a'; g.font = '700 60px "Geist", sans-serif'; g.textAlign = 'center'; g.fillText('L2  GND', px(0), pz(-0.2)) }
    if (kind === 'bot') { g.fillStyle = '#e9f1ff'; g.globalAlpha = 0.7; g.font = '700 54px "Geist", sans-serif'; g.textAlign = 'center'; g.fillText('L4  BOTTOM', px(0), pz(0)); g.globalAlpha = 1 }
    for (const [x, z] of holes) {
      g.fillStyle = kind === 'bot' ? '#d8b25e' : '#0a1b33'
      g.beginPath(); g.arc(px(x), pz(z), kind === 'bot' ? 7 : 11, 0, 7); g.fill()
    }
  })
}
function LayerStack() {
  const grp = useRef<THREE.Group>(null)
  const [open, setOpen] = useState(false)
  const layers = useRef<(THREE.Mesh | null)[]>([])
  const barrels = useRef<THREE.LineSegments>(null)
  const tex = useMemo(() => ({ gnd: planeTexture('gnd'), pwr: planeTexture('pwr'), bot: planeTexture('bot') }), [])
  const holes = useMemo(() => COMPS.flatMap((c) => allPins(c).filter(() => padSize(c)[2]).map((id) => pinBoard(c, id.slice(c.ref.length + 1)))), [])
  const geo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(holes.length * 6), 3)); return g }, [holes])
  const labels = ['L2 · ground plane', 'L3 · power planes', 'L4 · bottom copper']
  useFrame(() => {
    const e3 = lv(anim.explode).e3
    if (!grp.current) return
    grp.current.visible = e3 > 0.01
    if ((e3 > 0.3) !== open) setOpen(e3 > 0.3)
    grp.current.position.y = boardLift(anim.explode)
    layers.current.forEach((m, i) => { if (m) { m.position.y = BOARD_Y - 0.08 - (i + 1) * 1.05 * e3; ((m.material as THREE.Material) as THREE.MeshStandardMaterial).opacity = Math.min(1, e3 * 1.5) } })
    const a = geo.attributes.position as THREE.BufferAttribute
    holes.forEach(([x, z], i) => { a.setXYZ(i * 2, x, BOARD_Y, z + BOARD_Z); a.setXYZ(i * 2 + 1, x, BOARD_Y - 0.08 - 3 * 1.05 * e3, z + BOARD_Z) })
    a.needsUpdate = true
    if (barrels.current) (barrels.current.material as THREE.LineBasicMaterial).opacity = 0.55 * e3
  })
  return (
    <group ref={grp} visible={false}>
      {(['gnd', 'pwr', 'bot'] as const).map((k, i) => (
        <mesh key={k} ref={(m) => { layers.current[i] = m }} position={[0, BOARD_Y, BOARD_Z]} userData={{ keepMat: true }}>
          <boxGeometry args={[BOARD_W, 0.035, BOARD_D]} />
          <meshStandardMaterial map={tex[k]} metalness={k === 'bot' ? 0.1 : 0.75} roughness={0.4} transparent opacity={0} />
          {open && <Html position={[-BOARD_W / 2 - 0.2, 0, BOARD_D / 2 - i * 0.9]} center style={{ pointerEvents: 'none' }}><div className="label-chip"><b>{['L2', 'L3', 'L4'][i]}</b>{labels[i].split(' · ')[1]}</div></Html>}
        </mesh>
      ))}
      <lineSegments ref={barrels} geometry={geo} frustumCulled={false}><lineBasicMaterial color="#e2b75c" transparent opacity={0} /></lineSegments>
    </group>
  )
}

/* ---------------- pin picking + labels when zoomed in ---------------- */
const PIN_LIST = COMPS.flatMap((c) => allPins(c))
function PinPicker() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const ring = useRef<THREE.InstancedMesh>(null)
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), v: new THREE.Vector3(), z: new THREE.Matrix4().makeScale(0, 0, 0) }), [])
  useFrame(() => {
    const m = ref.current, r = ring.current
    if (!m || !r) return
    const s = store.get()
    const hiNet = s.selPin ? NET_OF[s.selPin] : s.hoverPin ? NET_OF[s.hoverPin] : null
    let n = 0
    PIN_LIST.forEach((id, i) => {
      pinWorld(id, anim.explode, tmp.v, 0.03)
      tmp.m.makeScale(0.16, 0.12, 0.16).setPosition(tmp.v)
      m.setMatrixAt(i, tmp.m)
      if (hiNet && NET_OF[id] === hiNet && hiNet !== 'GND') { tmp.m.makeScale(1, 1, 1).setPosition(tmp.v.x, tmp.v.y + 0.02, tmp.v.z); r.setMatrixAt(n++, tmp.m) }
    })
    for (let i = n; i < r.count; i++) r.setMatrixAt(i, tmp.z)
    m.instanceMatrix.needsUpdate = true
    r.instanceMatrix.needsUpdate = true
    const pulse = 0.9 + Math.sin(anim.time * 5) * 0.25
    ;(r.material as THREE.MeshBasicMaterial).color.setRGB(0.5 * pulse, 1.25 * pulse, 1.6 * pulse)
  })
  const id = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.instanceId !== undefined ? PIN_LIST[e.instanceId] : null)
  return (
    <>
      <instancedMesh ref={ref} args={[undefined, undefined, PIN_LIST.length]} frustumCulled={false} userData={{ keepMat: true }}
        onPointerMove={(e) => { e.stopPropagation(); const p = id(e); if (p && store.get().hoverPin !== p) store.set({ hoverPin: p }); store.pointer = [e.nativeEvent.clientX, e.nativeEvent.clientY]; document.body.style.cursor = 'crosshair' }}
        onPointerOut={() => { store.set({ hoverPin: null }); document.body.style.cursor = '' }}
        onClick={(e) => { e.stopPropagation(); if (e.delta > 4) return; const p = id(e); if (p) store.set({ selPin: p, selComp: p.split('.')[0], probe: p, selected: null }) }}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </instancedMesh>
      <instancedMesh ref={ring} args={[undefined, undefined, 64]} frustumCulled={false} userData={{ keepMat: true }} renderOrder={9}>
        <torusGeometry args={[0.075, 0.016, 8, 24]} />
        <meshBasicMaterial toneMapped={false} transparent depthWrite={false} />
      </instancedMesh>
    </>
  )
}

/** pin number + name labels appear for the components closest to the camera once zoomed in */
function PinLabels() {
  const { camera } = useThree()
  const [near, setNear] = useState<string[]>([])
  const frame = useRef(0)
  const v = useMemo(() => new THREE.Vector3(), [])
  const labels = useStore((s) => s.labels)
  useFrame(() => {
    if (++frame.current % 8) return
    const d = COMPS.map((c) => ({ ref: c.ref, d: compWorld(c, anim.explode, v).distanceTo(camera.position) })).filter((x) => x.d < 3.2).sort((a, b) => a.d - b.d).slice(0, 3).map((x) => x.ref)
    if (d.join() !== near.join()) setNear(d)
  })
  if (!labels) return null
  return <>{near.flatMap((ref) => allPins(COMP[ref]).map((id) => <PinLabel key={id} id={id} />))}</>
}
function PinLabel({ id }: { id: string }) {
  const g = useRef<THREE.Group>(null)
  const net = NET_OF[id]
  const cls = net ? NET_BY[net].cls : null
  const col = cls && cls !== 'gnd' ? NET_INFO[cls].color : '#9db6d6'
  useFrame(() => { if (g.current) pinWorld(id, anim.explode, g.current.position, 0.12) })
  const num = id.split('.')[1]
  return (
    <group ref={g}>
      <Html center zIndexRange={[18, 0]} style={{ pointerEvents: 'none' }}>
        <div className="pin-chip" style={{ borderColor: col }}><b>{/^\d+$/.test(num) ? num : ''}</b>{pinName(id).split(' ')[0]}{net && net !== 'GND' ? <i style={{ color: col }}>{net}</i> : net === 'GND' ? <i>GND</i> : null}</div>
      </Html>
    </group>
  )
}

/* ---------------- the board ---------------- */
export function Board() {
  const tex = useMemo(() => boardTexture(), [])
  const pcbMats = useMemo(() => {
    const edge = new THREE.MeshStandardMaterial({ color: '#c9c2a0', roughness: 0.7 })
    const top = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.35 })
    const bot = new THREE.MeshStandardMaterial({ color: '#0a2754', roughness: 0.5 })
    return [edge, edge, top, bot, edge, edge]
  }, [tex])
  const groups = useMemo(() => {
    const m = new Map<string, Comp[]>()
    for (const c of COMPS) m.set(c.group, [...(m.get(c.group) ?? []), c])
    return [...m.entries()]
  }, [])
  return (
    <>
      <Part id="board" ex="board">
        <mesh position={[0, BOARD_Y, BOARD_Z]} material={pcbMats} castShadow receiveShadow><boxGeometry args={[BOARD_W, T, BOARD_D]} /></mesh>
        <Copper />
        {([[-5.95, -3.65], [5.95, -3.65], [-5.95, 3.65], [5.95, 3.65]] as XZ[]).map(([x, z]) => (
          <mesh key={x + '' + z} position={[x, TOP + 0.04, z + BOARD_Z]} material={MAT.steel}><cylinderGeometry args={[0.26, 0.26, 0.08, 6]} /></mesh>
        ))}
      </Part>
      {groups.map(([gid, list]) => (
        <Part key={gid} id={gid} ex="board">
          {list.map((c) => <CompMesh key={c.ref} c={c} />)}
        </Part>
      ))}
      <BoardFollower>
        <SeatLines />
      </BoardFollower>
      <LayerStack />
      <PinPicker />
      <PinLabels />
      <Standoffs />
    </>
  )
}
/** group that rides with the board lift (for helpers drawn in board space) */
function BoardFollower({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useFrame(() => { if (g.current) g.current.position.y = boardLift(anim.explode) })
  return <group ref={g}>{children}</group>
}
/** brass standoffs stay on the manifold while the board lifts away */
function Standoffs() {
  return (
    <Part id="board-standoffs" pick="board">
      {([[-5.95, -3.65], [5.95, -3.65], [-5.95, 3.65], [5.95, 3.65]] as XZ[]).map(([x, z]) => (
        <mesh key={x + '' + z} position={[x, BOARD_Y - 1.0, z + BOARD_Z]} material={MAT.brass}><cylinderGeometry args={[0.22, 0.22, 1.85, 6]} /></mesh>
      ))}
    </Part>
  )
}

export { COMPS, COMP, NETS, NET_OF, SEGS as BOARD_SEGS }
export const BOARD_EXPLODE: [number, number, number] = [0, 3.6, 0]
