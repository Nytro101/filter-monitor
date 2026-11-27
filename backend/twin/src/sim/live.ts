/**
 * Live mode: drive the Simulate scene from the API (the same Worker that serves this page)
 * instead of the simulator. Real readings fill SIM.hist, so the panel, charts and timeline work
 * unchanged; the scene values in SIM.vis are estimated from what the sensors measured.
 * Nothing here knows the truth: in live mode "Show the truth" is off.
 */
import { SIM, notify, type Cycle, type SimEvent } from './sim'
import { SENSOR } from './core'

const API = '' // same origin
const POLL_MS = 10_000
const RATED = 380

export type LiveHousehold = { id: string; name: string; is_demo: number }
export type LiveCartridge = { id: string; model: string; status: string; is_simulated: number; rated_l: number; installed_at: string }
type Reading = { cartridge_id: string; ts: string; side: 'before' | 'after'; liters: number; ir_trans: number | null; ir_scatter: number | null;
  scatter_rsd: number | null; p1: number | null; p2: number | null; flow: number | null; temp: number | null; extra: string | null; created_at?: string }
type EventRow = { cartridge_id: string; ts: string; type: string; detail: string }

export const LIVE = {
  on: false,
  status: 'off' as 'off' | 'loading' | 'live' | 'error',
  error: '',
  households: [] as LiveHousehold[],
  hid: null as string | null,
  carts: [] as LiveCartridge[],
  cid: null as string | null,
  updated: null as Date | null,
  simulatedData: false,
}

let code = ''
try { code = sessionStorage.getItem('fm_code') ?? '' } catch { /* blocked */ }
async function get<T>(path: string): Promise<T> {
  const r = await fetch(API + path, { headers: code ? { 'x-access-code': code } : {} })
  if (!r.ok) throw new Error(`${r.status}`)
  return r.json()
}

// ---------------------------------------------------------------- simulator stand-in
// The scene and panels read SIM.sim (liters so far, done flag). In live mode a small stand-in replaces it;
// the real simulator run is kept aside and comes back when live mode is switched off.
let saved: null | { sim: any; hist: Cycle[]; events: SimEvent[]; done: boolean; seen: number; snaps: any[]; actions: any[]; vis: any; truth: boolean } = null
const stub = {
  Vm: 0, done: true, events: [] as unknown[], R_b: 0,
  p: { q_clean: 1.9, leak_kind: null, eta0: 0.97, fines0: 0.4 },
  pulseOn: () => false, leakOn: () => false, inject: () => false, repair: () => false, step: () => null,
  snapshot: () => null, restore: () => {}, state: () => ({ eta: SIM.vis.eta, fines: SIM.vis.fines, f: SIM.vis.f }),
}

// ---------------------------------------------------------------- readings to cycles
const num = (v: number | null | undefined, d = 0) => (v == null || Number.isNaN(v) ? d : v)
const noTruth = { true_turb_ntu: NaN, true_removal_particle: NaN, captured_load: 0, bypass_frac: 0, bubble: false, state: 'unknown', true_flow: NaN }
function row(r: Reading) {
  return { liters: r.liters, ir_scatter: num(r.ir_scatter), ir_trans: num(r.ir_trans), p1: num(r.p1), p2: num(r.p2), flow: num(r.flow),
    temp: num(r.temp, 20), extra: r.extra ?? '{}', scatter_rsd: num(r.scatter_rsd) }
}
let raw: Reading[] = []
let events: EventRow[] = []
function cycles(): Cycle[] {
  const by = new Map<string, { b?: Reading; a?: Reading; L: number }>()
  for (const r of raw) {
    const k = r.liters.toFixed(3)
    const o = by.get(k) ?? { L: r.liters }
    if (r.side === 'before') o.b = r; else o.a = r
    by.set(k, o)
  }
  return [...by.values()].filter((o) => o.b && o.a).sort((x, y) => x.L - y.L)
    .map((o) => ({ b: row(o.b!), a: row(o.a!), tb: { ...noTruth }, ta: { ...noTruth } }) as Cycle)
}

/** turn measurements into what the scene draws; every number here is an estimate from sensor data */
function apply() {
  const H = cycles()
  SIM.hist = H
  SIM.snaps = []
  SIM.actions = []
  const v = SIM.vis, last = H[H.length - 1], first = H[0]
  stub.Vm = last ? last.a.liters : 0
  if (last) {
    const stray = SENSOR.stray
    const removal = Math.max(0, Math.min(0.995, 1 - (last.a.ir_scatter - stray) / Math.max(1, last.b.ir_scatter - stray)))
    const dp = last.a.p1 - last.a.p2, dp0 = Math.max(0.5, first.a.p1 - first.a.p2)
    v.flow = last.a.flow || 1.9
    v.eta = removal
    v.f = Math.min(1.2, stub.Vm / RATED)
    v.turbIn = Math.max(0, (last.b.ir_scatter - stray) / SENSOR.G_scat)
    v.cake = Math.min(1, Math.max(0, (dp / dp0 - 1) / 2.5)) ** 0.7 // cake estimated from the rise in pressure drop
    v.fines = 0.4 * (1 - removal) + 0.1
  } else Object.assign(v, { flow: 1.9, eta: 0.97, f: 0, cake: 0, turbIn: 1 })
  // logged experiment actions (caused failures) are real information, so the scene shows them
  v.leakKind = null
  v.pulseUntil = 0
  for (const e of events) {
    if (e.type !== 'caused_failure') continue
    let d: any = {}
    try { d = JSON.parse(e.detail) } catch { /* ignore */ }
    const what = String(d.what ?? '')
    if (/bypass/i.test(what)) v.leakKind = 'bypass'
    else if (/o-ring/i.test(what)) v.leakKind = 'oring'
    else if (/kaolin/i.test(what) && typeof d.liters === 'number' && stub.Vm - d.liters < 15) { v.pulseUntil = SIM.clock + 1e6; v.cloud = 1 }
  }
  SIM.events = events.slice().reverse().slice(0, 40).map((e) => {
    let d: any = {}
    try { d = JSON.parse(e.detail) } catch { /* ignore */ }
    const L = Math.round(typeof d.liters === 'number' ? d.liters : stub.Vm)
    const text = e.type === 'alert' ? `Alert from ${d.detector ?? 'the change detector'}` :
      e.type === 'caused_failure' ? `Caused failure: ${d.what ?? 'logged'}` : `${e.type[0].toUpperCase()}${e.type.slice(1)}${d.what ? `: ${d.what}` : ''}`
    return { L, text, bad: e.type === 'alert' || e.type === 'caused_failure' }
  })
  SIM.seen = 0
  SIM.done = true
  LIVE.updated = new Date()
  notify()
}

