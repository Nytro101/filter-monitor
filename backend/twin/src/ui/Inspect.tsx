import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import * as THREE from 'three'
import { ChevronRight, Crosshair, Maximize2, Minus, Plus, Search, X } from 'lucide-react'
import { COMPS, COMP, NET_BY, NET_OF, allPins, pinName, type Comp } from '../pcb/design'
import { PARTS, PART } from '../data/parts'
import { NET_INFO } from '../data/circuit'
import { compWorld, pinWorld } from '../three/Board'
import { exOffset } from '../three/explode'
import { camApi } from '../three/camApi'
import { anim, store, useStore } from '../store'
import { fmtI } from '../circuit/model'
import { reading, Meter } from './Meter'
import { useTick } from './Schematic'
import { cn } from '../lib/cn'

const ease = [0.22, 1, 0.36, 1] as const
const GROUPS: [string, string][] = [['power', 'Power'], ['nano', 'Controller'], ['ads1', 'Optics ADC'], ['ads2', 'Sensor ADC'], ['opa', 'Amplifiers'], ['ledq', 'LED driver'], ['drivers', 'Drivers'], ['conn', 'Connectors']]
const netColor = (net?: string) => { if (!net) return '#6b7f99'; const c = NET_BY[net].cls; return c === 'gnd' ? '#9db6d6' : NET_INFO[c].color }

export function focusComp(ref: string) {
  const c = COMP[ref]
  const v = compWorld(c, anim.explode, new THREE.Vector3())
  const big = c.pkg === 'nano' ? 7 : c.pkg === 'to220' || c.pkg === 'jack' || c.pkg === 'ind' || c.pkg === 'ecap' ? 3.6 : c.pkg === 'jst' || c.pkg === 'soic18w' || c.pkg === 'to263_5' ? 3.0 : 2.2
  camApi.lookAt(v.add(new THREE.Vector3(0, 0.15, 0)), big, 0.8)
  store.set({ selComp: ref, selPin: null, selected: c.group })
}
export function focusPin(id: string) {
  camApi.lookAt(pinWorld(id, anim.explode, new THREE.Vector3(), 0.05), 1.3, 0.8)
  store.set({ selPin: id, selComp: id.split('.')[0], probe: id })
}
function focusPart(id: string) {
  const p = PART[id]
  const v = new THREE.Vector3(...p.label)
  v.add(exOffset(id, anim.explode))
  camApi.lookAt(v, 5)
  store.set({ selected: id, selComp: null, selPin: null })
}

