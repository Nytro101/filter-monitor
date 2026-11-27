import { useSyncExternalStore } from 'react'
import { STAGES } from './data/stages'
import { CSTEPS } from './data/circuit'

export type State = {
  stage: number
  selected: string | null
  hovered: string | null
  explode: number
  lid: boolean
  xray: boolean
  labels: boolean
  flow: boolean
  isef: boolean
  pitcher: boolean
  mode: 'teardown' | 'circuit' | 'inspect' | 'simulate'
  selComp: string | null
  selPin: string | null
  hoverPin: string | null
  cstep: number
  probe: string | null
  slow: boolean
  leftOpen: boolean
  rightOpen: boolean
  diagram: boolean
}

function fromStage(i: number, prev?: State): State {
  const s = STAGES[i]
  return {
    stage: i,
    selected: null,
    hovered: prev?.hovered ?? null,
    explode: s.explode,
    lid: s.lid,
    xray: s.xray,
    labels: prev?.labels ?? true,
    flow: s.flow ?? prev?.flow ?? true,
    isef: s.isef ?? prev?.isef ?? false,
    pitcher: s.pitcher ?? false,
    mode: 'teardown',
    selComp: null,
    selPin: null,
    hoverPin: null,
    cstep: prev?.cstep ?? 0,
    probe: null,
    slow: prev?.slow ?? false,
    leftOpen: prev?.leftOpen ?? false,
    rightOpen: prev?.rightOpen ?? false,
    diagram: prev?.diagram ?? false,
  }
}

let state: State = fromStage(0)
const subs = new Set<() => void>()

export const store = {
  get: () => state,
  pointer: [0, 0] as [number, number],
  set(patch: Partial<State>) {
    state = { ...state, ...patch }
    subs.forEach((f) => f())
  },
  goStage(i: number) {
    const n = Math.max(0, Math.min(STAGES.length - 1, i))
    state = fromStage(n, state)
    subs.forEach((f) => f())
  },
  goCircuit(i: number) {
    const n = Math.max(0, Math.min(CSTEPS.length - 1, i))
    state = { ...state, mode: 'circuit', cstep: n, selected: null, selPin: null, explode: 0.35, lid: false, xray: true, flow: true, probe: CSTEPS[n].probes[0] ?? null }
    subs.forEach((f) => f())
  },
  goInspect() {
    state = { ...state, mode: 'inspect', selected: null, explode: Math.max(state.explode, 2), lid: false, xray: true, flow: true, labels: true }
    subs.forEach((f) => f())
  },
  goSimulate() {
    state = { ...state, mode: 'simulate', selected: null, selComp: null, selPin: null, explode: 0, lid: false, xray: true, flow: true, pitcher: false, labels: true }
    subs.forEach((f) => f())
  },
  step(d: number) {
    if (state.mode === 'simulate' || state.mode === 'inspect') return
    if (state.mode === 'circuit') store.goCircuit(state.cstep + d)
    else store.goStage(state.stage + d)
  },
  subscribe(f: () => void) {
    subs.add(f)
    return () => subs.delete(f)
  },
}

export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(store.subscribe, () => sel(state), () => sel(state))
}

/** values animated every frame by the scene (read in useFrame, never in render) */
export const anim = {
  explode: STAGES[0].explode,
  lid: 1,
  time: 0,
  cycle: 0,
  vb: 0,
  va: 0,
  beam: 0,
  uv: 0,
  scatter: 0,
  side: 0 as 0 | 1,
  pitcherK: 0,
}
