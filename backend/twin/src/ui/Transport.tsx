import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Eye, Pause, Play, SkipForward, Tag, Undo2, Workflow } from 'lucide-react'
import { LIVE } from '../sim/live'
import { SIM, SPEEDS, notify, pct, rewindTo, runToEnd, undo, useSim, STRAY } from '../sim/sim'
import { RATED_L } from '../sim/core'
import { store, useStore } from '../store'
import { Tip } from '../components/ui/misc'
import { cn } from '../lib/cn'

let lastSpeed = 2
const SPEED_CHOICES = [1, 2, 3, 4] // indexes into SPEEDS: Slow, 1x, 4x, 15x

function setSpeed(i: number) { if (i > 0) lastSpeed = i; SIM.speed = i; notify() }

const litersAt = (i: number) => (i <= 0 ? 0 : SIM.hist[i - 1]?.a.liters ?? 0)
/** the latest saved point at or before a liter mark */
function cycleAtLiters(L: number) {
  let i = 0
  while (i < SIM.hist.length && litersAt(i + 1) <= L) i++
  return i
}

/**
 * The run as a strip of water: liters along the bottom, removal % drawn inside it,
 * your breaks and fixes as markers. Drag back to rewind.
 */
function Timeline() {
  useSim(() => SIM.hist.length + SIM.actions.length * 1e4 + SIM.events.length * 1e6)
  const ref = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [drag, setDrag] = useState(false)
  const now = SIM.sim?.Vm ?? 0
  const xMax = Math.max(RATED_L * 1.25, now * 1.04)
  const f = (L: number) => Math.min(1, L / xMax)
  const toL = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect()
    return Math.max(0, Math.min(now, ((clientX - r.left) / r.width) * xMax))
  }
  const commit = (L: number) => {
    const i = cycleAtLiters(L)
    if (i < SIM.hist.length) { setSpeed(0); rewindTo(i) }
  }
  // removal % line through the strip (0% at the bottom, 100% at the top)
  const H = 40
  const pts = SIM.hist.map((c) => [f(c.a.liters) * 1000, H - 4 - (Math.max(0, Math.min(100, pct(c.a.ir_scatter, c.b.ir_scatter, STRAY))) / 100) * (H - 10)] as const)
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('')
  const y85 = H - 4 - 0.85 * (H - 10)
  const events = SIM.events.filter((e) => e.bad || /closed|replaced|stopped/.test(e.text))
  const ghost = hover != null && hover < now - 0.5 ? hover : null
  return (
    <div className="relative min-w-0 flex-1 select-none">
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label="Liters run. Drag back to rewind."
        aria-valuemin={0}
        aria-valuemax={Math.round(xMax)}
        aria-valuenow={Math.round(now)}
        onPointerDown={(e) => { if (!SIM.hist.length) return; (e.target as Element).setPointerCapture?.(e.pointerId); setDrag(true); setHover(toL(e.clientX)) }}
        onPointerMove={(e) => setHover(toL(e.clientX))}
        onPointerUp={(e) => { if (drag) commit(toL(e.clientX)); setDrag(false) }}
        onPointerLeave={() => { if (!drag) setHover(null) }}
        onKeyDown={(e) => { if (e.key === 'ArrowLeft' && SIM.hist.length) { e.preventDefault(); setSpeed(0); rewindTo(SIM.hist.length - 1) } }}
        className="relative h-10 cursor-ew-resize overflow-hidden rounded-[10px] border border-white/10 bg-[#0f1d2b]/70 shadow-[inset_0_2px_6px_rgb(0_0_0/0.4),inset_0_-1px_0_rgb(255_255_255/0.08)]"
      >
        {/* water already through the filter */}
        <motion.div className="absolute inset-y-0 left-0 bg-white/[0.07]" animate={{ width: `${f(now) * 100}%` }} transition={{ type: 'spring', stiffness: 200, damping: 30 }} />
        <svg viewBox={`0 0 1000 ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <line x1={0} x2={1000} y1={y85} y2={y85} stroke="rgba(255,122,99,.35)" strokeDasharray="6 6" vectorEffect="non-scaling-stroke" />
          <line x1={f(RATED_L) * 1000} x2={f(RATED_L) * 1000} y1={0} y2={H} stroke="rgba(234,243,255,.35)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          {line && <path d={line} fill="none" stroke="#4cc2a8" strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
        </svg>
        <span className="pointer-events-none absolute bottom-0.5 whitespace-nowrap text-[11px] text-ink/50 max-sm:hidden" style={{ left: `calc(${f(RATED_L) * 100}% + 4px)` }}>rated {RATED_L} L</span>
        {events.map((e, i) => (
          <span key={i} title={`${e.text} (${e.L} L)`} className={cn('absolute bottom-0 h-2.5 w-[3px] -translate-x-1/2 rounded-t-[4px]', e.bad ? 'bg-coral' : 'bg-mint')} style={{ left: `${f(e.L) * 100}%` }} />
        ))}
        {ghost != null && (
          <>
            <div className="pointer-events-none absolute inset-y-0 right-0 bg-[#0f1d2b]/60" style={{ left: `${f(ghost) * 100}%` }} />
            <div className="pointer-events-none absolute inset-y-0 w-px bg-ink/70" style={{ left: `${f(ghost) * 100}%` }} />
          </>
        )}
        {/* playhead */}
        <motion.div className="pointer-events-none absolute inset-y-0 w-[2px] bg-accent" animate={{ left: `${f(now) * 100}%` }} transition={{ type: 'spring', stiffness: 200, damping: 30 }} />
      </div>
      <AnimatePresence>
        {ghost != null && (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="pointer-events-none absolute -top-8 -translate-x-1/2 whitespace-nowrap rounded-[8px] bg-ink px-2 py-1 text-[13px] font-medium text-[#13212e]" style={{ left: `${f(ghost) * 100}%` }}>
            {drag ? 'Release to go back to' : 'Go back to'} <span className="num">{Math.round(litersAt(cycleAtLiters(ghost)))} L</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Transport() {
  useSim(() => SIM.speed + (SIM.done ? 100 : 0) + SIM.actions.length * 1000 + Math.round(SIM.sim?.Vm ?? 0) * 1e4)
  const xray = useStore((s) => s.xray)
  const labels = useStore((s) => s.labels)
  const diagram = useStore((s) => s.diagram)
  const playing = SIM.speed !== 0
  const last = SIM.actions[SIM.actions.length - 1]
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (store.get().mode !== 'simulate' || ['INPUT', 'SELECT'].includes((e.target as HTMLElement).tagName)) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo() }
      else if (e.key === ' ') { e.preventDefault(); setSpeed(SIM.speed === 0 ? lastSpeed : 0) }
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [])
  const now = Math.round(SIM.sim?.Vm ?? 0)
  return (
    <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, delay: 0.2, ease: [0.22, 1, 0.36, 1] }} className="pointer-events-auto glass !rounded-[14px] flex w-full max-w-[1080px] items-center gap-3 px-2.5 py-2 max-sm:flex-wrap max-sm:gap-x-1.5 max-sm:gap-y-2">
      <Tip text={playing ? 'Pause (space)' : 'Play (space)'}>
        <motion.button whileTap={{ scale: 0.92 }} disabled={!SIM.sim || SIM.done || LIVE.on} onClick={() => setSpeed(playing ? 0 : lastSpeed)} aria-label={playing ? 'Pause' : 'Play'} className="key key-accent h-10 w-11 shrink-0 !rounded-[10px]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={playing ? 'p' : 'l'} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ duration: 0.15 }}>
              {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="translate-x-[1px]" />}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </Tip>
      <div className={cn("flex shrink-0 items-center gap-0.5 rounded-[10px] bg-black/25 p-[3px] shadow-[inset_0_1px_3px_rgb(0_0_0/0.35)]", LIVE.on && "pointer-events-none opacity-35")} aria-disabled={LIVE.on} role="group" aria-label="Speed">
        {SPEED_CHOICES.map((i) => {
          const on = SIM.speed === i || (!playing && lastSpeed === i)
          return (
            <button key={i} onClick={() => setSpeed(i)} aria-pressed={SIM.speed === i} className={cn('relative h-8 rounded-[8px] px-2.5 text-[13px] font-medium cursor-pointer transition-colors num', on && playing ? 'text-[#13212e]' : on ? 'text-ink' : 'text-ink/65 hover:text-ink')}>
              {on && <motion.span layoutId="speed" className={cn('absolute inset-0 rounded-[8px] border', playing ? 'key-on' : 'key')} transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <span className="relative">{SPEEDS[i].t}</span>
            </button>
          )
        })}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2.5 max-sm:order-last max-sm:basis-full">
        <Timeline />
        <div className="w-[64px] shrink-0 text-right leading-tight">
          <div className="num text-[15.5px] font-semibold">{now} L</div>
          <div className="text-[11px] text-muted">{LIVE.on ? 'live data' : SIM.done ? 'finished' : `${Math.round((100 * now) / RATED_L)}% of rated`}</div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 max-sm:ml-auto max-sm:gap-1">
        <Tip text={last ? `Undo "${last.label.toLowerCase()}" (back to ${last.L} L). Ctrl+Z` : 'Nothing to undo yet'}>
          <button disabled={!last} onClick={undo} aria-label="Undo" className="key h-9 w-9"><Undo2 size={17} /></button>
        </Tip>
        <Tip text="Run every cycle to the end of this cartridge">
          <button disabled={!SIM.sim || SIM.done} onClick={runToEnd} aria-label="Run to the end" className="max-sm:hidden key h-9 w-9"><SkipForward size={17} /></button>
        </Tip>
        <span className="mx-1 h-6 w-px bg-white/15 max-sm:hidden" />
        {[
          { on: diagram, k: 'diagram', I: Workflow, t: 'Process diagram and cycle timeline', cls: 'max-lg:hidden' },
          { on: xray, k: 'xray', I: Eye, t: 'See through the unit shell', cls: '' },
          { on: labels, k: 'labels', I: Tag, t: 'Labels on the rig', cls: '' },
        ].map(({ on, k, I, t, cls }) => (
          <Tip key={k} text={t}>
            <button aria-pressed={on} aria-label={t} onClick={() => store.set({ [k]: !on })} className={cn('key h-9 w-9', cls)}><I size={17} /></button>
          </Tip>
        ))}
      </div>
    </motion.div>
  )
}
