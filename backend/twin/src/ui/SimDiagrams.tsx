import { AnimatePresence, motion } from 'motion/react'
import { Workflow, X } from 'lucide-react'
import { SIM, SPEEDS, pct, STRAY, pingP, useSim, type Cycle } from '../sim/sim'
import { RATED_L } from '../sim/core'
import { anim, store, useStore } from '../store'
import { useTick } from './Schematic'

const C = { before: '#d9953a', after: '#4cc2a8', alert: '#e5583f', kaolin: '#c9925a', mint: '#a7c97c', violet: '#c9d2db', line: '#3a4a5a', ink: '#eef1f3', muted: '#9fadba', uv: '#a090ee' }

/* ======================= replace-call race ======================= */

/** assumption for the calendar rule: 2 months of faucet use at 5 L per day */
export const TIMER_L = 300

function median(a: number[]) { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }

/** liters at which each rule first says "replace" (null if it has not yet) */
export function raceCalls(H: Cycle[]) {
  const out = { timer: null as number | null, rated: null as number | null, pressure: null as number | null, fm1: null as number | null, truth: null as number | null }
  if (!H.length) return out
  const q0 = H.slice(0, 3).reduce((s, c) => s + c.a.flow, 0) / Math.min(3, H.length)
  const dp0 = H.slice(0, 3).reduce((s, c) => s + (c.a.p1 - c.a.p2), 0) / Math.min(3, H.length)
  for (let i = 0; i < H.length; i++) {
    const c = H[i], L = c.a.liters
    if (out.timer == null && L >= TIMER_L) out.timer = L
    if (out.rated == null && L >= RATED_L) out.rated = L
    if (out.pressure == null && i >= 2 && (c.a.p1 - c.a.p2 >= 2 * dp0 || c.a.flow < 0.5 * q0)) out.pressure = L
    if (out.fm1 == null && i >= 2) {
      const w = H.slice(Math.max(0, i - 4), i + 1)
      const rem = median(w.map((x) => pct(x.a.ir_scatter, x.b.ir_scatter, STRAY)))
      const q = w.reduce((s, x) => s + x.a.flow, 0) / w.length
      if (rem < 85 || q < 0.5 * q0) out.fm1 = L
    }
    if (out.truth == null && c.ta.state !== 'healthy') out.truth = L
  }
  return out
}

