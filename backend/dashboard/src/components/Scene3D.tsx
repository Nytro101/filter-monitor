import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Grid, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";

export type Series3D = { id: string; label: string; points: { x: number; y: number }[]; selected: boolean };
export type MetricCfg = {
  key: string; yLabel: string; yMin: number; yMax: number; yFmt: (v: number) => string;
  threshold?: { y: number; label: string };
  /** maps a 0..1 position on the y scale to "goodness" 0 (bad) .. 1 (good), for coloring */
  good: (t: number) => number;
};

const W = 10, H = 3.2, GAP = 1.15;

function palette(dark: boolean) {
  return dark
    ? { dark: true, good: new THREE.Color("#2dd4bf"), mid: new THREE.Color("#fbbf24"), bad: new THREE.Color("#fb7185"),
        dim: new THREE.Color("#71717a"), cell: "#262626", section: "#3f3f46", text: "#d4d4d8", thr: "#fb7185" }
    : { dark: false, good: new THREE.Color("#0891b2"), mid: new THREE.Color("#d97706"), bad: new THREE.Color("#e11d48"),
        dim: new THREE.Color("#a1a1aa"), cell: "#e5e5e5", section: "#d4d4d4", text: "#3f3f46", thr: "#e11d48" };
}

function colorAt(g: number, p: ReturnType<typeof palette>) {
  const c = new THREE.Color();
  return g > 0.5 ? c.copy(p.mid).lerp(p.good, (g - 0.5) * 2) : c.copy(p.bad).lerp(p.mid, g * 2);
}

function Ribbon({ s, z, xOf, yOf, cfg, p, onSelect, onHover }: {
  s: Series3D; z: number; xOf: (v: number) => number; yOf: (v: number) => number; cfg: MetricCfg;
  p: ReturnType<typeof palette>; onSelect: (id: string) => void;
  onHover: (h: { pos: [number, number, number]; x: number; y: number; label: string } | null) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);

  const { geo, line, lineColors } = useMemo(() => {
    const pts = s.points;
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const lp: [number, number, number][] = [], lc: [number, number, number][] = [];
    pts.forEach((pt, i) => {
      const x = xOf(pt.x), y = Math.max(0.001, yOf(pt.y));
      const g = cfg.good(y / H);
      const top = s.selected ? colorAt(g, p) : p.dim.clone().lerp(colorAt(g, p), 0.45);
      const base = p.dark ? top.clone().multiplyScalar(0.12) : top.clone().lerp(new THREE.Color("#ffffff"), 0.85);
      pos.push(x, 0, z, x, y, z);
      col.push(base.r, base.g, base.b, top.r, top.g, top.b);
      lp.push([x, y, z]); lc.push([top.r, top.g, top.b]);
      if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return { geo: g, line: lp, lineColors: lc };
  }, [s, z, xOf, yOf, cfg, p]);

  // rise-in animation whenever the data or metric changes
  const target = useRef(1);
  const key = `${cfg.key}-${s.points.length}`;
  const lastKey = useRef("");
  useFrame((_, dt) => {
    if (!group.current) return;
    if (lastKey.current !== key) { lastKey.current = key; group.current.scale.y = 0.001; }
    group.current.scale.y = THREE.MathUtils.damp(group.current.scale.y, target.current, 5, dt);
  });

  const last = line[line.length - 1];
  const move = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    let best = s.points[0];
    for (const q of s.points) if (Math.abs(xOf(q.x) - e.point.x) < Math.abs(xOf(best.x) - e.point.x)) best = q;
    onHover({ pos: [xOf(best.x), yOf(best.y), z], x: best.x, y: best.y, label: s.label });
  };

  if (line.length < 2) return null;
  return (
    <group ref={group}>
      <mesh geometry={geo}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); onHover(null); document.body.style.cursor = ""; }}
        onPointerMove={move}
        onClick={(e) => { e.stopPropagation(); onSelect(s.id); }}>
        <meshBasicMaterial vertexColors side={THREE.DoubleSide} transparent toneMapped={false}
          opacity={s.selected ? 0.82 : hover ? 0.5 : 0.22} depthWrite={s.selected} />
      </mesh>
      <Line points={line} vertexColors={lineColors} lineWidth={s.selected ? 3 : 1.2} transparent opacity={s.selected ? 1 : 0.6} />
      {s.selected && last && <Pulse at={last} color={lineColors[lineColors.length - 1]} />}
    </group>
  );
}