/** left rail in inspect mode: search every component, pin and net */
export function Browser() {
  const [q, setQ] = useState('')
  const selComp = useStore((s) => s.selComp)
  const query = q.trim().toLowerCase()
  const hits = useMemo(() => {
    if (!query) return null
    const comps = COMPS.filter((c) => `${c.ref} ${c.value} ${c.name}`.toLowerCase().includes(query)).slice(0, 12)
    const nets = Object.keys(NET_BY).filter((n) => n.toLowerCase().includes(query)).slice(0, 6)
    const parts = PARTS.filter((p) => p.name.toLowerCase().includes(query)).slice(0, 6)
    return { comps, nets, parts }
  }, [query])
  return (
    <nav className="flex flex-col">
      <label className="relative mb-2 block">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search U3, 68 Ω, SDA, valve…" className="h-9 w-full rounded-[8px] border border-line bg-white pl-8 shadow-[inset_0_1px_2px_rgb(19_33_46/0.08)] pr-2 text-[13px] text-ink placeholder:text-muted/70 outline-none focus:border-accent/60" aria-label="Search parts, pins and nets" />
      </label>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-thin pr-1">
        {hits ? (
          <div className="flex flex-col gap-2">
            {hits.comps.length > 0 && <Section title="Board parts">{hits.comps.map((c) => <CompRow key={c.ref} c={c} on={selComp === c.ref} />)}</Section>}
            {hits.nets.length > 0 && <Section title="Nets">{hits.nets.map((n) => <button key={n} onClick={() => { const p = NET_BY[n].pins[0]; focusPin(p) }} className="flex w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left text-[13px] hover:bg-white/5 cursor-pointer"><span className="h-[3px] w-4" style={{ background: netColor(n) }} /><span className="font-mono">{n}</span><span className="ml-auto text-[11px] text-muted">{NET_BY[n].pins.length} pins</span></button>)}</Section>}
            {hits.parts.length > 0 && <Section title="Unit parts">{hits.parts.map((p) => <button key={p.id} onClick={() => focusPart(p.id)} className="w-full rounded-[4px] px-2 py-1.5 text-left text-[13px] hover:bg-white/5 cursor-pointer">{p.name}</button>)}</Section>}
            {!hits.comps.length && !hits.nets.length && !hits.parts.length && <p className="px-2 py-3 text-[13px] text-muted">Nothing matches “{q}”.</p>}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {GROUPS.map(([g, t]) => <Section key={g} title={t}>{COMPS.filter((c) => c.group === g).map((c) => <CompRow key={c.ref} c={c} on={selComp === c.ref} />)}</Section>)}
            <Section title="Off-board">{PARTS.filter((p) => ['Plumbing', 'Sensing', 'ISEF', 'Pitcher'].includes(p.group)).map((p) => <button key={p.id} onClick={() => focusPart(p.id)} className="w-full truncate rounded-[4px] px-2 py-1 text-left text-[13px] text-ink/90 hover:bg-white/5 cursor-pointer">{p.name}</button>)}</Section>
          </div>
        )}
      </div>
    </nav>
  )
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><div className="px-2 pb-1 pt-1 h-sec">{title}</div><div className="flex flex-col">{children}</div></div>
}
function CompRow({ c, on }: { c: Comp; on: boolean }) {
  return (
    <button onClick={() => focusComp(c.ref)} onMouseEnter={() => store.set({ hovered: c.group })} onMouseLeave={() => store.set({ hovered: null })} className={cn('flex w-full items-baseline gap-2 rounded-[4px] px-2 py-1 text-left cursor-pointer', on ? 'bg-accent/15 ring-1 ring-accent/40' : 'hover:bg-white/5')}>
      <span className="w-9 shrink-0 font-mono text-[11px] text-accent">{c.ref}</span>
      <span className="truncate text-[13px] text-ink/90">{c.value}</span>
    </button>
  )
}