export function ReplaceRace() {
  useSim(() => SIM.hist.length + (SIM.truth ? 1e6 : 0))
  const H = SIM.hist
  const now = SIM.sim?.Vm ?? 0
  const r = raceCalls(H)
  const truth = SIM.truth
  const xMax = Math.max(RATED_L * 1.25, now * 1.05)
  const W = 360, L0 = 98, R = 8, X = (l: number) => L0 + (l / xMax) * (W - L0 - R)
  const lanes: { k: keyof typeof r; t: string; sub: string; c: string }[] = [
    { k: 'timer', t: 'Calendar', sub: `2 months ≈ ${TIMER_L} L*`, c: C.muted },
    { k: 'rated', t: 'Gallon count', sub: `rated ${RATED_L} L`, c: C.muted },
    { k: 'pressure', t: 'Pressure only', sub: 'ΔP ×2 or flow ½', c: C.mint },
    { k: 'fm1', t: 'FM-1', sub: 'removal + flow', c: C.after },
  ]
  if (truth) lanes.push({ k: 'truth', t: 'Truth', sub: 'simulator only', c: C.violet })
  const rowH = 34, top = 8, H2 = top + lanes.length * rowH + 18
  const fail = r.truth
  const verdict = (v: number | null) => {
    if (!truth || fail == null) return null
    if (v == null) return now > fail ? { t: `missed, ${Math.round(now - fail)} L past`, bad: true } : null
    const d = Math.round(v - fail)
    return d > 15 ? { t: `${d} L late`, bad: true } : d < -15 ? { t: `${-d} L early`, bad: false, early: true } : { t: 'on time', bad: false }
  }
  return (
    <div className="screen p-2.5">
      <div className="mb-1 flex items-center justify-between text-[13px]"><span className="font-semibold text-ink/90">When does each method say "replace"?</span><span className="text-muted">liters</span></div>
      <svg viewBox={`0 0 ${W} ${H2}`} className="w-full" role="img" aria-label="Replace-call comparison">
        {[0, 100, 200, 300, 400].filter((x) => x <= xMax).map((x) => (
          <g key={x}><line x1={X(x)} x2={X(x)} y1={top - 4} y2={H2 - 14} stroke="rgba(170,205,255,.12)" /><text x={X(x)} y={H2 - 3} fill={C.muted} fontSize={9} textAnchor="middle" fontFamily="ui-monospace,monospace">{x}</text></g>
        ))}
        {/* water already through */}
        <rect x={L0} y={top - 4} width={Math.max(0, X(now) - L0)} height={H2 - 14 - top + 4} fill="rgba(95,212,255,.06)" />
        <line x1={X(now)} x2={X(now)} y1={top - 4} y2={H2 - 14} stroke={C.after} strokeWidth={1} strokeDasharray="2 2" />
        {truth && fail != null && <rect x={X(fail)} y={top - 4} width={Math.max(0, X(Math.max(now, fail)) - X(fail))} height={H2 - 14 - top + 4} fill="rgba(255,122,99,.10)" />}
        {lanes.map((ln, i) => {
          const y = top + i * rowH + rowH / 2
          const v = r[ln.k]
          const vd = ln.k !== 'truth' ? verdict(v) : null
          return (
            <g key={ln.k}>
              <text x={0} y={y - 1} fill={ln.k === 'fm1' ? C.after : C.ink} fontSize={12} fontWeight={600}>{ln.t}</text>
              <text x={0} y={y + 11} fill={C.muted} fontSize={10}>{ln.sub}</text>
              <line x1={L0} x2={W - R} y1={y} y2={y} stroke="rgba(170,205,255,.18)" />
              {v != null ? (
                <g>
                  <line x1={L0} x2={X(v)} y1={y} y2={y} stroke={ln.c} strokeWidth={2} opacity={0.5} />
                  <path d={`M${X(v)},${y - 6} L${X(v) + 5},${y} L${X(v)},${y + 6} L${X(v) - 5},${y} Z`} fill={ln.c} />
                  {vd && <text x={X(v) + (X(v) > W - 90 ? -8 : 8)} y={y + 3.5} textAnchor={X(v) > W - 90 ? 'end' : 'start'} fill={vd.bad ? C.alert : C.mint} fontSize={9.5} fontWeight={600}>{vd.t}</text>}
                </g>
              ) : (
                <g>
                  <line x1={L0} x2={X(now)} y1={y} y2={y} stroke={ln.c} strokeWidth={2} opacity={0.25} strokeDasharray="3 3" />
                  <text x={X(now) + 6} y={y + 3.5} fill={vd?.bad ? C.alert : C.muted} fontSize={9.5}>{vd?.t ?? 'not yet'}</text>
                </g>
              )}
            </g>
          )
        })}
      </svg>
      <p className="mt-1 text-[11px] leading-snug text-muted">
        {truth
          ? fail == null ? 'The filter has not failed yet. Keep running, or break something.' : `The filter really failed at ${Math.round(fail)} L (red zone). Late means people drank unfiltered water. Early means a good filter was thrown away.`
          : 'Turn on "Show the truth" to see when the filter really failed and who called it best.'}
        {' '}*Calendar assumes 5 L a day; it is a stand-in, since the sim has no real calendar.
      </p>
    </div>
  )
}

/* ======================= live flow diagram (P&ID style) ======================= */

