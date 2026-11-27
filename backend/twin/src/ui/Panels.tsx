import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Box, Cpu, Droplets, Eye, Layers, Tag, Waves, X, Timer, Wrench, CircuitBoard, ScanSearch, Activity, SlidersHorizontal, Search, ListOrdered, BookOpen } from 'lucide-react'
import { useEffect } from 'react'
import { STAGES } from '../data/stages'
import { CSTEPS, NET_INFO } from '../data/circuit'
import { Schematic } from './Schematic'
import { Meter } from './Meter'
import { Browser, InspectCard, ZoomHud } from './Inspect'
import { SimRail, SimPanel } from './Simulate'
import { SIM, newRun } from '../sim/sim'
import { LEVELS } from '../three/explode'
import { PART, PARTS } from '../data/parts'
import { store, useStore } from '../store'
import { Button } from '../components/ui/button'
import { Badge, Switch, Tip, Kbd } from '../components/ui/misc'
import { cn } from '../lib/cn'
import { Sheet } from './Sheet'

const ease = [0.22, 1, 0.36, 1] as const

export function TopBar() {
  const isef = useStore((s) => s.isef)
  const pitcher = useStore((s) => s.pitcher)
  return (
    <motion.header initial={{ y: -14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.55, ease }} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 max-md:grid-cols-[auto_1fr]">
      <div className="pointer-events-auto flex min-w-0 items-center gap-2.5 justify-self-start">
        <div className="key h-9 w-9 shrink-0 !cursor-default">
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden><path d="M10 2c3 4 5 6.6 5 9.2A5 5 0 0 1 5 11.2C5 8.6 7 6 10 2Z" fill="none" stroke="#f4f6f7" strokeWidth="1.8" /><path d="M7.4 12.4a2.6 2.6 0 0 0 2.6 2.3" fill="none" stroke="#f4f6f7" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </div>
        <div className="hidden leading-tight sm:block">
          <div className="text-[15.5px] font-semibold">FM-1 Filter Monitor</div>
          <div className="text-[13px] text-muted">Knows when your filter stops working</div>
        </div>
      </div>
      <div className="pointer-events-auto justify-self-center max-md:justify-self-end"><ModeTabs /></div>
      <div className="pointer-events-auto hidden md:flex items-center gap-3 justify-self-end glass !rounded-[14px] px-1 py-1">
        <div className="flex items-center gap-0.5" role="tablist" aria-label="Feature set">
          {[{ k: false, t: 'SEFH build' }, { k: true, t: '+ ISEF plans' }].map((o) => (
            <button key={o.t} role="tab" aria-selected={isef === o.k} onClick={() => store.set({ isef: o.k })} className={cn('relative h-8 rounded-[10px] px-2.5 text-[13px] font-medium transition-colors cursor-pointer', isef === o.k ? 'text-[#13212e]' : 'text-ink/70 hover:text-ink')}>
              {isef === o.k && <motion.span layoutId="tier" className={cn('absolute inset-0 rounded-[10px] border', 'key-on')} transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <span className="relative">{o.t}</span>
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 pr-1.5 text-[13px] text-muted cursor-pointer">
          <Switch checked={pitcher} onCheckedChange={(v) => store.set({ pitcher: v })} aria-label="Pitcher adapter" /> Pitcher
        </label>
      </div>
    </motion.header>
  )
}

function ModeTabs() {
  const mode = useStore((s) => s.mode)
  const stage = useStore((s) => s.stage)
  const cstep = useStore((s) => s.cstep)
  const tabs = [{ k: 'teardown', t: 'Teardown', I: Wrench }, { k: 'circuit', t: 'Circuit', I: CircuitBoard }, { k: 'inspect', t: 'Inspect', I: ScanSearch }, { k: 'simulate', t: 'Simulate', I: Activity }] as const
  return (
    <div className="glass !rounded-[14px] flex items-center gap-0.5 p-1" role="tablist" aria-label="Mode">
      {tabs.map(({ k, t, I }) => (
        <button key={k} role="tab" aria-selected={mode === k} onClick={() => { if (k === 'simulate') { if (!SIM.sim) newRun(1, 'natural'); store.goSimulate() } else if (k === 'circuit') store.goCircuit(cstep); else if (k === 'inspect') store.goInspect(); else store.goStage(stage) }} className={cn('relative flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium cursor-pointer transition-colors', mode === k ? 'text-[#13212e]' : 'text-ink/70 hover:text-ink')}>
          {mode === k && <motion.span layoutId="mode" className="key-on absolute inset-0 rounded-[10px] border" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          <I size={13} className="relative" /><span className="relative max-[420px]:sr-only">{t}</span>
        </button>
      ))}
    </div>
  )
}

export function StageRail() {
  const stage = useStore((s) => s.stage)
  const mode = useStore((s) => s.mode)
  const cstep = useStore((s) => s.cstep)
  const circuit = mode === 'circuit'
  if (mode === 'inspect') return <Browser />
  if (mode === 'simulate') return <SimRail />
  const items = circuit ? CSTEPS.map((c) => ({ id: c.id, short: c.short, isef: false })) : STAGES.map((c) => ({ id: c.id, short: c.short, isef: c.tier === 'ISEF' }))
  const active = circuit ? cstep : stage
  return (
    <nav aria-label={circuit ? 'Circuit steps' : 'Teardown steps'}>
      <ol className="flex flex-col gap-0.5">
        {items.map((s, i) => {
          const on = i === active
          return (
            <li key={s.id}>
              <button onClick={() => (circuit ? store.goCircuit(i) : store.goStage(i))} className={cn('group relative flex w-full items-center gap-2.5 rounded-[4px] px-2 py-[7px] text-left transition-colors cursor-pointer', on ? 'text-ink' : 'text-muted hover:text-ink hover:bg-white/5')}>
                {on && <motion.span layoutId="railActive" className="absolute inset-0 rounded-[4px] bg-[#13212e]/[0.07] ring-1 ring-[#13212e]/15" transition={{ type: 'spring', stiffness: 420, damping: 38 }} />}
                <span className={cn('relative grid h-5 w-5 shrink-0 place-items-center rounded-[4px] font-mono text-[11px]', on ? 'bg-[#13212e] text-[#e7ebe3]' : 'bg-[#13212e]/[0.07] text-muted')}>{i + 1}</span>
                <span className="relative flex-1 truncate text-[13px] font-medium">{s.short}</span>
                {s.isef && <span className="relative h-1.5 w-1.5 rounded-full bg-violet" aria-label="ISEF" />}
              </button>
            </li>
          )
        })}
      </ol>
      <div className="mt-2 border-t border-line px-2 pt-2 text-[11px] text-muted leading-relaxed">
        {circuit ? 'Values are design targets from the plan and datasheets. Measure them on the real board in v1.' : 'Next builds: sensing explainers, then the unit mounted on a real filter.'}
      </div>
    </nav>
  )
}

function PartCard({ id }: { id: string }) {
  const p = PART[id]
  if (!p) return null
  return (
    <motion.div key={'p' + id} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 18 }} transition={{ duration: 0.35, ease }} className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="h-sec !text-accent">{p.group}</div>
          <h2 className="mt-1 text-[19px] font-semibold leading-tight">{p.name}</h2>
        </div>
        <Button variant="ghost" size="icon" aria-label="Close part" onClick={() => store.set({ selected: null })}><X size={16} /></Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge tone={p.tier === 'ISEF' ? 'isef' : 'sefh'}>{p.tier}</Badge>
        <Badge>{p.version}</Badge>
      </div>
      {p.pn && <div className="rounded-[4px] border border-line bg-black/15 px-2.5 py-2 font-mono text-[13px] text-ink/90">{p.pn}</div>}
      <p className="text-[15.5px] leading-relaxed text-ink/90">{p.role}</p>
      <ul className="flex flex-col gap-1.5">
        {p.specs.map((s) => <li key={s} className="flex gap-2 text-[13px] leading-snug text-muted"><span className="mt-[8px] h-[3px] w-[3px] shrink-0 bg-ink/50" />{s}</li>)}
      </ul>
      <Button variant="outline" size="sm" className="self-start" onClick={() => store.set({ selected: null })}><ArrowLeft size={14} /> Back to step</Button>
    </motion.div>
  )
}

function StageCard() {
  const stage = useStore((s) => s.stage)
  const isef = useStore((s) => s.isef)
  const s = STAGES[stage]
  const chips = s.focus.map((id) => PART[id]).filter(Boolean).filter((p) => isef || p.tier !== 'ISEF' || s.isef)
  return (
    <motion.div key={'s' + stage} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.4, ease }} className="flex flex-col gap-3">
      <div className="flex items-center gap-2 h-sec">
        <span className="text-accent">Step {stage + 1} of {STAGES.length}</span>
        {s.tier === 'ISEF' && <Badge tone="isef">ISEF</Badge>}
      </div>
      <h2 className="text-[22.5px] font-semibold leading-[1.15] text-balance">{s.title}</h2>
      <p className="text-[15.5px] leading-relaxed text-ink/88">{s.body}</p>
      <ul className="flex flex-col gap-1.5">
        {s.points.map((t) => <li key={t} className="flex gap-2 text-[13px] leading-snug text-muted"><span className="mt-[8px] h-[3px] w-[3px] shrink-0 bg-ink/50" />{t}</li>)}
      </ul>
      {chips.length > 0 && (
        <div className="pt-1">
          <div className="mb-1.5 h-sec">Parts in this step</div>
          <div className="flex flex-wrap gap-1.5">
            {chips.map((p) => (
              <button key={p.id} onClick={() => store.set({ selected: p.id })} onMouseEnter={() => store.set({ hovered: p.id })} onMouseLeave={() => store.set({ hovered: null })} className="cursor-pointer rounded-[4px] border border-line bg-white/[0.04] px-2 py-1 text-[13px] text-ink/90 transition-colors hover:border-accent/60 hover:bg-accent/10">
                {p.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  )
}

function CircuitCard() {
  const cstep = useStore((s) => s.cstep)
  const c = CSTEPS[cstep]
  return (
    <motion.div key={'c' + cstep} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.4, ease }} className="flex flex-col gap-3">
      <div className="flex items-center gap-2 h-sec">
        <span className="text-accent">Circuit {cstep + 1} of {CSTEPS.length}</span>
        <span className="flex gap-1">{c.nets.slice(0, 4).map((n) => <span key={n} className="h-1.5 w-4 rounded-[4px]" style={{ background: NET_INFO[n].color }} title={NET_INFO[n].name} />)}</span>
      </div>
      <h2 className="text-[19px] font-semibold leading-[1.15] text-balance">{c.title}</h2>
      <Schematic step={c} />
      <p className="text-[13px] leading-relaxed text-ink/88">{c.body}</p>
      <Meter suggested={c.probes} />
      <ul className="flex flex-col gap-1.5">
        {c.points.map((t) => <li key={t} className="flex gap-2 text-[13px] leading-snug text-muted"><span className="mt-[8px] h-[3px] w-[3px] shrink-0 bg-ink/50" />{t}</li>)}
      </ul>
    </motion.div>
  )
}

export function DetailPanel() {
  const selected = useStore((s) => s.selected)
  const mode = useStore((s) => s.mode)
  return (
    <div className="pt-1">
      <AnimatePresence mode="wait" initial={false}>
        {mode === 'simulate' ? <SimPanel key="sim" /> : mode === 'inspect' ? <InspectCard key="inspect" /> : selected ? <PartCard key="part" id={selected} /> : mode === 'circuit' ? <CircuitCard key="circuit" /> : <StageCard key="stage" />}
      </AnimatePresence>
    </div>
  )
}

export function ControlBar() {
  const stage = useStore((s) => s.stage)
  const explode = useStore((s) => s.explode)
  const lid = useStore((s) => s.lid)
  const xray = useStore((s) => s.xray)
  const labels = useStore((s) => s.labels)
  const flow = useStore((s) => s.flow)
  const mode = useStore((s) => s.mode)
  const cstep = useStore((s) => s.cstep)
  const slow = useStore((s) => s.slow)
  const circuit = mode === 'circuit'
  const idx = circuit ? cstep : stage
  const total = circuit ? CSTEPS.length : STAGES.length
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (['INPUT', 'SELECT'].includes((e.target as HTMLElement).tagName)) return
      if (e.key === 'ArrowRight') store.step(1)
      if (e.key === 'ArrowLeft') store.step(-1)
      if (e.key === 'Escape') store.set({ selected: null })
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [])
  const toggles = [
    { k: 'lid', v: lid, icon: Box, t: 'Lid', tip: 'Show or remove the top lid' },
    { k: 'xray', v: xray, icon: Eye, t: 'X-ray', tip: 'See through the outer shell' },
    { k: 'flow', v: flow, icon: Waves, t: 'Flow', tip: 'Run the measurement cycle and water flow' },
    { k: 'labels', v: labels, icon: Tag, t: 'Labels', tip: 'Part labels for this step' },
  ] as const
  return (
    <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, delay: 0.2, ease }} className="pointer-events-auto glass !rounded-[14px] flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-3 py-2">
      {mode !== 'inspect' && mode !== 'simulate' && <div className="flex items-center gap-1.5">
        <Button size="icon" aria-label="Previous step" disabled={idx === 0} onClick={() => store.step(-1)}><ArrowLeft size={16} /></Button>
        <div className="w-[88px] text-center font-mono text-[13px] text-muted">{String(idx + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</div>
        <Button variant="default" size="icon" aria-label="Next step" disabled={idx === total - 1} onClick={() => store.step(1)}><ArrowRight size={16} /></Button>
      </div>}
      {mode !== 'simulate' && <div className="flex items-center gap-2.5 text-[13px] text-muted">
        <Layers size={15} className="text-accent" />
        <div className="flex flex-col gap-1">
          <input type="range" className="slider w-48" min={0} max={3} step={0.01} value={explode} onChange={(e) => store.set({ explode: +e.target.value })} aria-label="Explode the unit" />
          <div className="relative h-3 w-48">
            {LEVELS.map((l, i) => (
              <button key={l.v} onClick={() => store.set({ explode: l.v })} style={{ left: `${(l.v / 3) * 100}%`, transform: i === 0 ? 'none' : i === LEVELS.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }} className={cn('absolute top-0 whitespace-nowrap text-[11px] leading-none cursor-pointer transition-colors', Math.abs(explode - l.v) < 0.5 ? 'text-accent' : 'text-muted hover:text-ink')}>{l.name}</button>
            ))}
          </div>
        </div>
      </div>}
      <div className="flex items-center gap-1">
        {(mode === 'simulate' ? toggles.filter((t) => t.k === 'xray' || t.k === 'labels') : toggles).map(({ k, v, icon: I, t, tip }) => (
          <Tip key={k} text={tip}>
            <Button size="sm" variant={v ? 'active' : 'outline'} aria-pressed={v} onClick={() => store.set({ [k]: !v })}><I size={14} /> <span className="hidden sm:inline">{t}</span></Button>
          </Tip>
        ))}
      </div>
      {circuit && (
        <Tip text="Run the cycle at quarter speed to see switching and flyback">
          <Button size="sm" variant={slow ? 'active' : 'outline'} aria-pressed={slow} onClick={() => store.set({ slow: !slow })}><Timer size={14} /> <span className="hidden sm:inline">Slow motion</span></Button>
        </Tip>
      )}
      <div className="hidden sm:block"><ZoomHud /></div>
      <div className="hidden 2xl:flex items-center gap-1.5 text-[11px] text-muted"><Kbd>←</Kbd><Kbd>→</Kbd> steps <Kbd>Esc</Kbd> close</div>
    </motion.div>
  )
}

export function Legend() {
  const flow = useStore((s) => s.flow)
  const mode = useStore((s) => s.mode)
  if (!flow || mode === 'inspect') return null
  if (mode === 'simulate') return null
  if (mode === 'circuit') return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pointer-events-none panel flex max-sm:hidden items-center gap-3 px-2.5 py-1.5 text-[11px] text-muted">
      <span>Moving dots = current. Faster and denser = more current (log scale). Glow = voltage present.</span>
    </motion.div>
  )
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="pointer-events-none panel flex max-sm:hidden items-center gap-3 px-2.5 py-1.5 text-[11px] text-muted">
      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber" />Before filter</span>
      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-mint" />After filter</span>
      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#ff5a5a]" />IR beam, drawn visible</span>
    </motion.div>
  )
}

export function Hint() {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className="pointer-events-none flex items-center gap-2 text-[11px] text-muted/90">
      <Droplets size={13} className="text-accent" /> Drag to orbit, scroll to zoom, click any part <Cpu size={13} className="text-accent" />
    </motion.div>
  )
}

export { PARTS }

export function LeftSheet() {
  const mode = useStore((s) => s.mode)
  const title = mode === 'simulate' ? 'Run the rig' : mode === 'inspect' ? 'Find a part, pin or net' : mode === 'circuit' ? 'Circuit, one net at a time' : 'Teardown, step by step'
  const [label, I] = mode === 'simulate' ? ['Controls', SlidersHorizontal] : mode === 'inspect' ? ['Find', Search] : ['Steps', ListOrdered]
  return <Sheet side="left" title={title} keyLabel={label as string} icon={I}><StageRail /></Sheet>
}
export function RightSheet() {
  const mode = useStore((s) => s.mode)
  const selected = useStore((s) => s.selected)
  const title = mode === 'simulate' ? 'What the monitor sees' : mode === 'inspect' ? 'Details' : selected ? 'Part' : mode === 'circuit' ? 'This circuit' : 'This step'
  const [label, I] = mode === 'simulate' ? ['Monitor', Activity] : ['Explain', BookOpen]
  return <Sheet side="right" title={title} keyLabel={label as string} icon={I} width={mode === 'teardown' ? 372 : 412}><DetailPanel /></Sheet>
}