/** right panel in inspect mode */
export function InspectCard() {
  useTick(200)
  const selPin = useStore((s) => s.selPin)
  const selComp = useStore((s) => s.selComp)
  const selected = useStore((s) => s.selected)
  const key = selPin ? 'pin' + selPin : selComp ? 'c' + selComp : selected ? 'p' + selected : 'intro'
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={key} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease }} className="flex flex-col gap-3">
        {selPin ? <PinCard id={selPin} /> : selComp ? <CompCard c={COMP[selComp]} /> : <Intro />}
      </motion.div>
    </AnimatePresence>
  )
}
function Intro() {
  const probe = useStore((s) => s.probe)
  return (
    <>
      <div className="h-sec !text-accent">Inspect</div>
      <h2 className="text-[19px] font-semibold leading-tight">Take it apart down to the pin</h2>
      <ul className="flex flex-col gap-1.5 text-[13px] leading-snug text-muted">
        {['Drag the explode slider: opened, every part, then the four copper layers', 'Scroll zooms toward the cursor, down to a 0.5 mm pin pitch', 'Double-click any part to fly to it', 'Zoom close to a chip and its pin names appear', 'Click a pin: its whole net lights up, wires included, and the meter measures it'].map((t) => <li key={t} className="flex gap-2"><span className="mt-[7px] h-1 w-1 shrink-0 bg-accent" />{t}</li>)}
      </ul>
      <Meter suggested={probe ? [probe] : ['J1.1', 'U3.1', 'Q2.2', 'U7.A4']} />
    </>
  )
}
function CompCard({ c }: { c: Comp }) {
  const pins = allPins(c)
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-mono text-[13px] text-accent">{c.ref}</div>
          <h2 className="text-[19px] font-semibold leading-tight">{c.value}</h2>
          <div className="mt-0.5 text-[13px] text-muted">{c.name}</div>
        </div>
        <button aria-label="Close" onClick={() => store.set({ selComp: null, selected: null })} className="grid h-8 w-8 place-items-center rounded-[4px] text-muted hover:bg-white/8 hover:text-ink cursor-pointer"><X size={16} /></button>
      </div>
      <p className="text-[13px] leading-relaxed text-ink/90">{c.why}</p>
      <div className="rounded-[4px] border border-line">
        <div className="grid grid-cols-[34px_minmax(0,1fr)_minmax(0,1fr)_64px] gap-x-2 border-b border-line px-2 py-1.5 h-sec"><span>Pin</span><span>Name</span><span>Net</span><span className="text-right">Live</span></div>
        <div className="max-h-[300px] overflow-y-auto scroll-thin">
          {pins.map((id) => {
            const net = NET_OF[id], r = reading(id), num = id.split('.')[1]
            return (
              <button key={id} onClick={() => focusPin(id)} onMouseEnter={() => store.set({ hoverPin: id })} onMouseLeave={() => store.set({ hoverPin: null })} className="grid w-full grid-cols-[34px_minmax(0,1fr)_minmax(0,1fr)_64px] items-center gap-x-2 px-2 py-[5px] text-left text-[13px] hover:bg-white/5 cursor-pointer">
                <span className="font-mono text-muted">{/^\d+$/.test(num) ? num : '·'}</span>
                <span className="truncate text-ink/90">{pinName(id)}</span>
                <span className="flex items-center gap-1.5 truncate font-mono text-[11px]" style={{ color: netColor(net) }}><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: netColor(net) }} />{net ?? 'nc'}</span>
                <span className="text-right font-mono text-[11px] tabular-nums text-ink/85">{net ? r.v.toFixed(2) + ' V' : ''}</span>
              </button>
            )
          })}
        </div>
      </div>
    </>
  )
}
function PinCard({ id }: { id: string }) {
  const [c] = [COMP[id.split('.')[0]]]
  const net = NET_OF[id]
  const r = reading(id)
  const members = net ? NET_BY[net].pins.filter((p) => p !== id) : []
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div>
          <button onClick={() => focusComp(c.ref)} className="font-mono text-[13px] text-accent hover:underline cursor-pointer">{c.ref} · {c.value}</button>
          <h2 className="text-[19px] font-semibold leading-tight">{/^\d+$/.test(id.split('.')[1]) ? `Pin ${id.split('.')[1]}: ` : ''}{pinName(id)}</h2>
        </div>
        <button aria-label="Close" onClick={() => store.set({ selPin: null })} className="grid h-8 w-8 place-items-center rounded-[4px] text-muted hover:bg-white/8 hover:text-ink cursor-pointer"><X size={16} /></button>
      </div>
      {net && (
        <div className="rounded-[4px] border px-3 py-2" style={{ borderColor: netColor(net) + '66', background: netColor(net) + '12' }}>
          <div className="flex items-baseline justify-between"><span className="font-mono text-[13px] font-semibold" style={{ color: netColor(net) }}>{net}</span><span className="font-mono text-[13px] tabular-nums">{r.v.toFixed(3)} V{r.live ? ' live' : ''}</span></div>
          <div className="mt-0.5 flex justify-between text-[11px] text-muted"><span>{NET_BY[net].cls === 'gnd' ? 'Ground' : NET_INFO[NET_BY[net].cls as keyof typeof NET_INFO].name}</span><span className="font-mono">{fmtI(r.i)}</span></div>
          <p className="mt-1.5 text-[13px] leading-snug text-ink/85">{r.note}</p>
        </div>
      )}
      <div>
        <div className="mb-1 h-sec">{net === 'GND' ? `Also on ground (${members.length})` : `Connected to (${members.length})`}</div>
        <div className="flex max-h-[220px] flex-col overflow-y-auto scroll-thin rounded-[4px] border border-line">
          {members.map((p) => (
            <button key={p} onClick={() => focusPin(p)} onMouseEnter={() => store.set({ hoverPin: p })} onMouseLeave={() => store.set({ hoverPin: null })} className="flex items-center gap-2 px-2.5 py-1.5 text-left text-[13px] hover:bg-white/5 cursor-pointer">
              <Crosshair size={12} className="text-muted" /><span className="w-14 font-mono text-accent">{p.replace('U7.', 'Nano ')}</span><span className="truncate text-ink/85">{pinName(p)}</span><span className="ml-auto truncate text-[11px] text-muted">{COMP[p.split('.')[0]].value}</span>
            </button>
          ))}
        </div>
      </div>
      <Meter suggested={[id, ...members.slice(0, 3)]} />
    </>
  )
}

