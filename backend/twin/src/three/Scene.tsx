import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraControls, ContactShadows, Environment, Grid, Html, Lightformer } from '@react-three/drei'
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { Unit } from './Unit'
import { Rig as SimRig } from './Rig'
import { Flow, Optics, CycleClock } from './Flow'
import { CircuitLayer, ModelDriver } from './Traces'
import { camApi } from './camApi'
import { exOffset } from './explode'
import { CSTEPS } from '../data/circuit'
import { BOARD_EXPLODE } from './Board'
import { PARTS } from '../data/parts'
import { STAGES } from '../data/stages'
import { anim, store, useStore } from '../store'
import { SHEET_W } from '../ui/Sheet'

function Backdrop() {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color('#2e6299') }, mid: { value: new THREE.Color('#174172') }, bot: { value: new THREE.Color('#0b2140') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.7, h)) : mix(mid, bot, smoothstep(0.0, 0.35, -h));
      float glow = pow(max(0.0, 1.0 - length(vP.xz - vec2(0.0, 0.2))), 3.0) * 0.12; gl_FragColor = vec4(c + glow, 1.0); }`,
  }), [])
  return <mesh material={mat} scale={300}><sphereGeometry args={[1, 48, 24]} /></mesh>
}

const BOARD_PARTS = new Set(['board', 'nano', 'ads1', 'ads2', 'opa', 'ledq', 'power', 'drivers', 'conn'])

function Label({ id }: { id: string }) {
  const p = PARTS.find((x) => x.id === id)!
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!g.current) return
    const e = BOARD_PARTS.has(id) ? anim.explode : id === 'lid' ? anim.explode : 0
    const off = id === 'lid' ? 4.5 : BOARD_EXPLODE[1]
    g.current.position.set(p.label[0], p.label[1] + off * e * (BOARD_PARTS.has(id) || id === 'lid' ? 1 : 0), p.label[2])
  })
  return (
    <group ref={g}>
      <Html center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
        <div className="label-chip"><b>{p.version}</b>{p.name}</div>
      </Html>
    </group>
  )
}

function Labels() {
  const stage = useStore((s) => s.stage)
  const labels = useStore((s) => s.labels)
  const hovered = useStore((s) => s.hovered)
  const selected = useStore((s) => s.selected)
  const isef = useStore((s) => s.isef)
  const pitcher = useStore((s) => s.pitcher)
  const mode = useStore((s) => s.mode)
  const cstep = useStore((s) => s.cstep)
  if (!labels) return null
  const ids = new Set<string>(mode === 'inspect' || mode === 'simulate' ? [] : mode === 'circuit' ? CSTEPS[cstep].parts : [...STAGES[stage].focus])
  if (hovered) ids.add(hovered)
  if (selected) ids.add(selected)
  const shown = [...ids].filter((id) => PARTS.some((p) => p.id === id)).filter((id) => {
    const p = PARTS.find((x) => x.id === id)!
    if (p.group === 'ISEF' && !isef) return false
    if (id === 'pump' && !pitcher) return false
    return true
  })
  return <>{shown.map((id) => <Label key={id} id={id} />)}</>
}

/** floor drops with the base as the unit comes apart */
function Floor({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useFrame(() => { if (g.current) { g.current.position.y = exOffset('base', anim.explode, tmpFloor).y; g.current.visible = store.get().mode !== 'simulate' } })
  return <group ref={g}>{children}</group>
}
const tmpFloor = new THREE.Vector3()

/** key light; its shadow box grows to cover the whole bench in Simulate mode */
function KeyLight() {
  const l = useRef<THREE.DirectionalLight>(null)
  const mode = useStore((s) => s.mode)
  useEffect(() => {
    const L = l.current
    if (!L) return
    const big = mode === 'simulate'
    const c = L.shadow.camera as THREE.OrthographicCamera
    const h = big ? 80 : 14
    c.left = -h; c.right = h; c.top = h; c.bottom = -h; c.far = big ? 220 : 50
    c.updateProjectionMatrix()
    L.position.set(...((big ? [30, 70, 45] : [9, 18, 11]) as [number, number, number]))
    L.shadow.mapSize.set(big ? 4096 : 2048, big ? 4096 : 2048)
    L.shadow.map?.dispose(); L.shadow.map = null as any
  }, [mode])
  return (
    <directionalLight ref={l} position={[9, 18, 11]} intensity={2.4} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
      <orthographicCamera attach="shadow-camera" args={[-14, 14, 14, -14, 1, 50]} />
    </directionalLight>
  )
}

/**
 * Lens shift in pixels so the scene centers in the space the side sheets leave free.
 * Pixel based, so it stays right at any zoom (a world-space offset would not).
 */
function ViewShift() {
  const { camera, size } = useThree()
  const leftOpen = useStore((s) => s.leftOpen)
  const rightOpen = useStore((s) => s.rightOpen)
  const mode = useStore((s) => s.mode)
  const cur = useRef(0)
  const target = useMemo(() => {
    if (size.width < 640) return 0
    const left = size.width >= 1024 ? (leftOpen ? SHEET_W.left + 12 : 0) : 0
    const right = rightOpen ? (mode === 'teardown' ? 372 : 412) + 12 : 0
    return (left - right) / 2
  }, [size.width, leftOpen, rightOpen, mode])
  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera
    const prev = cur.current
    cur.current += (target - cur.current) * Math.min(1, dt * 6)
    if (Math.abs(cur.current - prev) < 0.01 && cam.view?.enabled && cam.view.fullWidth === size.width && cam.view.fullHeight === size.height) return
    cam.setViewOffset(size.width, size.height, -cur.current, 0, size.width, size.height)
  })
  useEffect(() => () => (camera as THREE.PerspectiveCamera).clearViewOffset(), [camera])
  return null
}

function Rig() {
  const ref = useRef<CameraControls>(null)
  useEffect(() => { camApi.set(ref.current); return () => camApi.set(null) }, [])
  const stage = useStore((s) => s.stage)
  const mode = useStore((s) => s.mode)
  const cstep = useStore((s) => s.cstep)
  useEffect(() => {
    if (mode === 'inspect') { ref.current?.setLookAt(18, 21, 24, 0, 6, 0, true); return }
    if (mode === 'simulate') {
      // whole bench, seen from the front and a little above
      // pull back further when the side sheets leave less free width (the bench is about 96 cm wide)
      const narrow = window.innerWidth / window.innerHeight < 1, free = window.innerWidth - 40 // sheets start hidden; the lens shift handles them when opened
      const k = narrow ? 2.9 : Math.min(2.2, Math.max(1, 900 / Math.max(free, 300))), ty = narrow ? -30 : 1
      ref.current?.setLookAt(-2 + 6 * k, ty + 58 * k, -12 + 136 * k, -2, ty, -12, true)
      return
    }
    const s = mode === 'circuit' ? CSTEPS[cstep] : STAGES[stage]
    const aspect = window.innerWidth / window.innerHeight
    const k = (aspect < 1 ? 1.9 : aspect < 1.4 ? 1.5 : 1.28) * (window.innerWidth > 1100 ? 1 : 1.12)
    const t = s.target, c = s.cam
    ref.current?.setLookAt(t[0] + (c[0] - t[0]) * k, t[1] + (c[1] - t[1]) * k, t[2] + (c[2] - t[2]) * k, t[0], t[1], t[2], true)
  }, [stage, mode, cstep])
  return <CameraControls ref={ref} makeDefault minDistance={0.35} maxDistance={mode === 'simulate' ? 320 : 70} maxPolarAngle={Math.PI * 0.52} smoothTime={0.6} draggingSmoothTime={0.1} dollyToCursor dollySpeed={0.7} />
}

export function Scene() {
  const s0 = STAGES[0]
  return (
    <Canvas
      shadows
      flat
      dpr={[1, 1.75]}
      camera={{ position: s0.cam, fov: 34, near: 0.02, far: 900 }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      onPointerMissed={(e) => { if (e.type === 'click') store.set({ selected: null, selPin: null }) }}
    >
      <Suspense fallback={null}>
        <Backdrop />
        <CycleClock />
        <ViewShift />
        <ModelDriver />
        <hemisphereLight args={['#cfe6ff', '#0b2244', 0.5]} />
        <KeyLight />
        <directionalLight position={[-12, 8, -10]} intensity={0.9} color="#a9c4e0" />
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={2.2} color="#e6f2ff" position={[0, 12, 2]} rotation-x={Math.PI / 2} scale={[24, 10, 1]} />
          <Lightformer form="rect" intensity={1.4} color="#8cc4ff" position={[-14, 5, 0]} rotation-y={Math.PI / 2} scale={[16, 4, 1]} />
          <Lightformer form="rect" intensity={1.2} color="#ffffff" position={[14, 5, 4]} rotation-y={-Math.PI / 2} scale={[16, 3, 1]} />
          <Lightformer form="ring" intensity={1.2} color="#ffffff" position={[0, 4, 16]} scale={6} />
        </Environment>
        <Unit />
        <Flow />
        <SimRig />
        <Optics />
        <CircuitLayer />
        <Labels />
        <Floor>
        <Grid position={[0, -0.17, 0]} infiniteGrid cellSize={1} sectionSize={5} cellThickness={0.6} sectionThickness={1} cellColor="#2c5f9f" sectionColor="#4d89cf" fadeDistance={70} fadeStrength={2.2} />
        <ContactShadows position={[0, -0.16, 0]} opacity={0.55} scale={44} blur={2.6} far={9} color="#031027" />
        </Floor>
        <Rig />
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <N8AO aoRadius={0.55} intensity={1.4} distanceFalloff={0.6} halfRes />
          <SMAA />
          <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.85} radius={0.6} />
          <ToneMapping mode={ToneMappingMode.AGX} />
          <Vignette offset={0.3} darkness={0.5} />
        </EffectComposer>
      </Suspense>
    </Canvas>
  )
}
