import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Droplets, FlaskConical, Gauge, Play, Pause, Radio, RotateCcw, Siren, Waves, Zap, Cpu } from 'lucide-react'
import { LIVE, goLive, leaveLive, chooseHousehold, chooseCartridge } from '../sim/live'
import { SIM, SPEEDS, MODES, newRun, inject, repair, pulseActive, saltPulse, pingTest, pingP, pct, STRAY, useSim, notify, type Cycle } from '../sim/sim'
import { RATED_L } from '../sim/core'
import { Button } from '../components/ui/button'
import { Switch, Tip } from '../components/ui/misc'
import { useTick } from './Schematic'
import { cn } from '../lib/cn'
import { ReplaceRace } from './SimDiagrams'

const ease = [0.22, 1, 0.36, 1] as const
const C = { before: '#d9953a', after: '#4cc2a8', alert: '#e5583f', mint: '#e7ebe3', violet: '#c9d2db', grid: 'rgba(255,255,255,.10)', text: '#9fadba' }

/* ---------------- the device's own call, from measured data only ---------------- */
const FLUOR_BG = 20
const fluor = (r: Cycle['a']) => { try { return JSON.parse(r.extra).fluor_365 ?? null } catch { return null } }
export function deviceCall(hist: Cycle[]) {
  if (hist.length < 3) return { t: 'Learning the clean baseline', tone: 'default' as const, why: 'Needs a few cycles before it can judge.' }
  const last = hist.slice(-5)
  const rem = last.map((c) => pct(c.a.ir_scatter, c.b.ir_scatter, STRAY)).sort((a, b) => a - b)[Math.floor(last.length / 2)]
  const q0 = hist.slice(0, 3).reduce((s, c) => s + c.a.flow, 0) / 3
  const q = last.reduce((s, c) => s + c.a.flow, 0) / last.length
  if (q < 0.5 * q0) return { t: 'Replace: clogged', tone: 'coral' as const, why: `Flow is ${Math.round((100 * q) / q0)}% of where it started.` }
  if (rem < 85) return { t: 'Replace: particles getting through', tone: 'coral' as const, why: `Median removal over the last 5 cycles is ${rem.toFixed(0)}%, under the 85% line.` }
  if (rem < 92) return { t: 'Watch: removal slipping', tone: 'amber' as const, why: `Median removal ${rem.toFixed(0)}%.` }
  return { t: 'Filter OK', tone: 'sefh' as const, why: `Median removal ${rem.toFixed(0)}%, flow ${Math.round((100 * q) / q0)}% of start.` }
}

