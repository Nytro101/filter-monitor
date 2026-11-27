import { anim, store } from '../store'

/**
 * Lumped electrical model of the FM-1 board, updated every frame from the measurement cycle.
 * Values are design targets from the master plan and datasheet typicals, not measurements.
 */
export type Reading = { v: number; i: number; label: string; note: string; ac?: boolean }

export const E = {
  t: 0,
  vin: 12, vbus: 11.7, v5: 5, v33: 3.3, v33a: 3.29, vref: 1.65,
  i12: 0, i5: 0, i33: 0,
  vb: 0, va: 0, ping: 0, pump: 0,
  iCoil: 0.25,
  fly: { vb: 0, va: 0, ping: 0 },
  led: 0, iLed: 0, iBase: 0,
  ipd1: 0, ipd2: 0, iref: 0, vt: 1.65, vs: 1.65, vr: 1.65, vf: 1.65,
  i2c: 0, sdaBit: 1, sclBit: 1,
  wifi: 0, flowPulse: 0, ow: 0,
  p1: 52, p2: 46,
  uv: 0, bar: 0.03,
  iNano12: 0, iBuck: 0,
}
const prev = { vb: 0, va: 0, ping: 0 }

const RF = { trans: 2200, scatter: 1e6, ref: 10000, fluor: 1e7 }

export function updateModel(dt: number) {
  const s = store.get()
  E.t += dt
  const ph = anim.cycle
  const on = s.flow && !s.pitcher
  E.vb = anim.vb > 0.5 ? 1 : 0
  E.va = anim.va > 0.5 ? 1 : 0
  E.ping = on && s.mode === 'circuit' && s.cstep === 2 && ph > 9.3 && ph < 9.8 ? 1 : 0
  E.pump = s.pitcher ? 1 : 0
  // flyback: when a coil turns off its current decays through the diode (about 5 ms; stretched so it can be seen)
  for (const k of ['vb', 'va', 'ping'] as const) {
    if (prev[k] === 1 && E[k] === 0) E.fly[k] = 1
    E.fly[k] = Math.max(0, E.fly[k] - dt / 0.9)
    prev[k] = E[k]
  }
  // LED driver: 3.3 V, Vf about 1.45 V at 860 nm, Vce(sat) about 0.1 V, R1 = 68 ohm
  E.led = anim.beam > 0.5 ? 1 : 0
  E.iLed = E.led ? (3.3 - 1.45 - 0.1) / 68 : 0
  E.iBase = E.led ? (3.3 - 0.72) / 1000 : 0
  // photodiodes (BPW34): transmission about 120 uA at 27 mA LED; scatter tracks turbidity
  const before = anim.side === 0
  const turb = before ? 1.2 : 0.05
  E.ipd1 = E.led ? 120e-6 * (before ? 0.985 : 0.999) : 0
  E.ipd2 = E.led ? (0.04e-6 + 0.38e-6 * turb) : 0
  E.iref = E.led ? 80e-6 : 0
  E.vt = E.vref + E.ipd1 * RF.trans
  E.vs = E.vref + E.ipd2 * RF.scatter
  E.vr = E.vref + E.iref * RF.ref
  E.uv = anim.uv > 0.5 ? 1 : 0
  E.vf = E.vref + (E.uv ? (before ? 0.09e-6 : 0.035e-6) * RF.fluor : 0)
  // I2C traffic while the ADCs are read (during and just after each beam window)
  E.i2c = anim.beam > 0.1 || E.uv ? 1 : 0
  const bit = Math.floor(E.t * 40)
  E.sclBit = E.i2c ? bit % 2 : 1
  E.sdaBit = E.i2c ? ((bit * 7919) >> 3) % 2 : 1
  // WiFi upload burst after each cycle
  E.wifi = ph > 9.2 && ph < 9.7 ? 1 : 0
  E.flowPulse = on ? (Math.floor(E.t * 9) % 2) : 0
  E.ow = ph > 4.5 && ph < 4.9 ? 1 : 0
  E.p1 = 52 + Math.sin(E.t * 0.7) * 0.4
  E.p2 = 46 + Math.sin(E.t * 0.7 + 0.4) * 0.35
  E.bar = 0.03
  // rails: Nano runs from the 12 V bus on VIN (6 to 21 V) and supplies 3.3 V; the LM2596 makes 5 V for the 5 V parts
  E.i33 = 0.002 + E.iLed + 0.0005
  const iNano33 = 0.07 + E.wifi * 0.26 + E.i33
  E.iNano12 = (iNano33 * 3.3) / (11.7 * 0.85)
  E.i5 = 0.012 + 0.01 + E.bar + E.uv * 0.02
  const iValves = (E.vb + E.va + E.ping) * E.iCoil + E.pump * 0.2
  E.iBuck = (E.i5 * 5) / (11.7 * 0.84)
  E.i12 = iValves + E.iBuck + E.iNano12
  E.vin = 12.05 - E.i12 * 0.1
  E.vbus = E.vin - (0.28 + E.i12 * 0.08) - E.i12 * 0.02
  E.v5 = 5.01 - E.i5 * 0.04
  E.v33 = 3.3 - E.i33 * 0.05
  E.v33a = E.v33 - E.i33 * 0.02
  E.vref = E.v33a / 2
}

