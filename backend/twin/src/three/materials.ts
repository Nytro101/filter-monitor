import * as THREE from 'three'

const cache = new Map<string, THREE.Texture>()

export function canvasTexture(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  cache.set(key, t)
  return t
}

/** dark IC top with laser-style marking */
export function chipTexture(text: string, sub = '') {
  return canvasTexture('chip:' + text + sub, 256, 128, (g, w, h) => {
    g.fillStyle = '#17191c'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#8b9096'
    g.font = '600 34px "Geist Mono", monospace'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, w / 2, h / 2 - (sub ? 14 : 0))
    if (sub) {
      g.font = '500 22px "Geist Mono", monospace'
      g.fillText(sub, w / 2, h / 2 + 22)
    }
    g.fillStyle = '#2a2d31'
    g.beginPath()
    g.arc(18, 18, 8, 0, 7)
    g.fill()
  })
}

export function labelTexture(key: string, lines: { t: string; x: number }[], w = 1024, h = 128, color = '#c9d6e3', bg = 'rgba(0,0,0,0)') {
  return canvasTexture('lbl:' + key, w, h, (g) => {
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
    g.fillStyle = color
    g.font = '600 40px "Geist", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const l of lines) g.fillText(l.t, l.x * w, h / 2)
  })
}

const phys = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(o)
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o)

export const MAT = {
  shell: phys({ color: '#e8edf3', roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
  shellDark: std({ color: '#2b3442', roughness: 0.62 }),
  graphite: std({ color: '#1f2631', roughness: 0.55, metalness: 0.1 }),
  smoke: phys({ color: '#294a73', roughness: 0.12, transparent: true, opacity: 0.5, clearcoat: 1, depthWrite: false }),
  acrylic: phys({ color: '#d7efff', roughness: 0.04, transparent: true, opacity: 0.13, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4 }),
  channel: phys({ color: '#7fd0ff', roughness: 0.1, transparent: true, opacity: 0.42, depthWrite: false, emissive: '#1b6fb0', emissiveIntensity: 0.35 }),
  water: new THREE.MeshBasicMaterial({ color: '#4ab8ff', transparent: true, opacity: 0.22, depthWrite: false }),
  glass: phys({ color: '#e3f4ff', roughness: 0.02, transparent: true, opacity: 0.18, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }),
  brass: std({ color: '#c9974a', roughness: 0.28, metalness: 1 }),
  steel: std({ color: '#c6ced6', roughness: 0.22, metalness: 1 }),
  steelDark: std({ color: '#7d8791', roughness: 0.35, metalness: 1 }),
  gold: std({ color: '#e2b75c', roughness: 0.25, metalness: 1 }),
  copper: std({ color: '#b8703f', roughness: 0.3, metalness: 1 }),
  blackPlastic: std({ color: '#15181c', roughness: 0.5 }),
  petg: std({ color: '#121519', roughness: 0.7 }),
  whitePlastic: std({ color: '#eceae3', roughness: 0.5 }),
  jst: std({ color: '#f2efe6', roughness: 0.45 }),
  blueCollet: std({ color: '#2f78e0', roughness: 0.4 }),
  coil: std({ color: '#191b1f', roughness: 0.35, metalness: 0.2 }),
  rubberRed: std({ color: '#c8352a', roughness: 0.8 }),
  arduino: std({ color: '#0f8a93', roughness: 0.45 }),
  rfShield: std({ color: '#cfd5db', roughness: 0.3, metalness: 0.9 }),
  resistor: std({ color: '#202020', roughness: 0.5 }),
  ceramic: std({ color: '#c9b893', roughness: 0.6 }),
  electrolytic: std({ color: '#1c2f6b', roughness: 0.35, metalness: 0.3 }),
  inductor: std({ color: '#2a2a2a', roughness: 0.6 }),
  ledEpoxy: phys({ color: '#d9d6ff', roughness: 0.05, transparent: true, opacity: 0.75, clearcoat: 1 }),
  pdBody: std({ color: '#0c0c10', roughness: 0.2, metalness: 0.2 }),
  pdWindow: phys({ color: '#6b7fae', roughness: 0.05, metalness: 0.5, clearcoat: 1 }),
  filterYellow: phys({ color: '#ffcf3d', roughness: 0.05, transparent: true, opacity: 0.8 }),
  filterUV: phys({ color: '#4b2d7a', roughness: 0.05, transparent: true, opacity: 0.85 }),
  tube: phys({ color: '#e4f1f8', roughness: 0.15, transparent: true, opacity: 0.35, depthWrite: false, clearcoat: 0.6 }),
  cable: std({ color: '#1a1c20', roughness: 0.6 }),
  pcbGreen: std({ color: '#1f6a3f', roughness: 0.5 }),
  chrome: std({ color: '#dfe6ec', roughness: 0.18, metalness: 0.85 }),
  white: std({ color: '#f4f5f2', roughness: 0.4 }),
  carbon: std({ color: '#26231f', roughness: 0.95 }),
  grey: std({ color: '#8a929b', roughness: 0.5 }),
  red: std({ color: '#d0392b', roughness: 0.45 }),
}
