import * as THREE from 'three'

/**
 * Explode levels: 0 assembled, 1 opened (lid, walls, board up), 2 every part off its seat,
 * 3 the PCB splits into its four copper layers.
 */
export const LEVELS = [
  { v: 0, name: 'Closed' },
  { v: 1, name: 'Opened' },
  { v: 2, name: 'All parts' },
  { v: 3, name: 'Layers' },
]
const c01 = (x: number) => Math.min(1, Math.max(0, x))
const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2)
export const lv = (e: number) => ({ e1: ease(c01(e)), e2: ease(c01(e - 1)), e3: ease(c01(e - 2)) })

/** board group height above its seat */
export const boardLift = (e: number) => { const { e1, e2, e3 } = lv(e); return 3.6 * e1 + 2.6 * e2 + 2.4 * e3 }
/** extra lift of each component above the board at level 2 (staggered by kind) */
export const compLift = (e: number, k = 1) => 1.25 * k * lv(e).e2

const SENSORS = new Set(['vb', 'va', 'vping', 'p1', 'p2', 'temp', 'cond', 'salt', 'flow', 'coupon', 'chem'])

export function exOffset(key: string, e: number, out = new THREE.Vector3()): THREE.Vector3 {
  const { e1, e2 } = lv(e)
  out.set(0, 0, 0)
  if (key === 'lid') return out.set(0, 4.5 * e1 + 5 * e2, 0)
  if (key === 'board') return out.set(0, boardLift(e), 0)
  if (key === 'base') return out.set(0, -1.6 * e1 - 1.4 * e2, 0)
  if (key === 'front') return out.set(0, 0, 3.2 * e1 + 1.6 * e2)
  if (key === 'back') return out.set(0, 0.8 * e2, -3.4 * e1 - 2 * e2)
  if (key === 'left') return out.set(-3.4 * e1 - 1.5 * e2, 0, 0)
  if (key === 'right') return out.set(3.4 * e1 + 1.5 * e2, 0, 0)
  if (key === 'ports') return out.set(0, 0, -1.6 * e2)
  if (SENSORS.has(key)) return out.set(0, (key === 'flow' ? 1.4 : 2.3) * e2, 0)
  if (key === 'cell') return out.set(0, 2.3 * e2, 0)
  if (key === 'led') return out.set(-1.5 * e2, 2.3 * e2, 0)
  if (key === 'pd1') return out.set(1.5 * e2, 2.3 * e2, 0)
  if (key === 'pd2') return out.set(0, 2.3 * e2, 1.5 * e2)
  if (key === 'pdref') return out.set(-0.8 * e2, 3.3 * e2, -0.8 * e2)
  if (key === 'uv') return out.set(0, 3.6 * e2, 0)
  if (key === 'cellwater') return out.set(0, 2.3 * e2, 0)
  if (key === 'piezo') return out.set(0, 0, 1.6 * e2)
  if (key === 'pod') return out.set(2.2 * e2, 0, 0)
  if (key === 'pbay') return out.set(0, 0, 0)
  if (key === 'pump') return out.set(-1.2 * e2, 0, 0)
  return out
}
