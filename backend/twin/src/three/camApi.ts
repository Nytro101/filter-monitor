import * as THREE from 'three'
import type { CameraControls } from '@react-three/drei'

/** small bridge so UI and scene objects can drive the camera */
let cc: CameraControls | null = null
const box = new THREE.Box3()
export const camApi = {
  set(c: CameraControls | null) { cc = c },
  fit(obj: THREE.Object3D, pad = 1.4) {
    if (!cc) return
    box.setFromObject(obj)
    if (box.isEmpty()) return
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3())
    const r = Math.max(size.x, size.y, size.z) * pad + 0.25
    const dir = new THREE.Vector3().subVectors(cc.camera.position, cc.getTarget(new THREE.Vector3())).normalize()
    if (dir.y < 0.35) { dir.y = 0.6; dir.normalize() }
    const p = c.clone().addScaledVector(dir, r * 1.6)
    cc.setLookAt(p.x, p.y, p.z, c.x, c.y, c.z, true)
  },
  lookAt(pos: THREE.Vector3, dist = 1.2, minY = 0.4) {
    if (!cc) return
    const dir = new THREE.Vector3().subVectors(cc.camera.position, cc.getTarget(new THREE.Vector3())).normalize()
    if (dir.y < minY) { const h = Math.hypot(dir.x, dir.z) || 1; dir.x = (dir.x / h) * Math.sqrt(1 - minY * minY); dir.z = (dir.z / h) * Math.sqrt(1 - minY * minY); dir.y = minY }
    const p = pos.clone().addScaledVector(dir, dist)
    cc.setLookAt(p.x, p.y, p.z, pos.x, pos.y, pos.z, true)
  },
  dolly(f: number) { if (cc) cc.dolly(cc.distance * f, true) },
  distance() { return cc?.distance ?? 20 },
  fov() { return cc ? (cc.camera as THREE.PerspectiveCamera).fov : 34 },
}