/** drain voltage of a valve MOSFET: high when off, near 0 when on, clamped spike during flyback */
function drain(k: 'vb' | 'va' | 'ping') {
  if (E[k]) return 0.025 * E.iCoil
  if (E.fly[k] > 0) return E.vbus + 0.4 * E.fly[k] + 0.05
  return E.vbus
}

const bitV = (b: number) => b * E.v33
/** live voltage on a named net */
export function netV(net: string): { v: number; live?: boolean } {
  switch (net) {
    case 'VIN_RAW': return { v: E.vin }
    case 'VIN_F': return { v: E.vin - E.i12 * 0.02 }
    case '+12V': return { v: E.vbus }
    case 'SW': return { v: E.v5 * 1.02, live: true }
    case '+5V': return { v: E.v5 }
    case '+3V3': return { v: E.v33 }
    case '+3V3A': return { v: E.v33a }
    case 'VREF': case 'PD1': case 'PD2': case 'PDREF': case 'PDFL': return { v: E.vref }
    case 'SDA': return { v: bitV(E.sdaBit), live: true }
    case 'SCL': return { v: bitV(E.sclBit), live: true }
    case 'LED_K': return { v: E.led ? 0.1 + E.iLed * 68 : 3.3 - 1.2 }
    case 'LED_C': return { v: E.led ? 0.1 : 3.3 - 1.2 }
    case 'LED_EN': return { v: E.led ? E.v33 : 0 }
    case 'LED_B': return { v: E.led ? 0.72 : 0 }
    case 'TIA_T': return { v: E.vt }
    case 'TIA_S': return { v: E.vs }
    case 'TIA_R': return { v: E.vr }
    case 'TIA_F': return { v: E.vf }
    case 'G_VB_D': case 'G_VB': return { v: E.vb ? E.v33 : 0 }
    case 'G_VA_D': case 'G_VA': return { v: E.va ? E.v33 : 0 }
    case 'G_PG_D': case 'G_PG': return { v: E.ping ? E.v33 : 0 }
    case 'VB_COIL': return { v: drain('vb') }
    case 'VA_COIL': return { v: drain('va') }
    case 'PG_COIL': return { v: drain('ping') }
    case 'P1_RAW': return { v: 0.5 + (4 * E.p1) / 100 }
    case 'P1_DIV': return { v: ((0.5 + (4 * E.p1) / 100) * 2) / 3 }
    case 'P2_RAW': return { v: 0.5 + (4 * E.p2) / 100 }
    case 'P2_DIV': return { v: ((0.5 + (4 * E.p2) / 100) * 2) / 3 }
    case 'FLOW_RAW': return { v: E.flowPulse * 5, live: true }
    case 'FLOW': return { v: (E.flowPulse * 5 * 2) / 3, live: true }
    case 'OW': return { v: E.ow ? (Math.floor(E.t * 30) % 2) * 3.3 : 3.3, live: true }
    case 'COND_DA': return { v: Math.sin(E.t * 60) > 0 ? 3.3 : 0, live: true }
    case 'COND_DB': return { v: Math.sin(E.t * 60) > 0 ? 0 : 3.3, live: true }
    case 'COND_A': return { v: 1.65 + Math.sin(E.t * 60) * 0.25, live: true }
    case 'COND_B': return { v: 1.65 - Math.sin(E.t * 60) * 0.25, live: true }
    case 'LEAK': return { v: 3.3 }
    case 'BAR_EN': return { v: E.v33 }
    case 'UV_EN': return { v: E.uv ? E.v33 : 0 }
    case 'PUMP_EN': return { v: E.pump ? E.v33 : 0 }
    case 'BAR_K': return { v: 0.9 }
    case 'UV_K': return { v: E.uv ? 0.9 : E.v5 - 1.6 }
    case 'PUMP_K': return { v: E.pump ? 0.9 : E.vbus }
    case 'GND': return { v: 0 }
  }
  return { v: 0 }
}
/** representative current carried by a named net (A) */
export function netI(net: string): number {
  switch (net) {
    case 'VIN_RAW': case 'VIN_F': case '+12V': return E.i12
    case 'SW': return E.iBuck * 2.3
    case '+5V': return E.i5
    case '+3V3': return E.i33 + 0.07 + E.wifi * 0.26
    case '+3V3A': return 0.0015
    case 'VREF': return 0.00008
    case 'SDA': case 'SCL': return E.i2c ? 0.0007 : 0
    case 'LED_K': case 'LED_C': return E.iLed
    case 'LED_EN': case 'LED_B': return E.iBase
    case 'PD1': return E.ipd1
    case 'PD2': return E.ipd2
    case 'PDREF': return E.iref
    case 'PDFL': return E.uv ? 6e-8 : 0
    case 'TIA_T': case 'TIA_S': case 'TIA_R': case 'TIA_F': return 1e-6
    case 'VB_COIL': return (E.vb + E.fly.vb) * E.iCoil
    case 'VA_COIL': return (E.va + E.fly.va) * E.iCoil
    case 'PG_COIL': return (E.ping + E.fly.ping) * E.iCoil
    case 'P1_RAW': case 'P1_DIV': case 'P2_RAW': case 'P2_DIV': return 6e-5
    case 'FLOW_RAW': case 'FLOW': return E.flowPulse * 0.0002
    case 'OW': return E.ow * 0.0007
    case 'COND_DA': case 'COND_DB': case 'COND_A': case 'COND_B': return 0.0002
    case 'BAR_K': case 'BAR_EN': return net === 'BAR_K' ? E.bar : 0.0003
    case 'UV_K': return E.uv * 0.02
    case 'PUMP_K': return E.pump * 0.2
  }
  return 0
}
const NOTES: Record<string, () => string> = {
  '+12V': () => `Valves ${fmtI((E.vb + E.va + E.ping) * E.iCoil)}, buck input ${fmtI(E.iBuck)}, Nano ${fmtI(E.iNano12)}.`,
  SW: () => 'Switches 0 to 12 V at 150 kHz. A meter shows the average; a scope shows the square wave.',
  '+5V': () => 'Transducers, flow meter, light bar and UV LED. The Nano no longer hangs on this rail.',
  TIA_T: () => `VREF + ${fmtI(E.ipd1)} × 2.2 kΩ.`,
  TIA_S: () => `VREF + ${fmtI(E.ipd2)} × 1 MΩ. Higher for before water.`,
  LED_K: () => `IR LED current ${fmtI(E.iLed)} through R1 when D6 is high.`,
  VB_COIL: () => (E.fly.vb > 0 ? 'Flyback: current circulating through D3, drain clamped one diode above 12 V.' : E.vb ? 'Q2 on: coil current to ground, valve open.' : 'Q2 off: drain sits at 12 V through the coil.'),
  VA_COIL: () => (E.fly.va > 0 ? 'Flyback through D4.' : E.va ? 'Q3 on: valve open.' : 'Q3 off.'),
  P1_DIV: () => `P1 ${E.p1.toFixed(1)} psi → ${(0.5 + (4 * E.p1) / 100).toFixed(2)} V, scaled by 20k/(10k+20k).`,
  P2_DIV: () => `P2 ${E.p2.toFixed(1)} psi. Also sampled at kHz on Nano A1 for the ping test.`,
  FLOW: () => '5 V pulses cut to 3.3 V by R19/R20 so the ESP32 pin is safe.',
}
export function netNote(net: string, what: string) { return NOTES[net] ? NOTES[net]() : what }

export function fmtV(v: number) { return `${v.toFixed(Math.abs(v) >= 10 ? 2 : 3)} V` }
export function fmtI(i: number) {
  const a = Math.abs(i)
  if (a >= 0.1) return `${i.toFixed(3)} A`
  if (a >= 1e-3) return `${(i * 1000).toFixed(1)} mA`
  if (a >= 1e-6) return `${(i * 1e6).toFixed(1)} µA`
  if (a > 0) return `${(i * 1e9).toFixed(0)} nA`
  return '0 A'
}