function Pulse({ at, color }: { at: [number, number, number]; color: [number, number, number] }) {
  const m = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!m.current) return;
    const t = (clock.elapsedTime % 1.6) / 1.6;
    m.current.scale.setScalar(1 + t * 2.4);
    (m.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - t);
  });
  const c = new THREE.Color(...color);
  return <group position={at}>
    <mesh><sphereGeometry args={[0.07, 24, 24]} /><meshBasicMaterial color={c} /></mesh>
    <mesh ref={m}><sphereGeometry args={[0.07, 24, 24]} /><meshBasicMaterial color={c} transparent /></mesh>
  </group>;
}

// Labels are plain DOM on top of the canvas, moved every frame (drei <Html> breaks on unmount under React 19).
type Anchor = "right" | "below" | "left" | "tip";
type Lbl = { id: string; pos: [number, number, number]; text: string; color?: string; strong?: boolean; anchor: Anchor; hidden?: boolean };
const ANCHOR: Record<Anchor, string> = { right: "translate(-100%,-50%)", below: "translate(-50%,0)", left: "translate(0,-50%)", tip: "translate(-50%,calc(-100% - 12px))" };
type LabelBus = { list: Lbl[]; els: Map<string, HTMLDivElement> };

function Scene({ series, cfg, dark, onSelect, bus, onLabels }: { series: Series3D[]; cfg: MetricCfg; dark: boolean; onSelect: (id: string) => void;
  bus: React.MutableRefObject<LabelBus>; onLabels: (l: Lbl[]) => void }) {
  const p = useMemo(() => palette(dark), [dark]);
  const [hover, setHover] = useState<{ pos: [number, number, number]; x: number; y: number; label: string } | null>(null);
  const maxX = Math.max(1, ...series.flatMap((s) => s.points.map((q) => q.x)));
  const xOf = useMemo(() => (v: number) => -W / 2 + (v / maxX) * W, [maxX]);
  const yOf = useMemo(() => (v: number) => Math.min(H, Math.max(0, ((v - cfg.yMin) / (cfg.yMax - cfg.yMin || 1)) * H)), [cfg]);
  const n = series.length, z0 = -((n - 1) * GAP) / 2;
  const depth = Math.max(1, (n - 1) * GAP) + 1.2;
  // frame the view to the number of cartridges
  const camera = useThree((st) => st.camera);
  const size = useThree((st) => st.size);
  useEffect(() => {
    const dist = 11 + Math.min(n, 8) * 0.75;
    const dir = camera.position.clone().sub(new THREE.Vector3(0, 1.1, 0)).normalize();
    camera.position.copy(dir.multiplyScalar(dist).add(new THREE.Vector3(0, 1.1, 0)));
  }, [n, camera]);

  // every label of the scene, in world coordinates
  const labels = useMemo<Lbl[]>(() => {
    const l: Lbl[] = [];
    [0, 0.25, 0.5, 0.75, 1].forEach((t, i) => {
      l.push({ id: `y${i}`, pos: [-W / 2 - 0.15, t * H, -depth / 2], text: cfg.yFmt(cfg.yMin + t * (cfg.yMax - cfg.yMin)), color: p.text, anchor: "right" });
      l.push({ id: `x${i}`, pos: [-W / 2 + t * W, 0, depth / 2 + 0.1], text: `${Math.round(t * maxX)} L`, color: p.text, anchor: "below" });
    });
    if (cfg.threshold) l.push({ id: "thr", pos: [W / 2 + 0.15, yOf(cfg.threshold.y), -depth / 2], text: cfg.threshold.label, color: p.thr, anchor: "left" });
    series.forEach((s, i) => l.push({ id: `s${s.id}`, pos: [W / 2 + 0.2, 0.05, z0 + i * GAP], text: s.label, color: s.selected ? undefined : p.text, strong: s.selected, anchor: "left" }));
    return l;
  }, [series, cfg, p, maxX, depth, z0, yOf]);
  useEffect(() => { onLabels(labels); }, [labels, onLabels]);
  bus.current.list = hover ? [...labels, { id: "tip", pos: hover.pos, text: "", anchor: "tip" }] : labels;

  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    for (const l of bus.current.list) {
      const el = bus.current.els.get(l.id); if (!el) continue;
      v.set(l.pos[0], l.pos[1], l.pos[2]).project(camera);
      if (v.z > 1) { el.style.opacity = "0"; continue; }
      el.style.opacity = "1";
      el.style.transform = `translate(${(v.x * 0.5 + 0.5) * size.width}px,${(-v.y * 0.5 + 0.5) * size.height}px) ${ANCHOR[l.anchor]}`;
    }
    const tip = bus.current.els.get("tip");
    if (tip) {
      tip.style.display = hover ? "block" : "none";
      if (hover) tip.dataset.text = `${hover.label}|${hover.x.toFixed(0)} L|${cfg.yFmt(hover.y)}`;
    }
  });

  return (
    <>
      <ambientLight intensity={dark ? 0.55 : 0.9} />
      <directionalLight position={[6, 10, 6]} intensity={dark ? 1.2 : 1.4} />
      <directionalLight position={[-8, 4, -6]} intensity={0.4} color={dark ? "#38bdf8" : "#ffffff"} />

      <Grid position={[0, -0.002, 0]} args={[30, 30]} cellSize={0.5} cellThickness={0.6} sectionSize={2.5}
        sectionThickness={1} cellColor={p.cell} sectionColor={p.section} fadeDistance={26} fadeStrength={1.6} infiniteGrid />

      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <Line key={t} points={[[-W / 2, t * H, -depth / 2], [W / 2, t * H, -depth / 2]]} color={p.section} lineWidth={0.6} transparent opacity={0.6} />
      ))}
      <Line points={[[-W / 2, 0, -depth / 2], [-W / 2, H, -depth / 2]]} color={p.section} lineWidth={0.8} />

      <group position={[0, cfg.threshold ? yOf(cfg.threshold.y) : 0, 0]} visible={!!cfg.threshold}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[W, depth]} />
          <meshBasicMaterial color={p.thr} transparent opacity={dark ? 0.07 : 0.06} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <Line points={[[-W / 2, 0, -depth / 2], [W / 2, 0, -depth / 2], [W / 2, 0, depth / 2], [-W / 2, 0, depth / 2], [-W / 2, 0, -depth / 2]]}
          color={p.thr} lineWidth={1} dashed dashSize={0.18} gapSize={0.12} transparent opacity={0.7} />
      </group>

      {series.map((s, i) => (
        <Ribbon key={s.id} s={s} z={z0 + i * GAP} xOf={xOf} yOf={yOf} cfg={cfg} p={p} onSelect={onSelect} onHover={setHover} />
      ))}
    </>
  );
}

