import * as THREE from 'three'

export const TY = 1.85 // upper channel level (line water)
export const LY = 1.15 // lower channel level (sample + drain)
export const CELL = new THREE.Vector3(2.9, 3.2, 1.3)
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** polyline with rounded corners as a curve */
export function rounded(pts: THREE.Vector3[], r = 0.35) {
  const cp = new THREE.CurvePath<THREE.Vector3>()
  let prev = pts[0].clone()
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1]
    const d1 = b.clone().sub(a), d2 = c.clone().sub(b)
    const rr = Math.min(r, d1.length() / 2, d2.length() / 2)
    d1.normalize(); d2.normalize()
    const p1 = b.clone().addScaledVector(d1, -rr), p2 = b.clone().addScaledVector(d2, rr)
    if (prev.distanceTo(p1) > 1e-4) cp.add(new THREE.LineCurve3(prev, p1))
    cp.add(new THREE.QuadraticBezierCurve3(p1, b.clone(), p2))
    prev = p2
  }
  cp.add(new THREE.LineCurve3(prev, pts[pts.length - 1].clone()))
  return cp
}

export type Flow = { pts: THREE.Vector3[]; kind: 'before' | 'after' | 'drain'; tube: boolean }
/** all water routes inside the unit, in world coordinates (cm) */
export const FLOWS: Record<string, Flow> = {
  in: { kind: 'before', tube: true, pts: [V(-5, TY, -7.5), V(-5, TY, -1.2)] },
  toFilter: { kind: 'before', tube: true, pts: [V(-5, TY, -1.2), V(-3, TY, -1.2), V(-3, TY, -7.5)] },
  fromFilter: { kind: 'after', tube: true, pts: [V(-0.5, TY, -7.5), V(-0.5, TY, -1.2)] },
  out: { kind: 'after', tube: true, pts: [V(-0.5, TY, -1.2), V(3.2, TY, -1.2), V(5, TY, -1.2), V(5, TY, -7.5)] },
  sampleB: { kind: 'before', tube: true, pts: [V(-5, TY, -1.2), V(-5, TY, 0.6), V(-5, 2.75, 0.6), V(-3.8, 2.75, 0.6), V(-3.8, LY, 0.6), V(-3.8, LY, 1.75), V(2.35, LY, 1.75), V(2.35, CELL.y - 0.2, 1.75), V(2.9, CELL.y, 1.3)] },
  sampleA: { kind: 'after', tube: true, pts: [V(-0.5, TY, -1.2), V(-0.5, TY, 0.6), V(-0.5, 2.75, 0.6), V(0.7, 2.75, 0.6), V(0.7, LY, 0.6), V(0.7, LY, 0.95), V(2.9, LY, 0.95), V(2.9, CELL.y - 0.3, 0.95), V(2.9, CELL.y, 1.3)] },
  drain: { kind: 'drain', tube: true, pts: [V(2.9, CELL.y, 1.3), V(3.4, CELL.y - 0.3, 1.3), V(3.6, LY, 1.3), V(4.5, LY, 1.3), V(4.5, LY, -0.2), V(1.5, LY, -0.2), V(1.5, LY, -3.0), V(1.5, TY, -3.6), V(1.5, TY, -7.5)] },
}
export const CURVES = Object.fromEntries(Object.entries(FLOWS).map(([k, f]) => [k, rounded(f.pts, 0.3)])) as Record<string, THREE.CurvePath<THREE.Vector3>>

/* ---------------- external rig (simulate mode), real scale in cm ----------------
 * Bench top is y = 0. Main line height FY, behind the unit at FZ.
 * Filter: 10" style clear housing (OD 8.8, about 27 long with caps), 6 cm carbon block.
 * Unit ports (1/4" tube) sit on its back wall at y = TY, z = -7.5.
 */
export const FILTER = { x0: -13.5, x1: 13.5, y: 10, z: -20, r: 4.4 }
const FY = FILTER.y, FZ = FILTER.z
export const TEE_A = V(-18, FY, FZ), TEE_B = V(18, FY, FZ)
export const TAP = V(-46, 0, -13)
export const TAP_END = V(-41.5, FY, -13)
export const BUCKET = V(40, 0, -6)
export const BUCKET_H = 13
/** spin: rotate offset around the filter axis so particles fill the annulus */
export const XFLOWS: Record<string, { pts: THREE.Vector3[]; spin?: boolean; slow?: number; grav?: boolean; r?: number }> = {
  xTap: { pts: [TAP_END, V(-30, FY, -13), V(-24, TY, -10), V(-5, TY, -10), V(-5, TY, -7.5)], r: 3 },
  xToFilter: { pts: [V(-3, TY, -7.5), V(-3, TY, -11.5), V(-3, 6, -14.5), V(-18, 6, -16.5), TEE_A], r: 2.5 },
  xFilter: { pts: [TEE_A, V(-11.5, FY, FZ), V(-9, FY + 3.55, FZ), V(-1, FY + 3.55, FZ), V(0, FY + 0.3, FZ), V(9.5, FY, FZ), TEE_B], spin: true, slow: 0.55, r: 1.2 },
  xGap: { pts: [TEE_A, V(-11.5, FY, FZ), V(-9, FY + 3.95, FZ), V(9, FY + 3.95, FZ), V(11.5, FY, FZ), TEE_B], spin: true, slow: 1.2, r: 1.2 },
  xBypass: { pts: [TEE_A, V(-18, FY + 13, FZ), V(18, FY + 13, FZ), TEE_B], r: 3 },
  xFromFilter: { pts: [TEE_B, V(18, 6, -16.5), V(-0.5, 6, -12.5), V(-0.5, TY, -11), V(-0.5, TY, -7.5)], r: 2.5 },
  xOut: { pts: [V(5, TY, -7.5), V(5, TY, -9.5), V(20, TY, -9.5), V(28, 16, -7), V(40, 16, -6), V(40, 13.5, -6)], r: 3 },
  xOutFall: { pts: [V(40, 13.5, -6), V(40, 2, -6)], grav: true },
  xDrain: { pts: [V(1.5, TY, -7.5), V(1.5, TY, -8.6), V(1.5, 0.7, -9), V(20, 0.7, -2), V(31, 0.7, -0.5), V(33, 15, -1), V(36.5, 15, -2.5), V(36.5, 13.5, -2.5)], r: 2 },
  xDrainFall: { pts: [V(36.5, 13.5, -2.5), V(36.5, 2, -2.5)], grav: true },
}
export const XCURVES = Object.fromEntries(Object.entries(XFLOWS).map(([k, f]) => [k, rounded(f.pts, f.r ?? 0.3)])) as Record<string, THREE.CurvePath<THREE.Vector3>>