// ---------------------------------------------------------------- loading and polling
let since: string | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let token = 0

export async function chooseHousehold(hid: string, cid?: string | null) {
  LIVE.hid = hid
  const d = await get<{ cartridges: LiveCartridge[]; server_time: string }>(`/api/households/${hid}`)
  LIVE.carts = d.cartridges
  const pick = (cid && d.cartridges.find((c) => c.id === cid)) || d.cartridges.find((c) => c.status === 'active') || d.cartridges[d.cartridges.length - 1]
  await chooseCartridge(pick?.id ?? null)
}

export async function chooseCartridge(cid: string | null) {
  const my = ++token
  clearTimeout(timer)
  LIVE.cid = cid
  LIVE.status = 'loading'
  notify()
  if (!cid) { raw = []; events = []; apply(); LIVE.status = 'live'; notify(); return }
  try {
    const hd = await get<{ server_time: string }>(`/api/households/${LIVE.hid}`)
    const [r, e] = await Promise.all([get<Reading[]>(`/api/cartridges/${cid}/readings?limit=5000`), get<EventRow[]>(`/api/cartridges/${cid}/events`)])
    if (my !== token) return
    raw = r; events = e; since = hd.server_time
    LIVE.simulatedData = !!LIVE.carts.find((c) => c.id === cid)?.is_simulated
    apply()
    LIVE.status = 'live'; LIVE.error = ''
    notify()
    timer = setTimeout(() => poll(my), POLL_MS)
  } catch (err) {
    if (my !== token) return
    LIVE.status = 'error'; LIVE.error = (err as Error).message; notify()
  }
}

async function poll(my: number) {
  if (my !== token || !LIVE.on || !LIVE.hid || !since) return
  try {
    const u = await get<{ server_time: string; readings: Reading[]; events: EventRow[] }>(`/api/households/${LIVE.hid}/updates?since=${encodeURIComponent(since)}`)
    if (my !== token) return
    since = u.server_time
    const mine = u.readings.filter((x) => x.cartridge_id === LIVE.cid)
    const ev = u.events.filter((x) => x.cartridge_id === LIVE.cid)
    if (mine.length || ev.length) { raw = raw.concat(mine); events = events.concat(ev); apply() }
    LIVE.status = 'live'; LIVE.updated = new Date(); notify()
  } catch { LIVE.status = 'error'; notify() }
  timer = setTimeout(() => poll(my), POLL_MS)
}

export async function goLive(opts: { hid?: string | null; cid?: string | null } = {}) {
  if (!LIVE.on) {
    saved = { sim: SIM.sim, hist: SIM.hist, events: SIM.events, done: SIM.done, seen: SIM.seen, snaps: SIM.snaps, actions: SIM.actions, vis: { ...SIM.vis }, truth: SIM.truth }
    SIM.sim = stub
    SIM.truth = false
    SIM.hist = []
    LIVE.on = true
  }
  LIVE.status = 'loading'
  notify()
  try {
    LIVE.households = await get<LiveHousehold[]>('/api/households')
    const hid = (opts.hid && LIVE.households.find((h) => h.id === opts.hid)?.id) || LIVE.hid || LIVE.households[0]?.id
    if (!hid) { LIVE.status = 'error'; LIVE.error = 'no households'; notify(); return }
    await chooseHousehold(hid, opts.cid)
  } catch (err) { LIVE.status = 'error'; LIVE.error = (err as Error).message; notify() }
}

export function leaveLive() {
  if (!LIVE.on) return
  token++
  clearTimeout(timer)
  LIVE.on = false
  LIVE.status = 'off'
  if (saved) {
    Object.assign(SIM, { sim: saved.sim, hist: saved.hist, events: saved.events, done: saved.done, seen: saved.seen, snaps: saved.snaps, actions: saved.actions, truth: saved.truth })
    Object.assign(SIM.vis, saved.vis)
    saved = null
  }
  notify()
}

/** a link from the dashboard: /twin/?live=<cartridge id>&hh=<household id> */
export function liveFromUrl(): { hid: string | null; cid: string | null } | null {
  const q = new URLSearchParams(location.search)
  if (!q.has('live')) return null
  return { hid: q.get('hh'), cid: q.get('live') || null }
}
