import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { anim, store } from '../store'
import { exOffset } from './explode'
import { camApi } from './camApi'
import { STAGES } from '../data/stages'
import { CSTEPS } from '../data/circuit'

type MatRec = { m: THREE.Material & { emissive?: THREE.Color; emissiveIntensity?: number; opacity: number; transparent: boolean; depthWrite: boolean }; op: number; tr: boolean; dw: boolean; em: THREE.Color | null; ei: number }
const ACCENT = new THREE.Color('#f0c03a')

/**
 * A selectable piece of the unit. Moves along `explode` as the unit comes apart,
 * glows when selected or in focus, and fades when the stage ghosts it.
 * `pick` is the catalog id used by the inspector (defaults to id).
 */
export function Part({ id, pick, ex, children, ghostable = true, show = true }: { id: string; pick?: string; ex?: string; children: ReactNode; ghostable?: boolean; show?: boolean }) {
  const g = useRef<THREE.Group>(null)
  const mats = useRef<MatRec[]>([])
  const cur = useRef({ hl: 0, gh: 0, vis: show ? 1 : 0 })
  const key = pick ?? id

  useLayoutEffect(() => {
    const recs: MatRec[] = []
    g.current?.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || mesh.userData.keepMat) return
      const src = mesh.material as THREE.Material | THREE.Material[]
      const list = (Array.isArray(src) ? src : [src]).map((x) => x.clone() as MatRec['m'])
      mesh.material = Array.isArray(src) ? list : list[0]
      mesh.userData.part = key
      for (const m of list) recs.push({ m, op: m.opacity, tr: m.transparent, dw: m.depthWrite, em: m.emissive ? m.emissive.clone() : null, ei: m.emissiveIntensity ?? 1 })
    })
    mats.current = recs
    return () => recs.forEach((r) => r.m.dispose())
  }, [key])

  useFrame((_, dt) => {
    if (!g.current) return
    const s = store.get()
    const st = STAGES[s.stage]
    const k = 1 - Math.exp(-dt * 7)
    if (ex) exOffset(ex, anim.explode, g.current.position)
    const circuit = s.mode === 'circuit'
    const inspect = s.mode === 'inspect'
    const focused = inspect || s.mode === 'simulate' ? false : circuit ? CSTEPS[s.cstep].parts.includes(key) : st.focus.includes(key)
    const pulse = 0.75 + 0.25 * Math.sin(anim.time * 3.2)
    const hlT = (s.selected === key ? 1 : s.hovered === key ? 0.75 : focused && !s.selected ? 0.45 * pulse : 0) * (inspect ? 0.3 : 1)
    let ghT = 0
    if (ghostable) {
      if (!circuit && !inspect && s.mode !== 'simulate' && st.ghost?.includes(key)) ghT = 0.86
      if (circuit && (key === 'manifold' || key === 'ports')) ghT = 0.5
      if (s.xray && (key === 'shell' || key === 'lid')) ghT = 0.9
    }
    const visT = show ? 1 : 0
    cur.current.hl += (hlT - cur.current.hl) * k
    cur.current.gh += (ghT - cur.current.gh) * k
    cur.current.vis += (visT - cur.current.vis) * k
    const { hl, gh, vis } = cur.current
    g.current.visible = vis > 0.02
    for (const r of mats.current) {
      const fade = (1 - gh) * Math.min(1, vis)
      const op = r.op * fade
      const needT = r.tr || fade < 0.995
      if (r.m.transparent !== needT) { r.m.transparent = needT; r.m.needsUpdate = true }
      r.m.opacity = op
      r.m.depthWrite = fade > 0.6 ? r.dw : false
      if (r.em && r.m.emissive) {
        r.m.emissive.copy(r.em).lerp(ACCENT, Math.min(1, hl * 0.55))
        r.m.emissiveIntensity = r.em.getHex() === 0 ? hl * 0.9 : Math.max(r.ei, hl)
      }
    }
  })

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (store.get().hovered !== key) store.set({ hovered: key })
    document.body.style.cursor = 'pointer'
  }
  const onOut = () => {
    if (store.get().hovered === key) store.set({ hovered: null })
    document.body.style.cursor = ''
  }
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > 4) return
    if (store.get().mode === 'inspect') {
      const ref = (e.object.parent && findComp(e.object)) || null
      store.set({ selected: key, selComp: ref, selPin: null })
    } else store.set({ selected: key })
  }
  const onDbl = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    const comp = findCompObj(e.object)
    camApi.fit(comp ?? g.current!, comp ? 2.2 : 1.3)
    if (comp) store.set({ selComp: comp.userData.comp, selected: key, selPin: null })
  }
  return (
    <group ref={g} onPointerOver={onOver} onPointerOut={onOut} onClick={onClick} onDoubleClick={onDbl}>
      {children}
    </group>
  )
}

function findCompObj(o: THREE.Object3D | null): THREE.Object3D | null {
  while (o) { if (o.userData?.comp) return o; o = o.parent }
  return null
}
function findComp(o: THREE.Object3D): string | null {
  return findCompObj(o)?.userData.comp ?? null
}