function Pipe({ d, c, on, speed = 1, w = 3, dashed = false }: { d: string; c: string; on: boolean; speed?: number; w?: number; dashed?: boolean }) {
  return (
    <g>
      <path d={d} fill="none" stroke={on ? c : C.line} strokeOpacity={on ? 0.35 : 0.9} strokeWidth={w + 2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dashed ? '4 4' : undefined} />
      {on && <path d={d} fill="none" stroke={c} strokeWidth={w - 1} strokeLinecap="round" strokeLinejoin="round" className="sch-flow" style={{ animationDuration: `${0.9 / Math.max(0.2, speed)}s` }} />}
    </g>
  )
}
/** ISA style valve: bowtie, filled when open */
function Valve({ x, y, open, label, vertical = false, c = C.after }: { x: number; y: number; open: boolean; label: string; vertical?: boolean; c?: string }) {
  const s = 7
  const d = vertical ? `M${x - s},${y - s} L${x + s},${y - s} L${x - s},${y + s} L${x + s},${y + s} Z` : `M${x - s},${y - s} L${x + s},${y + s} L${x + s},${y - s} L${x - s},${y + s} Z`
  return (
    <g>
      <path d={d} fill={open ? c : '#0f1d2b'} stroke={open ? c : C.muted} strokeWidth={1.3} strokeLinejoin="round" />
      <line x1={x} x2={x} y1={y} y2={y - 12} stroke={C.muted} strokeWidth={1} /><rect x={x - 5} y={y - 17} width={10} height={5} rx={1} fill="#0f1d2b" stroke={C.muted} strokeWidth={1} />
      <text x={x} y={y + (vertical ? 0 : 19)} dx={vertical ? 12 : 0} textAnchor={vertical ? 'start' : 'middle'} fill={open ? C.ink : C.muted} fontSize={9}>{label}{open ? ' open' : ''}</text>
    </g>
  )
}
function Sensor({ x, y, tag, val, hot = false }: { x: number; y: number; tag: string; val: string; hot?: boolean }) {
  return (
    <g>
      <circle cx={x} cy={y} r={11} fill="#0f1d2b" stroke={hot ? C.alert : C.after} strokeWidth={1.4} />
      <text x={x} y={y + 3.2} textAnchor="middle" fill={C.ink} fontSize={8.5} fontWeight={700}>{tag}</text>
      <text x={x} y={y - 15} textAnchor="middle" fill={hot ? C.alert : C.after} fontSize={9} fontFamily="ui-monospace,monospace">{val}</text>
    </g>
  )
}

