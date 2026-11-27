import { useSyncExternalStore } from 'react'
import { RNG, makeParams, Sim, SENSOR } from './core'

type Row = { liters: number; ir_scatter: number; ir_trans: number; p1: number; p2: number; flow: number; temp: number; extra: string; scatter_rsd: number }
type Truth = { true_turb_ntu: number; true_removal_particle: number; captured_load: number; bypass_frac: number; bubble: boolean; state: string; true_flow: number }
export type Cycle = { b: Row; a: Row; tb: Truth; ta: Truth }
export type SimEvent = { L: number; text: string; bad?: boolean }

export const SPEEDS = [
  { v: 0, t: 'Pause', dur: Infinity },
  { v: 0.5, t: 'Slow', dur: 8 },
  { v: 1, t: '1×', dur: 4 },
  { v: 4, t: '4×', dur: 1 },
  { v: 15, t: '15×', dur: 0.27 },
] as const
export const MODES = [
  { v: 'natural', t: 'Natural aging' },
  { v: 'clog', t: 'Fast clogging' },
  { v: 'bypass', t: 'Bypass at a random liter' },
  { v: 'oring', t: 'O-ring cut at a random liter' },
  { v: 'kaolin_pulse', t: 'Kaolin pulse at a random liter' },
]

/** everything the simulate mode needs; scene reads it every frame, UI subscribes to version bumps */
export const SIM = {
  sim: null as any,
  seed: 1,
  mode: 'natural',
  speed: 2, // index into SPEEDS
  hist: [] as Cycle[],
  events: [] as SimEvent[],
  seen: 0,
  done: false,
  truth: false,
  vis: {
    flow: 1.9, f: 0, leakKind: null as null | 'bypass' | 'oring', eta: 0.97, fines: 0.4, turbIn: 1.2, cake: 0,
    pulseUntil: 0, cloud: 0, outClosed: false,
    salt: null as null | { t0: number; hits: number[]; n: number },
    ping: null as null | { t0: number; base1: number; base2: number; res: number },
  },
  test: null as null | 'salt' | 'ping',
  clock: 0,
  /** snaps[i] = full run state after i cycles (before any action taken at that point) */
  snaps: [] as Snap[],
  /** user actions, newest last, for undo */
  actions: [] as { label: string; L: number; at: number; snap: Snap }[],
}
type Snap = { sim: any; events: SimEvent[]; seen: number; done: boolean }
function take(): Snap { return { sim: SIM.sim.snapshot(), events: SIM.events.slice(), seen: SIM.seen, done: SIM.done } }
function put(sn: Snap) {
  SIM.sim.restore(sn.sim)
  SIM.events = sn.events.slice()
  SIM.seen = sn.seen
  SIM.done = sn.done
}
/** rebuild what the scene shows from the run state (used after undo or rewind) */
function syncVis() {
  const v = SIM.vis, sim = SIM.sim, last = SIM.hist[SIM.hist.length - 1]
  v.leakKind = sim.leakOn() ? (/bypass/.test(sim.p.leak_kind) ? 'bypass' : 'oring') : null
  const rb = sim.R_b
  const st = sim.state(21) // no random draws; keep R_b so the next real step sets it
  sim.R_b = rb
  v.eta = st.eta; v.fines = st.fines; v.f = st.f
  if (last) {
    v.turbIn = last.tb.true_turb_ntu
    v.cake = Math.min(1, last.ta.captured_load / 900) ** 0.7
    v.flow = last.a.flow
  } else Object.assign(v, { cake: 0, flow: sim.p.q_clean })
  if (sim.pulseOn()) v.pulseUntil = SIM.clock + 3
  else { v.pulseUntil = 0; v.cloud = 0 }
}
let version = 0
const subs = new Set<() => void>()
export function notify() { version++; subs.forEach((f) => f()) }
export function useSim<T>(sel: () => T): T {
  useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => version, () => version)
  return sel()
}

function log(text: string, bad = false) {
  SIM.events.unshift({ L: SIM.sim ? Math.round(SIM.sim.Vm) : 0, text, bad })
  if (SIM.events.length > 40) SIM.events.length = 40
}

export function newRun(seed = SIM.seed + 1, mode = SIM.mode) {
  SIM.seed = seed
  SIM.mode = mode
  const rng = new RNG(seed), ids = new RNG(seed + 4242)
  const p = makeParams(rng, mode, 'aging')
  SIM.sim = new Sim(p, SENSOR, rng, 'aging', Date.now(), ids.uuid(), ids.uuid(), true)
  SIM.hist = []
  SIM.seen = 0
  SIM.done = false
  Object.assign(SIM.vis, { f: 0, leakKind: null, eta: p.eta0, fines: p.fines0, flow: p.q_clean, cake: 0, pulseUntil: 0, salt: null, ping: null, outClosed: false })
  SIM.test = null
  SIM.actions = []
  log(`New cartridge: ${MODES.find((m) => m.v === mode)?.t.toLowerCase()}, seed ${seed}.`)
  SIM.snaps = [take()]
  notify()
}