export function Chart3D({ series, cfg, dark, onSelect, autoRotate = true }: { series: Series3D[]; cfg: MetricCfg; dark: boolean; onSelect: (id: string) => void; autoRotate?: boolean }) {
  const [interacting, setInteracting] = useState(false);
  const bus = useRef<LabelBus>({ list: [], els: new Map() });
  const [labels, setLabels] = useState<Lbl[]>([]);
  const onLabels = useCallback((l: Lbl[]) => setLabels(l), []);
  const [tip, setTip] = useState<string[] | null>(null);
  // the tooltip's words come from the scene through a data attribute; read them a few times a second
  useEffect(() => {
    const t = setInterval(() => {
      const el = bus.current.els.get("tip");
      const v = el && el.style.display !== "none" ? el.dataset.text?.split("|") ?? null : null;
      setTip((o) => (o?.join() === v?.join() ? o : v));
    }, 120);
    return () => clearInterval(t);
  }, []);
  const lab = "pointer-events-none absolute top-0 left-0 select-none whitespace-nowrap font-mono text-[12px] font-medium will-change-transform";
  return (
    <div className="relative h-full w-full">
      <Canvas dpr={[1, 2]} camera={{ position: [10.5, 6.2, 11.5], fov: 34 }} gl={{ antialias: true, alpha: true }}
        onPointerMissed={() => undefined} style={{ touchAction: "none" }}>
        <Scene series={series} cfg={cfg} dark={dark} onSelect={onSelect} bus={bus} onLabels={onLabels} />
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} enablePan={false}
          minDistance={7} maxDistance={22} minPolarAngle={0.25} maxPolarAngle={Math.PI / 2.08}
          target={[0, 1.1, 0]} autoRotate={autoRotate && !interacting} autoRotateSpeed={0.35}
          onStart={() => setInteracting(true)} />
      </Canvas>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((l) => (
          <div key={l.id} ref={(el) => { if (el) bus.current.els.set(l.id, el); else bus.current.els.delete(l.id); }}
            className={lab + (l.strong ? " font-semibold text-foreground" : "")} style={{ color: l.color, opacity: 0 }}>{l.text}</div>
        ))}
        <div ref={(el) => { if (el) bus.current.els.set("tip", el); else bus.current.els.delete("tip"); }}
          className="pointer-events-none absolute top-0 left-0 rounded-md border bg-popover px-2.5 py-1.5 text-[13px] whitespace-nowrap shadow-lg" style={{ display: "none" }}>
          <div className="text-muted-foreground">{tip?.[0]} · <span className="num">{tip?.[1]}</span></div>
          <div className="num font-semibold text-foreground">{tip?.[2]}</div>
        </div>
      </div>
    </div>
  );
}