function FlowDiagram() {
  useTick(100)
  useSim(() => SIM.hist.length)
  const v = SIM.vis
  const L = SIM.hist[SIM.hist.length - 1]
  const running = SPEEDS[SIM.speed].v !== 0
  const main = running && !v.outClosed
  const sp = v.flow / 1.9
  const pulse = v.pulseUntil > SIM.clock
  const inC = pulse ? C.kaolin : C.before
  const leak = v.leakKind
  const outC = leak ? '#9fd3c4' : C.after
  let p1 = L ? L.a.p1 : 0, p2 = L ? L.a.p2 : 0
  if (v.ping && SIM.clock - v.ping.t0 < 6) [p1, p2] = pingP(SIM.clock - v.ping.t0)
  const vb = anim.vb > 0.5, va = anim.va > 0.5, reading = anim.beam > 0.5
  const y = 62
  return (
    <svg viewBox="0 0 620 168" className="w-full" role="img" aria-label="Live process diagram">
      {/* main line */}
      <Pipe d={`M28,${y} H132`} c={inC} on={main} speed={sp} />
      <Pipe d={`M132,${y} H214`} c={inC} on={main} speed={sp} />
      <Pipe d={`M346,${y} H520`} c={outC} on={main} speed={sp} />
      <Pipe d={`M520,${y} H566 V${y + 42}`} c={outC} on={main} speed={sp} />
      {/* bypass loop and valve */}
      <Pipe d={`M190,${y} V22 H370 V${y}`} c={C.before} on={main && leak === 'bypass'} speed={sp} w={2.5} />
      <Valve x={280} y={22} open={leak === 'bypass'} label="Bypass" c={C.alert} />
      {/* filter */}
      <rect x={214} y={y - 17} width={132} height={34} rx={4} fill="#1b1714" stroke={C.muted} strokeWidth={1.2} />
      <rect x={218} y={y - 13} width={124} height={26} rx={3} fill={C.kaolin} opacity={0.15 + 0.7 * v.cake} />
      <text x={280} y={y + 3.5} textAnchor="middle" fill={C.ink} fontSize={10} fontWeight={600}>Carbon block</text>
      <text x={280} y={y + 30} textAnchor="middle" fill={C.muted} fontSize={8.5}>cake {Math.round(v.cake * 100)}% · block removes {Math.round(v.eta * 100)}% (model)</text>
      {leak === 'oring' && <g><path d={`M222,${y - 17} q4,6 0,12 q-4,6 0,12`} fill="none" stroke={C.alert} strokeWidth={2} /><text x={222} y={y - 22} fill={C.alert} fontSize={9} fontWeight={700}>O-ring cut</text></g>}
      {/* sensors and tees */}
      <circle cx={132} cy={y} r={3.5} fill={C.ink} />
      <circle cx={392} cy={y} r={3.5} fill={C.ink} />
      <line x1={92} x2={92} y1={y} y2={y - 14} stroke={C.muted} />
      <Sensor x={92} y={y - 25} tag="P1" val={`${p1.toFixed(1)} psi`} hot={!!v.ping && v.outClosed} />
      <line x1={420} x2={420} y1={y} y2={y - 14} stroke={C.muted} />
      <Sensor x={420} y={y - 25} tag="P2" val={`${p2.toFixed(1)} psi`} hot={!!v.ping && v.outClosed} />
      {/* flow meter and ping / outlet valve */}
      <circle cx={462} cy={y} r={10} fill="#0f1d2b" stroke={C.after} strokeWidth={1.4} />
      <path d={`M${462 - 6},${y} L${462 + 6},${y} M${462 + 2},${y - 4} L${462 + 6},${y} L${462 + 2},${y + 4}`} stroke={C.ink} strokeWidth={1.2} fill="none" />
      <text x={462} y={y - 15} textAnchor="middle" fill={C.after} fontSize={9} fontFamily="ui-monospace,monospace">{L ? `${L.a.flow.toFixed(2)} L/min` : '--'}</text>
      <Valve x={505} y={y} open={!v.outClosed} label="Ping" />
      {/* sample branches to the shared IR cell, then drain */}
      <Pipe d={`M132,${y} V136 H246`} c={inC} on={vb} w={2.2} />
      <Pipe d={`M392,${y} V136 H314`} c={C.after} on={va} w={2.2} />
      <Valve x={132} y={100} open={vb} label="V before" vertical c={C.before} />
      <Valve x={392} y={100} open={va} label="V after" vertical />
      <rect x={246} y={122} width={68} height={28} rx={3} fill="#0f1d2b" stroke={reading ? '#ff6b6b' : C.muted} strokeWidth={1.4} />
      <text x={280} y={134} textAnchor="middle" fill={C.ink} fontSize={9.5} fontWeight={600}>IR cell</text>
      <text x={280} y={145} textAnchor="middle" fill={reading ? '#ff9a9a' : C.muted} fontSize={8.5} fontFamily="ui-monospace,monospace">{reading ? `reading ${anim.side ? 'after' : 'before'}` : L ? `${L.b.ir_scatter}→${L.a.ir_scatter}` : 'idle'}</text>
      <Pipe d={`M280,150 V160 H566 V128`} c="#8a99a8" on={vb || va} w={2} dashed />
      {/* ends */}
      <rect x={6} y={y - 11} width={22} height={22} rx={3} fill="#0f1d2b" stroke={C.muted} />
      <text x={17} y={y + 3} textAnchor="middle" fill={C.ink} fontSize={8.5} fontWeight={700}>Tap</text>
      <text x={17} y={y + 22} textAnchor="middle" fill={pulse ? C.kaolin : C.muted} fontSize={8.5}>{pulse ? 'kaolin!' : '55 psi'}</text>
      <path d={`M552,104 H580 L577,130 H555 Z`} fill="#0f1d2b" stroke={C.muted} />
      <text x={566} y={120} textAnchor="middle" fill={C.ink} fontSize={8.5} fontWeight={700}>Out</text>
      <text x={590} y={y + 3} fill={C.muted} fontSize={8.5}>{(SIM.sim?.Vm ?? 0).toFixed(0)} L</text>
      {v.outClosed && <text x={505} y={y - 18} textAnchor="middle" fill={C.alert} fontSize={9} fontWeight={700}>closed 1.5 s</text>}
    </svg>
  )
}