/** advance one measurement cycle of the simulator and update what the scene shows */
export function stepSim(): Cycle | null {
  const sim = SIM.sim
  if (!sim || sim.done) return null
  const c = sim.step()
  const cyc: Cycle = { b: c.rows[0], a: c.rows[1], tb: c.truths[0], ta: c.truths[1] }
  SIM.hist.push(cyc)
  const v = SIM.vis
  v.f = c.st.f
  v.eta = c.st.eta
  v.fines = c.st.fines
  v.flow = c.Q
  v.turbIn = c.truths[0].true_turb_ntu
  v.cake = Math.min(1, c.truths[1].captured_load / 900) ** 0.7
  if (sim.pulseOn()) v.pulseUntil = Math.max(v.pulseUntil, SIM.clock + 3)
  else v.pulseUntil = Math.min(v.pulseUntil, SIM.clock + 1)
  for (const e of sim.events.slice(SIM.seen)) {
    const d = JSON.parse(e.detail)
    if (e.type === 'caused_failure') {
      if (/bypass/.test(d.what)) v.leakKind = 'bypass'
      else if (/O-ring/.test(d.what)) v.leakKind = 'oring'
      else if (/kaolin/.test(d.what)) { v.pulseUntil = SIM.clock + 6; v.cloud = 1 }
      log(`${d.what} at ${d.liters} L`, true)
    } else if (e.type === 'repaired') log(`${d.what[0].toUpperCase()}${d.what.slice(1)} at ${d.liters} L.`)
    else if (/stopped/.test(d.what)) log('Flow fell below 30% of start: the cartridge is clogged.', true)
  }
  SIM.seen = sim.events.length
  if (sim.done) { SIM.done = true; log(`Run finished at ${sim.Vm.toFixed(0)} L (${((100 * sim.Vm) / 380).toFixed(0)}% of rated).`) }
  SIM.snaps[SIM.hist.length] = take()
  return cyc
}

export function runToEnd() {
  while (SIM.sim && !SIM.sim.done) stepSim()
  notify()
}

const NAMES = { bypass: 'Open bypass valve', oring: 'Cut the O-ring', pulse: 'Kaolin pulse' }
function record(label: string) { SIM.actions.push({ label, L: Math.round(SIM.sim.Vm), at: SIM.hist.length, snap: take() }) }
export function inject(kind: 'bypass' | 'oring' | 'pulse') {
  if (!SIM.sim || SIM.sim.done) { log('Start a new cartridge first.'); notify(); return }
  const before = take()
  if (!SIM.sim.inject(kind)) return
  SIM.actions.push({ label: NAMES[kind], L: Math.round(SIM.sim.Vm), at: SIM.hist.length, snap: before })
  if (kind === 'bypass' || kind === 'oring') SIM.vis.leakKind = kind
  if (kind === 'pulse') { SIM.vis.pulseUntil = SIM.clock + 6; SIM.vis.cloud = 1 }
  notify()
}

export function saltPulse() {
  SIM.vis.salt = { t0: SIM.clock, hits: [], n: 140 }
  SIM.test = 'salt'
  log('Salt pulse injected at the inlet septum.')
  notify()
}
export function pingTest() {
  if (SIM.vis.ping && SIM.clock - SIM.vis.ping.t0 < 6) return
  const a = SIM.hist[SIM.hist.length - 1]?.a
  SIM.vis.ping = { t0: SIM.clock, base1: a ? a.p1 : 52, base2: a ? a.p2 : 46, res: a ? a.p1 - a.p2 : 5 }
  SIM.vis.outClosed = true
  SIM.test = 'ping'
  log('Ping test: outlet valve snapped shut for 1.5 s.')
  notify()
}
/** visual model of the ping transient (psi): rings while closed, relaxes after */
export function pingP(t: number): [number, number] {
  const pg = SIM.vis.ping
  if (!pg) return [0, 0]
  const tc = 1.5, dr = 0.6 + pg.res / 12, w = 2 * Math.PI * (2.2 - SIM.vis.cake * 0.8), sup = 55
  const k = t < tc ? 1 : Math.exp(-(t - tc) * 2.5)
  const ring = t < tc ? Math.exp(-dr * t) * Math.sin(w * t) : 0
  return [pg.base1 + (sup - pg.base1) * (1 - Math.exp(-6 * t)) * k + 3 * ring, pg.base2 + (sup - pg.base2) * (1 - Math.exp(-4 * t)) * k + 6 * ring]
}

export const pct = (a: number, b: number, bg: number) => 100 * (1 - (a - bg) / Math.max(b - bg, 1))
export const STRAY = SENSOR.stray

/** reverse a failure in place: close the bypass, fit a new O-ring, or stop the kaolin dose */
export function repair(kind: 'leak' | 'pulse') {
  if (!SIM.sim || SIM.sim.done) return
  const wasBypass = SIM.vis.leakKind === 'bypass'
  record(kind === 'pulse' ? 'Stop kaolin' : wasBypass ? 'Close bypass valve' : 'Replace the O-ring')
  if (!SIM.sim.repair(kind)) { SIM.actions.pop(); return }
  SIM.seen = SIM.sim.events.length
  const d = JSON.parse(SIM.sim.events[SIM.sim.events.length - 1].detail)
  log(`${d.what[0].toUpperCase()}${d.what.slice(1)} at ${d.liters} L.`)
  syncVis()
  notify()
}
export const pulseActive = () => !!SIM.sim?.pulseOn()

/** undo the last thing you did (break, repair): the run goes back to just before it */
export function undo() {
  const a = SIM.actions.pop()
  if (!a) return
  SIM.hist.length = a.at
  SIM.snaps.length = a.at + 1
  put(a.snap)
  SIM.snaps[a.at] = a.snap
  syncVis()
  log(`Undid "${a.label}" (back to ${a.L} L).`)
  notify()
}

/** jump back to the state after cycle i; actions after that point are dropped */
export function rewindTo(i: number) {
  i = Math.max(0, Math.min(SIM.hist.length, Math.round(i)))
  if (i === SIM.hist.length || !SIM.snaps[i]) return
  SIM.hist.length = i
  SIM.snaps.length = i + 1
  SIM.actions = SIM.actions.filter((a) => a.at < i)
  put(SIM.snaps[i])
  syncVis()
  log(`Rewound to ${Math.round(SIM.sim.Vm)} L.`)
  notify()
}