/** zoom controls and a live scale bar */
export function ZoomHud() {
  const [scale, setScale] = useState({ px: 80, label: '1 cm' })
  useEffect(() => {
    const id = setInterval(() => {
      const d = camApi.distance(), fov = (camApi.fov() * Math.PI) / 180
      const cmPerPx = (2 * d * Math.tan(fov / 2)) / window.innerHeight
      const steps = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10]
      const target = cmPerPx * 55
      const L = steps.find((s) => s >= target) ?? 10
      setScale({ px: L / cmPerPx, label: L < 1 ? `${Math.round(L * 10)} mm` : `${L} cm` })
    }, 200)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="flex items-center gap-2 border-l border-line pl-3">
      <div className="flex flex-col items-start gap-1 px-1">
        <div className="h-[6px] border-x-2 border-b-2 border-ink/80" style={{ width: Math.max(16, Math.min(90, scale.px)) }} />
        <span className="font-mono text-[11px] text-muted">{scale.label}</span>
      </div>
      <div className="flex gap-1">
        <button aria-label="Zoom in" onClick={() => camApi.dolly(0.45)} className="grid h-8 w-8 place-items-center rounded-[4px] border border-line hover:bg-white/10 cursor-pointer"><Plus size={15} /></button>
        <button aria-label="Zoom out" onClick={() => camApi.dolly(-0.8)} className="grid h-8 w-8 place-items-center rounded-[4px] border border-line hover:bg-white/10 cursor-pointer"><Minus size={15} /></button>
        <button aria-label="Fit whole unit" onClick={() => store.get().mode === 'inspect' ? store.goInspect() : store.step(0)} className="grid h-8 w-8 place-items-center rounded-[4px] border border-line hover:bg-white/10 cursor-pointer"><Maximize2 size={14} /></button>
      </div>
    </div>
  )
}

/** where you are: unit › part › component › pin */
export function Breadcrumb() {
  const selPin = useStore((s) => s.selPin)
  const selComp = useStore((s) => s.selComp)
  const selected = useStore((s) => s.selected)
  const mode = useStore((s) => s.mode)
  if (mode !== 'inspect') return null
  const crumbs: { t: string; on?: () => void }[] = [{ t: 'FM-1', on: () => { store.set({ selComp: null, selPin: null, selected: null }); store.goInspect() } }]
  if (selComp) { crumbs.push({ t: 'Mainboard', on: () => store.set({ selComp: null, selPin: null }) }); crumbs.push({ t: `${selComp} ${COMP[selComp].value}`, on: () => focusComp(selComp) }) }
  else if (selected && PART[selected]) crumbs.push({ t: PART[selected].name })
  if (selPin) crumbs.push({ t: `${/^\d+$/.test(selPin.split('.')[1]) ? 'pin ' + selPin.split('.')[1] + ' ' : ''}${pinName(selPin)}` })
  return (
    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="pointer-events-auto panel flex items-center gap-1 px-2.5 py-1.5 text-[13px]">
      {crumbs.map((c, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight size={13} className="text-muted" />}
          {c.on ? <button onClick={c.on} className="text-muted hover:text-ink cursor-pointer">{c.t}</button> : <span className="text-ink">{c.t}</span>}
        </span>
      ))}
    </motion.div>
  )
}

/** floating card next to the cursor while hovering a pin */
export function PinTooltip() {
  useTick(90)
  const hoverPin = useStore((s) => s.hoverPin)
  if (!hoverPin) return null
  const [x, y] = store.pointer
  if (!x && !y) return null
  const r = reading(hoverPin)
  const col = netColor(r.net === 'not connected' ? undefined : r.net)
  return (
    <div className="pointer-events-none fixed z-50 panel px-2.5 py-1.5 text-[13px]" style={{ left: x + 16, top: y + 14 }}>
      <div className="font-medium text-ink">{hoverPin.replace('U7.', 'Nano ')} · {pinName(hoverPin)}</div>
      <div className="flex items-center gap-2 font-mono text-[11px]"><span style={{ color: col }}>{r.net}</span><span className="text-ink/90">{r.v.toFixed(3)} V</span></div>
    </div>
  )
}