/* ======================= one measurement cycle ======================= */

const ROWS = [
  { t: 'V before', c: C.before, w: [[0.4, 4.2]] },
  { t: 'V after', c: C.after, w: [[5.2, 9.0]] },
  { t: 'IR LED + read', c: '#ff6b6b', w: [[2.2, 3.8], [7.0, 8.6]] },
  { t: 'UV 365 nm', c: C.uv, w: [[4.0, 4.4], [8.8, 9.2]], isef: true },
  { t: 'Log + upload', c: C.mint, w: [[9.3, 9.9]] },
]
function CycleTimeline() {
  useTick(60)
  const isef = useStore((s) => s.isef)
  const rows = ROWS.filter((r) => !r.isef || isef)
  const W = 620, L0 = 92, R = 8, X = (t: number) => L0 + (t / 10) * (W - L0 - R), rh = 15, top = 4
  const H = top + rows.length * rh + 16
  const t = anim.cycle
  const phase = t < 0.4 ? 'flushing line' : t < 2.2 ? 'before water fills the cell' : t < 3.8 ? 'reading BEFORE water' : t < 5.2 ? 'switching sides' : t < 7.0 ? 'after water fills the cell' : t < 8.6 ? 'reading AFTER water' : t < 9.3 ? 'cell drains' : 'saving the pair and uploading'
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px]"><span className="font-semibold text-ink">One measurement cycle</span><span className="text-muted">now: <span className="text-accent">{phase}</span> · concept timing</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Cycle timeline">
        {rows.map((r, i) => {
          const y = top + i * rh
          return (
            <g key={r.t}>
              <text x={0} y={y + 10} fill={C.muted} fontSize={9.5}>{r.t}</text>
              <rect x={L0} y={y + 2} width={W - L0 - R} height={rh - 5} rx={2} fill="rgba(170,205,255,.06)" />
              {r.w.map(([a, b]) => { const on = t >= a && t <= b; return <rect key={a} x={X(a)} y={y + 2} width={X(b) - X(a)} height={rh - 5} rx={2} fill={r.c} opacity={on ? 1 : 0.4} /> })}
            </g>
          )
        })}
        {[0, 2, 4, 6, 8, 10].map((s) => <text key={s} x={X(s)} y={H - 2} fill={C.muted} fontSize={8.5} textAnchor="middle" fontFamily="ui-monospace,monospace">{s}s</text>)}
        <line x1={X(t)} x2={X(t)} y1={0} y2={H - 12} stroke="#f0c03a" strokeWidth={2.5} />
        <circle cx={X(t)} cy={3} r={3.5} fill="#f0c03a" />
      </svg>
    </div>
  )
}

/** dock under the 3D view with the live diagram and the cycle strip (toggled from the transport bar) */
export function SimDock() {
  const open = useStore((s) => s.diagram)
  return (
    <AnimatePresence>
      {open && (
        <motion.div key="dock" initial={{ y: 24, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 16, opacity: 0, scale: 0.98 }} transition={{ type: 'spring', stiffness: 360, damping: 34 }} className="pointer-events-auto panel w-full max-w-[660px] px-3.5 pb-2.5 pt-2">
          <div className="flex items-center gap-2">
            <Workflow size={14} className="text-accent" />
            <span className="h-sec flex-1">Live process diagram</span>
            <button onClick={() => store.set({ diagram: false })} aria-label="Hide process diagram" className="key h-7 w-7 !rounded-[8px]"><X size={14} /></button>
          </div>
          <div className="screen mt-1.5 px-2 pb-2 pt-1"><FlowDiagram /><div className="mt-1 border-t border-line pt-1.5"><CycleTimeline /></div></div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