/* ---------------- tiny canvas chart ---------------- */
type Series = { c: string; pts: [number, number][]; line?: boolean; dash?: boolean }
function Chart({ title, series, log = false, yMin, yMax, legend, h = 108 }: { title: string; series: Series[]; log?: boolean; yMin?: number; yMax?: number; legend: [string, string][]; h?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    const W = cv.clientWidth, H = h
    cv.width = W * dpr; cv.height = H * dpr
    const g = cv.getContext('2d')!
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, H)
    const L = 34, R = 6, T = 6, B = 16
    const all = series.flatMap((s) => s.pts)
    const xMax = Math.max(RATED_L * 1.25, ...all.map((p) => p[0]), 10)
    const f = (y: number) => (log ? Math.log10(Math.max(y, 1)) : y)
    let lo = yMin ?? Math.min(...all.map((p) => f(p[1])), 0), hi = yMax ?? Math.max(...all.map((p) => f(p[1])), 1)
    if (log) { lo = yMin ?? Math.floor(lo); hi = Math.max(lo + 1, Math.ceil(hi)) }
    if (!isFinite(lo) || !isFinite(hi) || hi <= lo) { lo = 0; hi = 1 }
    const X = (x: number) => L + (x / xMax) * (W - L - R)
    const Y = (y: number) => T + (1 - (f(y) - lo) / (hi - lo)) * (H - T - B)
    g.font = '500 10.5px "Instrument Sans Variable", system-ui'; g.fillStyle = C.text; g.strokeStyle = C.grid; g.lineWidth = 1
    const ticks = log ? Array.from({ length: hi - lo + 1 }, (_, i) => 10 ** (lo + i)) : [0, 0.5, 1].map((k) => lo + k * (hi - lo))
    for (const t of ticks) { const y = Y(t); g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke(); g.fillText(t >= 1000 ? `${t / 1000}k` : t.toFixed(t < 10 && !log ? 1 : 0), 2, y + 3) }
    for (let x = 0; x <= xMax; x += 100) g.fillText(String(x), X(x) - 6, H - 3)
    g.setLineDash([3, 3]); g.strokeStyle = 'rgba(234,243,255,.45)'; g.beginPath(); g.moveTo(X(RATED_L), T); g.lineTo(X(RATED_L), H - B); g.stroke(); g.setLineDash([])
    for (const e of SIM.events) if (e.bad) { g.strokeStyle = 'rgba(255,122,99,.6)'; g.beginPath(); g.moveTo(X(e.L), T); g.lineTo(X(e.L), H - B); g.stroke() }
    for (const s of series) {
      g.strokeStyle = s.c; g.fillStyle = s.c
      if (s.line) {
        g.lineWidth = 1.6; g.setLineDash(s.dash ? [4, 3] : []); g.beginPath()
        s.pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))))
        g.stroke(); g.setLineDash([])
      } else for (const p of s.pts) g.fillRect(X(p[0]) - 1, Y(p[1]) - 1, 2.2, 2.2)
    }
  })
  return (
    <div className="screen p-2.5">
      <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
        <span className="font-semibold text-ink/90">{title}</span>
        <span className="flex gap-2 text-muted">{legend.map(([c, t]) => <span key={t} className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full" style={{ background: (C as any)[c] ?? c }} />{t}</span>)}</span>
      </div>
      <canvas ref={ref} style={{ width: '100%', height: h }} />
    </div>
  )
}

/* ---------------- left rail: scenario, failures, tests, log ---------------- */
function Act({ on, I, t, tip, tone, busy }: { on: () => void; I: any; t: string; tip: string; tone?: string; busy: boolean }) {
  return <Tip text={tip}><Button size="sm" disabled={busy} onClick={on} className={cn('h-9 !justify-start', tone)}><I size={15} /> {t}</Button></Tip>
}
/** one failure you can switch on and off; shows its current state */
function FaultRow({ I, name, ok, bad, active, disabled, why, onBreak, onFix, tone = 'coral' }: { I: any; name: string; ok: string; bad: string; active: boolean; disabled: boolean; why: string; onBreak: () => void; onFix: () => void; tone?: 'coral' | 'amber' }) {
  const t = tone === 'coral' ? { ic: 'bg-coral/15 text-coral', txt: 'text-coral' } : { ic: 'bg-amber/15 text-amber', txt: 'text-amber' }
  return (
    <Tip text={why}>
      <motion.button layout disabled={disabled} onClick={active ? onFix : onBreak} aria-pressed={false} aria-label={`${active ? 'Fix' : 'Break'}: ${name}`}
        className={cn('key !justify-start w-full !gap-2.5 !rounded-[10px] px-2 py-2 text-left', active && (tone === 'coral' ? 'key-danger' : 'key-warn'))}>
        <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-[8px]', active ? t.ic : 'bg-ink/[0.07] text-ink/80')}><I size={16} /></span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-[13px] font-medium">{name}</span>
          <span className={cn('block text-[11px]', active ? t.txt : 'text-muted')}>{active ? bad : ok}</span>
        </span>
        <span className={cn('key h-7 shrink-0 !rounded-[8px] px-2.5 text-[13px] font-semibold', active && 'key-on')}>{active ? 'Fix' : 'Break'}</span>
      </motion.button>
    </Tip>
  )
}

/* ---------------- data source: simulator or live API ---------------- */
function SourceSwitch() {
  useSim(() => (LIVE.on ? 1 : 0) + LIVE.status.length * 10)
  const opts = [{ k: 'sim', t: 'Simulator', I: Cpu }, { k: 'live', t: 'Live data', I: Radio }] as const
  const cur = LIVE.on ? 'live' : 'sim'
  return (
    <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-white/[.06] p-1 ring-1 ring-line" role="tablist" aria-label="Data source">
      {opts.map((o) => (
        <button key={o.k} role="tab" aria-selected={cur === o.k} onClick={() => (o.k === 'live' ? goLive() : leaveLive())}
          className={cn('relative flex h-8 items-center justify-center gap-1.5 rounded-[7px] text-[13px] font-medium cursor-pointer transition-colors', cur === o.k ? 'text-white' : 'text-ink/70 hover:text-ink')}>
          {cur === o.k && <motion.span layoutId="srcpill" className="key-on absolute inset-0 rounded-[7px] border" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          <o.I size={14} className="relative" /><span className="relative">{o.t}</span>
        </button>
      ))}
    </div>
  )
}

function LiveRail() {
  useSim(() => LIVE.status.length + LIVE.carts.length * 100 + (LIVE.updated?.getTime() ?? 0) + SIM.hist.length * 7)
  useTick(1000)
  const dot = LIVE.status === 'live' ? '#4cc2a8' : LIVE.status === 'error' ? '#e5583f' : '#9fadba'
  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2">
        <div className="h-sec">Household</div>
        <select value={LIVE.hid ?? ''} onChange={(e) => chooseHousehold(e.target.value)} className="key h-9 w-full !justify-start px-2.5 text-[13px] [&>option]:bg-white" aria-label="Household">
          {LIVE.households.map((h) => <option key={h.id} value={h.id}>{h.name}{h.is_demo ? ' (demo)' : ''}</option>)}
        </select>
        <div className="h-sec mt-1">Cartridge</div>
        <select value={LIVE.cid ?? ''} onChange={(e) => chooseCartridge(e.target.value)} className="key h-9 w-full !justify-start px-2.5 text-[13px] [&>option]:bg-white" aria-label="Cartridge">
          {LIVE.carts.map((c, i) => <option key={c.id} value={c.id}>Cartridge {i + 1} · {c.status}</option>)}
        </select>
      </section>
      <div className="flex items-center gap-2 text-[13px]">
        <span className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full opacity-60" style={{ background: dot }} /><span className="relative size-2 rounded-full" style={{ background: dot }} /></span>
        <span>{LIVE.status === 'live' ? `Live · ${SIM.hist.length} cycles · checked ${LIVE.updated ? Math.round((Date.now() - LIVE.updated.getTime()) / 1000) : 0} s ago`
          : LIVE.status === 'loading' ? 'Loading readings…' : `Cannot reach the API${LIVE.error ? ` (${LIVE.error})` : ''}`}</span>
      </div>
      {LIVE.simulatedData && <div className="rounded-[10px] bg-[#d9953a]/15 px-3 py-2 text-[12.5px] leading-snug font-medium text-[#7a4a0c] ring-1 ring-[#d9953a]/40">This cartridge's data in the database came from the v0 simulator. It is not a real filter.</div>}
      <div className="text-[12px] leading-relaxed text-muted">
        The rig now follows the database. Flow, removal and the IR glow come straight from the readings.
        Cake size is estimated from the rise in pressure drop. Leaks and kaolin only show when they were logged as caused failures.
        Breaking things and the truth view are simulator-only.
      </div>
    </div>
  )
}

export function SimRail() {
  useSim(() => (LIVE.on ? 1 : 0))
  return (
    <div className="flex flex-col gap-4">
      <SourceSwitch />
      {LIVE.on ? <LiveRail /> : <SimRailInner />}
    </div>
  )
}

function SimRailInner() {
  useSim(() => SIM.events.length + SIM.hist.length)
  useTick(500)
  const busy = !SIM.sim || SIM.done
  const noSim = !SIM.sim
  const leak = SIM.vis.leakKind
  const kaolin = pulseActive()
  return (
    <nav className="flex flex-col gap-5 pt-1" aria-label="Simulation controls">
      <section className="flex flex-col gap-2">
        <div className="h-sec">Cartridge</div>
        <div className="flex gap-1.5">
          <select value={SIM.mode} onChange={(e) => newRun(SIM.seed + 1, e.target.value)} className="key h-9 min-w-0 flex-1 !justify-start px-2.5 text-[13px] [&>option]:bg-white" aria-label="Scenario">
            {MODES.map((m) => <option key={m.v} value={m.v}>{m.t}</option>)}
          </select>
          <Tip text="Swap in a fresh cartridge with the same scenario"><Button size="icon" onClick={() => newRun()} aria-label="New cartridge"><RotateCcw size={15} /></Button></Tip>
        </div>
        <div className="text-[11px] text-muted">Seed {SIM.seed}. Same seed, same water every time.</div>
      </section>
      <section className="flex flex-col gap-1.5">
        <div className="h-sec">Break it, then fix it</div>
        <FaultRow I={Siren} name="Bypass valve" ok="Closed, all water through the block" bad="Open, water skips the block" active={leak === 'bypass'} disabled={busy || leak === 'oring'}
          why={leak === 'oring' ? 'Fix the O-ring first: the model runs one leak path at a time.' : leak === 'bypass' ? 'Turn the lever back.' : 'Opens the loop around the cartridge. 30 to 50% of the water skips the block.'} onBreak={() => inject('bypass')} onFix={() => repair('leak')} />
        <FaultRow I={Zap} name="Inlet O-ring" ok="Sealed" bad="Cut, water slips around" active={leak === 'oring'} disabled={busy || leak === 'bypass'}
          why={leak === 'bypass' ? 'Close the bypass first: the model runs one leak path at a time.' : leak === 'oring' ? 'Fit a new seal.' : 'A nick in the inlet seal. 5 to 15% of the water slips around the block.'} onBreak={() => inject('oring')} onFix={() => repair('leak')} />
        <FaultRow I={FlaskConical} name="Kaolin at the tap" ok="Normal tap water" bad="Clay dose running, about 15 L" active={kaolin} disabled={busy} tone="amber"
          why={kaolin ? 'Stop the dose. Clay already caught stays in the cake.' : 'A dose of kaolin clay: inlet turbidity jumps to 15 to 25 NTU.'} onBreak={() => inject('pulse')} onFix={() => repair('pulse')} />
      </section>
      <section className="flex flex-col gap-1.5">
        <div className="h-sec">Active tests, planned for ISEF</div>
        <div className="grid grid-cols-2 gap-1.5">
          <Act busy={noSim} on={saltPulse} I={Droplets} t="Salt pulse" tip="A small salt slug at the inlet. Conductivity after the filter shows how long water takes through it. A leak arrives early." />
          <Act busy={noSim} on={pingTest} I={Gauge} t="Ping test" tip="Snap the outlet valve shut for 1.5 s. The pressure ring-down changes as cake builds or a leak opens." />
        </div>
      </section>
      <label className="key !justify-between w-full !rounded-[10px] gap-3 px-2.5 py-2">
        <span className="leading-tight"><span className="block text-[13px] font-medium">Show the truth</span><span className="block text-[11px] text-muted">What the sensors cannot see</span></span>
        <Switch checked={SIM.truth} onCheckedChange={(v) => { SIM.truth = v; notify() }} aria-label="Show truth" />
      </label>
      <section className="flex flex-col gap-1.5">
        <div className="h-sec">Colors in the water</div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[13px] text-ink/80">
          {[['#d9953a', 'Unfiltered'], ['#4cc2a8', 'Filtered'], ['#b07a45', 'Kaolin clay'], ['#ffffff', 'Salt tracer'], ['#1a1a1a', 'Carbon fines']].map(([c, t]) => (
            <span key={t} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full ring-1 ring-ink/25" style={{ background: c }} />{t}</span>
          ))}
        </div>
      </section>
      <section className="flex min-h-0 flex-col gap-1.5">
        <div className="h-sec">What happened</div>
        <ol className="relative flex flex-col gap-2 border-l border-line pl-3">
          {SIM.events.slice(0, 10).map((e, i) => (
            <motion.li key={SIM.events.length - i} layout initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="relative text-[13px] leading-snug">
              <span className={cn('absolute -left-[16.5px] top-[5px] h-2 w-2 rounded-full ring-2 ring-[#0b2447]', e.bad ? 'bg-coral' : 'bg-muted/60')} />
              <span className={e.bad ? 'text-coral' : 'text-ink/80'}>{e.text}</span>{!/\d L\b/.test(e.text) && <span className="num text-muted"> {e.L} L</span>}
            </motion.li>
          ))}
        </ol>
      </section>
    </nav>
  )
}

/* ---------------- right panel: figures and graphs ---------------- */
function Fig({ k, v, sub, tone }: { k: string; v: string; sub?: string; tone?: string }) {
  return (
    <div className="bg-[#eef1ea] px-2.5 py-2">
      <div className="text-[11px] text-muted">{k}</div>
      <div className={cn('num text-[19px] font-semibold leading-tight', tone)}>{v}</div>
      {sub && <div className="text-[11px] text-muted/90">{sub}</div>}
    </div>
  )
}

function TestCard() {
  useTick(100)
  const v = SIM.vis
  if (SIM.test === 'salt' && v.salt) {
    const hits = v.salt.hits, bins = new Array(24).fill(0), span = Math.max(8, Math.ceil(Math.max(0, ...hits) * 1.15))
    hits.forEach((t) => { const b = Math.floor((t / span) * bins.length); if (b >= 0 && b < bins.length) bins[b]++ })
    const mx = Math.max(1, ...bins)
    const mean = hits.length ? hits.reduce((s, x) => s + x, 0) / hits.length : 0
    const early = hits.filter((t) => t < mean * 0.6).length / Math.max(1, hits.length)
    return (
      <div className="screen p-2.5">
        <div className="mb-1 flex justify-between text-[11px]"><span className="font-semibold">Salt pulse: arrival after the filter</span><span className="text-muted">{hits.length} / 140 arrived</span></div>
        <div className="flex h-16 items-end gap-[2px]">{bins.map((b, i) => <div key={i} className="flex-1 rounded-t-[1px]" style={{ height: `${(100 * b) / mx}%`, background: i / bins.length < (mean * 0.6) / span ? C.alert : C.violet }} />)}</div>
        <div className="mt-1 flex justify-between font-mono text-[11px] text-muted"><span>0 s</span><span>{span} s</span></div>
        <p className="mt-1 text-[11px] leading-snug text-muted">{hits.length < 20 ? 'Waiting for the slug to reach the after-filter probe.' : early > 0.15 ? `${Math.round(early * 100)}% arrived early. That is a short path around the block.` : `One smooth peak around ${mean.toFixed(1)} s. No short path.`}</p>
      </div>
    )
  }
  if (SIM.test === 'ping' && v.ping) {
    const t = SIM.clock - v.ping.t0
    const pts1: [number, number][] = [], pts2: [number, number][] = []
    for (let s = 0; s <= Math.min(t, 5); s += 0.03) { const [a, b] = pingP(s); pts1.push([s, a]); pts2.push([s, b]) }
    const W = 340, H = 70, X = (s: number) => (s / 5) * W, Y = (p: number) => H - ((p - 30) / 30) * H
    const path = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('')
    return (
      <div className="screen p-2.5">
        <div className="mb-1 flex justify-between text-[11px]"><span className="font-semibold">Ping test: pressure after valve snap</span><span className="text-muted">{t < 1.5 ? 'outlet closed' : 'released'}</span></div>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-[70px] w-full">
          <rect x={0} y={0} width={X(1.5)} height={H} fill="rgba(255,122,99,.08)" />
          <path d={path(pts1)} fill="none" stroke={C.before} strokeWidth={1.6} />
          <path d={path(pts2)} fill="none" stroke={C.after} strokeWidth={1.6} />
        </svg>
        <p className="mt-1 text-[11px] leading-snug text-muted">P1 (amber) and P2 (blue) jump toward supply pressure, then ring. A thicker cake damps the ring faster and lowers its pitch. This trace is an illustration of the planned ISEF test, not a measurement.</p>
      </div>
    )
  }
  return null
}

function Verdict() {
  useSim(() => SIM.hist.length + (SIM.truth ? 1e6 : 0))
  const H = SIM.hist, L = H[H.length - 1]
  const call = deviceCall(H)
  const col = call.tone === 'coral' ? 'text-coral' : call.tone === 'amber' ? 'text-amber' : call.tone === 'sefh' ? 'text-mint' : 'text-ink'
  const dot = call.tone === 'coral' ? 'bg-coral' : call.tone === 'amber' ? 'bg-amber' : call.tone === 'sefh' ? 'bg-mint' : 'bg-muted'
  return (
    <div className={cn('rounded-[10px] px-3.5 py-3 ring-1', call.tone === 'coral' ? 'bg-coral/[0.1] ring-coral/40' : call.tone === 'amber' ? 'bg-amber/[0.08] ring-amber/35' : 'bg-white/[0.03] ring-line')}>
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <span className="relative flex h-2.5 w-2.5">
                    <span className={cn('relative inline-flex h-2.5 w-2.5 rounded-full', dot)} />
        </span>
        The monitor says
      </div>
      {/* keyed so a new verdict animates in; no exit, so the text is never blank between updates */}
      <motion.div key={call.t} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <div className={cn('mt-1 text-[22.5px] font-semibold leading-tight', col)}>{call.t}</div>
          <div className="mt-0.5 text-[13px] leading-snug text-ink/70">{call.why}</div>
      </motion.div>
      {SIM.truth && L && <div className="mt-2 border-t border-white/10 pt-2 text-[13px] text-violet">Truth: {L.ta.state === 'bypass' ? (SIM.vis.leakKind === 'oring' ? 'O-ring leak' : 'bypass open') : L.ta.state.replace(/_/g, ' ')}, real removal <span className="num">{(100 * L.ta.true_removal_particle).toFixed(1)}%</span></div>}
    </div>
  )
}

function Charts() {
  useSim(() => SIM.hist.length + (SIM.truth ? 1e6 : 0))
  const H = SIM.hist, truth = SIM.truth
  const x = (c: Cycle) => c.a.liters
  const fl = H.map((c) => [fluor(c.b), fluor(c.a)] as const)
  return (
    <div className="flex flex-col gap-2">
      <Chart title="Particle removal %" yMin={-20} yMax={105} legend={truth ? [['after', 'From scatter'], ['violet', 'True']] : [['after', 'From scatter']]} series={[{ c: C.after, pts: H.map((c) => [x(c), Math.max(-20, Math.min(105, pct(c.a.ir_scatter, c.b.ir_scatter, STRAY)))]) }, ...(truth ? [{ c: C.violet, line: true, pts: H.map((c) => [x(c), 100 * c.ta.true_removal_particle] as [number, number]) }] : []), { c: 'rgba(255,122,99,.7)', line: true, dash: true, pts: [[0, 85], [RATED_L * 1.25, 85]] as [number, number][] }]} />
      <Chart title="IR scatter, counts (log)" log legend={[['before', 'Before'], ['after', 'After']]} series={[{ c: C.before, pts: H.map((c) => [x(c), c.b.ir_scatter]) }, { c: C.after, pts: H.map((c) => [x(c), c.a.ir_scatter]) }]} />
      <Chart title="Pressure drop and flow" legend={[['mint', 'ΔP psi'], ['after', 'Flow ×10']]} series={[{ c: C.mint, line: true, pts: H.map((c) => [x(c), c.a.p1 - c.a.p2]) }, { c: C.after, line: true, pts: H.map((c) => [x(c), c.a.flow * 10]) }]} />
      {fl.some((f) => f[0] != null) && <Chart title="UV fluorescence at 365 nm (ISEF)" legend={[['before', 'Before'], ['after', 'After']]} series={[{ c: C.before, pts: H.map((c, i) => [x(c), fl[i][0] ?? FLUOR_BG]) }, { c: C.after, pts: H.map((c, i) => [x(c), fl[i][1] ?? FLUOR_BG]) }]} />}
      <p className="text-[11px] leading-snug text-muted">Liters along the bottom. Dashed white line: rated 380 L. Coral lines: failures. Removal uses scatter only with no bubble filter, so a few spikes are expected.</p>
    </div>
  )
}

const TABS = [{ k: 'now', t: 'Now' }, { k: 'charts', t: 'Charts' }] as const
export function SimPanel() {
  useSim(() => SIM.hist.length)
  const [tab, setTab] = useState<'now' | 'charts'>('now')
  const H = SIM.hist, L = H[H.length - 1]
  const rem = L ? pct(L.a.ir_scatter, L.b.ir_scatter, STRAY) : null
  const dp = L ? L.a.p1 - L.a.p2 : null
  return (
    <motion.div key="sim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease }} className="flex flex-col gap-3">
      <div className="lg:hidden"><SourceSwitch /></div>
      {!LIVE.on && <div className="flex flex-wrap gap-1.5 lg:hidden">
        <Button size="sm" onClick={() => newRun()}><RotateCcw size={14} /> New</Button>
        <Button size="sm" disabled={!SIM.sim || SIM.done || SIM.vis.leakKind === 'oring'} variant={SIM.vis.leakKind === 'bypass' ? 'active' : 'outline'} onClick={() => (SIM.vis.leakKind === 'bypass' ? repair('leak') : inject('bypass'))}><Siren size={14} /> Bypass</Button>
        <Button size="sm" disabled={!SIM.sim || SIM.done || SIM.vis.leakKind === 'bypass'} variant={SIM.vis.leakKind === 'oring' ? 'active' : 'outline'} onClick={() => (SIM.vis.leakKind === 'oring' ? repair('leak') : inject('oring'))}><Zap size={14} /> O-ring</Button>
        <Button size="sm" disabled={!SIM.sim || SIM.done} variant={pulseActive() ? 'active' : 'outline'} onClick={() => (pulseActive() ? repair('pulse') : inject('pulse'))}><FlaskConical size={14} /> Kaolin</Button>
        <Button size="sm" onClick={saltPulse}><Droplets size={14} /> Salt</Button>
        <Button size="sm" onClick={pingTest}><Gauge size={14} /> Ping</Button>
        <Button size="sm" variant={SIM.truth ? 'active' : 'outline'} onClick={() => { SIM.truth = !SIM.truth; notify() }}>Truth</Button>
      </div>}
      <Verdict />
      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-[10px] bg-line ring-1 ring-line">
        <Fig k="Removal" v={rem == null ? '--' : `${rem.toFixed(0)}%`} sub="from scatter" tone={rem != null && rem < 85 ? 'text-coral' : undefined} />
        <Fig k="Pressure drop" v={dp == null ? '--' : `${dp.toFixed(1)}`} sub="psi" />
        <Fig k="Flow" v={L ? `${L.a.flow.toFixed(2)}` : '--'} sub="L/min" />
        <Fig k="Scatter before" v={L ? `${L.b.ir_scatter}` : '--'} sub="counts" />
        <Fig k="Scatter after" v={L ? `${L.a.ir_scatter}` : '--'} sub="counts" />
        <Fig k="Cycles" v={String(H.length)} sub={LIVE.on ? 'from the database' : SIM.done ? 'run finished' : 'one per 10 s'} />
      </div>
      <div className="flex gap-1 border-b border-line" role="tablist" aria-label="Monitor views">
        {TABS.map((t) => (
          <button key={t.k} role="tab" aria-selected={tab === t.k} onClick={() => setTab(t.k)} className={cn('relative px-2.5 pb-2 pt-1 text-[13px] font-medium cursor-pointer transition-colors', tab === t.k ? 'text-ink' : 'text-muted hover:text-ink')}>
            {t.t}
            {tab === t.k && <motion.span layoutId="simtab" className="absolute inset-x-1 -bottom-px h-[2px] bg-ink" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} initial={{ opacity: 0, x: tab === 'now' ? -10 : 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: tab === 'now' ? -10 : 10 }} transition={{ duration: 0.2 }} className="flex flex-col gap-2.5">
          {tab === 'now' ? <><TestCard /><ReplaceRace /></> : <Charts />}
        </motion.div>
      </AnimatePresence>
      <div className="text-[11px] text-muted">{LIVE.on ? (LIVE.simulatedData ? 'Live from the database. This cartridge is simulated demo data.' : 'Live from the database: measured readings.') : 'Physics model, not lab data. Numbers change once the bench rig is built.'}</div>
    </motion.div>
  )
}

/* ---------------- bottom bar speed control ---------------- */
export function SimSpeed() {
  useSim(() => SIM.speed + (SIM.done ? 100 : 0))
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Simulation speed">
      {SPEEDS.map((s, i) => (
        <Button key={s.t} size="sm" variant={SIM.speed === i ? 'active' : 'outline'} aria-pressed={SIM.speed === i} onClick={() => { SIM.speed = i; notify() }}>
          {i === 0 ? <Pause size={14} /> : i === 2 ? <Play size={14} /> : null}<span className={i === 0 ? 'hidden sm:inline' : ''}>{s.t}</span>
        </Button>
      ))}
      <span className="ml-1 hidden md:flex items-center gap-1.5 text-[11px] text-muted"><Waves size={14} className="text-accent" />{LIVE.on ? 'Live: the rig follows the database, new readings every 10 s' : SIM.done ? 'Run finished' : 'Each cycle: one before and one after reading, 5 to 10 L apart'}</span>
    </div>
  )
}
