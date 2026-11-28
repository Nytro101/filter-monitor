/* =====================================================================
   SIMULATION ENGINE  (pure logic, no DOM, no three.js)
   Datasheet values: SFH 4550 (Ie 710–2800 mW/sr @100 mA, Vf 1.5 V typ,
   IF max 100 mA, TCI −0.5 %/K), BPW34 (0.62 A/W @850 nm, 7.5 mm²,
   70 pF @0 V, 25 pF @3 V), MCP6072 (GBW 1.2 MHz, RRIO, Vos ±150 µV),
   ADS1115 (GAIN_ONE ±4.096 V → 125 µV/count, 128 SPS default).
   ===================================================================== */
const PH = {
  RESP: 0.60,                 // A/W, BPW34 at 860 nm
  CORE: 0.01243,              // effective solid angle (sr) of the ±3° Gaussian core
  SKIRT: 0.0166,              // effective solid angle of the wide skirt (3 % of axial)
  PD_AREA: 7.5e-6,            // m²
  K_NTU: 0.0012,              // 1/cm per NTU (formazin-like attenuation, model value)
  C_WATER: 0.045,             // 1/cm, water absorption near 860 nm
  GLASS: 0.92,                // two glass walls, Fresnel loss
  CAP_LED: { jig: 0.75, holder: 0.9 },
  CAP_T: { jig: 0.30, holder: 0.35 },
  STRAY: { jig: 5e-6, holder: 1.5e-6 },
  SCAT_GEOM: 0.3 * 0.05 * 0.031,  // viewed length (cm) × phase fn @90° (1/sr) × solid angle (sr)
  AMB_BASE: [0, 1e-6, 5e-6, 60e-6],
  FLICK: [0, 0.3, 0.3, 0],
  SHIELD: { open: 1, jig: 0.01, holder: 0.0025, tape: 0.0008 },
  ADC_LSB: 0.000125,
  VOL: 0.012, VOH_DROP: 0.025,
  DARK: 0.5e-9,
  GBW: 1.2e6,
  CIN: 50e-12                 // BPW34 at 1.65 V reverse (~35 pF) + op-amp input + wiring
};
const ROOMS = ['Dark room', 'Dim lamp', 'Office lighting', 'Window daylight'];
const SAMPLES = [
  ['empty', 'Empty slot (no cuvette)', 0],
  ['di', 'Distilled water', 0.1],
  ['tap', 'Clear tap water', 0.6],
  ['f2', 'Slightly hazy', 3],
  ['f10', 'Hazy', 12],
  ['cloudy', 'Cloudy', 60],
  ['milky', 'Milky', 250],
  ['very', 'Very turbid', 900]
];
const TARGETS = [
  ['none', 'Nothing (air)'],
  ['clear', 'Vial of clear water'],
  ['milky', 'Vial of milky water'],
  ['card', 'White card in the beam']
];
const RF_A_OPTS = [[10000, '10 kΩ (guide)'], [4700, '4.7 kΩ'], [2200, '2.2 kΩ + 10 pF'], [1000, '1 kΩ + 47 pF']];
const RF_B_OPTS = [[100000, '100 kΩ (guide)'], [1000000, '1 MΩ']];
const RLED_OPTS = [[68, '68 Ω (guide)'], [100, '100 Ω'], [150, '150 Ω'], [330, '330 Ω']];
const IE_OPTS = [[710, 'Low bin 710'], [1100, 'Typical 1100'], [2800, 'High bin 2800']];

const FAULTS = {
  none: { name: 'No fault', minStep: 0 },
  split: { name: 'Power rails split in the middle', minStep: 2,
    sym: 'LED never lights. VREF reads 0 V. A0 and A1 sit near 0 V. The ADC still answers.',
    why: 'Many 830-hole boards break each power rail between columns 30 and 31 (look for a gap in the red/blue line). The Nano feeds the left half; R1, the op-amp and VREF hang off the right half and the far rails.',
    fix: 'Continuity-test column 1 to column 63 on every rail. Add a short jumper across each break.' },
  i2c: { name: 'SDA and SCL swapped', minStep: 3,
    sym: 'Serial prints “ADC NOT FOUND” every boot. Everything analog still measures correctly with the meter.',
    why: 'I²C needs A4→SDA and A5→SCL. Swapped lines give no ACK at 0x48.',
    fix: 'Move the wires: Nano A4 (column 10) to ADC SDA (column 25), Nano A5 (column 11) to ADC SCL (column 24).' },
  gpio: { name: 'Pin numbering set to “By GPIO number”', minStep: 4,
    sym: 'Serial alternates IR ON / IR OFF but the LED never lights and R1 always reads 0 V.',
    why: 'With Tools > Pin Numbering set to legacy GPIO mode, the number 6 means ESP32-S3 GPIO6, which is header pin D3. D6 (GPIO9) never changes.',
    fix: 'Set Tools > Pin Numbering to “By Arduino pin (default)”, or write D6 in the code instead of 6.' },
  qflip: { name: 'Transistor turned around (E and C swapped)', minStep: 4,
    sym: 'LED current about 4 mA instead of about 27 mA. Signals are weak and drift.',
    why: 'A bipolar transistor run backwards has a gain near 1–2, so 2.6 mA of base current gives only a few mA of LED current.',
    fix: 'Flat face toward you, legs down: E-B-C from left to right for the onsemi PN2222A. Collector goes to the LED cathode.' },
  nor1: { name: '68 Ω LED resistor left out', minStep: 4,
    sym: 'Transistor too hot to touch within seconds. LED current far above its 100 mA rating. Rail sags.',
    why: 'Without R1 only the transistor limits current (β × 2.6 mA ≈ 390 mA). The transistor then drops over 1 V at that current.',
    fix: 'Unplug now. Replace R1 (68 Ω, blue-gray-black-gold-brown). Check the LED with the meter before reusing it.' },
  oprev: { name: 'Op-amp adapter inserted rotated 180°', minStep: 6,
    sym: 'Rail drops to about 3.0 V, the adapter gets hot, outputs are random.',
    why: 'Rotated 180°, pin 4 (VSS) lands on 3.3 V and pin 8 (VDD) on ground. Current flows through the input protection diodes.',
    fix: 'Unplug immediately. Pin-1 dot goes to the front-left hole (e40). The chip may be damaged; test with a known circuit before trusting it.' },
  pdrev: { name: 'Transmission photodiode reversed', minStep: 7,
    sym: 'A0 stuck near 0 V whether the LED is on or off.',
    why: 'Reversed, the diode is forward-biased by VREF (1.65 V). The op-amp drives its output to the low rail trying to sink that current.',
    fix: 'Cathode to op-amp pin 2, anode to ground. Confirm the anode with the meter test from the orientation step.' },
  norf: { name: 'Transmission feedback resistor missing', minStep: 7,
    sym: 'A0 pinned near 3.3 V with the LED on or off.',
    why: 'With no feedback path the op-amp runs open loop. Any photocurrent drives the output to the high rail.',
    fix: 'Put R6 between op-amp pin 1 and pin 2 (holes c40 and c41).' }
};

/* ---------- helpers */
function gauss() { let u = 0, v = 0; while (u === 0) u = Math.random(); while (v === 0) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function effStep(S) { return S.step === 0 ? 12 : S.step; }
function geomMode(S) {
  const s = effStep(S);
  if (s === 7) return 'benchT';
  if (s === 8) return 'benchS';
  if (s === 9 || s === 10) return 'jig';
  if (s >= 11) return 'holder';
  return 'none';
}
function shieldKey(S) {
  if (S.shieldOverride && S.shieldOverride !== 'auto') return S.shieldOverride;
  const m = geomMode(S);
  if (m === 'jig') return 'jig';
  if (m === 'holder') return S.tape ? 'tape' : 'holder';
  return 'open';
}
function sampleNTU(S) { return S.sampleKey === 'empty' ? 0 : S.ntu; }
function ledVf(I) { return I <= 0 ? 0 : 1.2 + 0.04 * Math.log(Math.max(I, 1e-6) / 1e-3) + 1.5 * I; }
function cfOf(rf) { return rf === 2200 ? 57e-12 : rf === 1000 ? 94e-12 : 47e-12; }
function cfMin(rf) { return Math.sqrt(PH.CIN / (2 * Math.PI * rf * PH.GBW)); }

function solveLed(S, v33, on) {
  const out = { I: 0, Vf: 0, Vce: 0, Ib: 0, R: S.fault === 'nor1' ? 0.4 : S.rLed, on: false };
  if (!on || v33 < 1.5) return out;
  const Ib = Math.max(0, (v33 - 0.72) / 1000 - 0.72 / 100000);
  const beta = S.fault === 'qflip' ? 1.5 : 150;
  const R = out.R;
  let I = 0.02;
  for (let k = 0; k < 60; k++) {
    const Isat = (v33 - ledVf(I) - 0.08) / R;
    const n = Math.max(0, Math.min(Isat, beta * Ib));
    I = 0.5 * I + 0.5 * n;
  }
  out.I = I; out.Vf = ledVf(I); out.Ib = Ib; out.on = true;
  out.Vce = Math.max(0.05, v33 - out.Vf - I * R);
  return out;
}

/* ---------- full electrical + optical state at time t (s) */
function compute(S, t = 0) {
  const s = effStep(S), f = S.fault;
  const r = { s, mode: geomMode(S), shield: shieldKey(S) };
  r.built = { nano: s >= 2, adc: s >= 3, led: s >= 4, opa: s >= 6, chA: s >= 7, chB: s >= 8, cell: s >= 9 };
  const usb = S.usb && r.built.nano;
  const rightOK = f !== 'split';
  r.ledCmd = !!(S.ledOn && usb && r.built.led && f !== 'gpio');
  let v33 = usb ? 3.300 : 0;
  const led = solveLed(S, v33, r.ledCmd && rightOK);
  if (v33 > 0) v33 -= 0.015 * led.I + (f === 'oprev' && r.built.opa ? 0.26 : 0);
  r.v33 = v33; r.led = led;
  r.vFar = r.built.nano && rightOK ? v33 : 0;
  r.vR1 = led.I * led.R;
  r.pR1 = led.I * led.I * led.R;
  r.pLed = led.I * led.Vf;
  r.pQ = led.Vce * led.I + led.Ib * 0.72;
  r.tQ = r.pQ * 200;  // TO-92 ≈ 200 K/W
  r.qHot = r.tQ > 35;
  r.ledOver = led.I > 0.1;

  // optics
  const thermal = 1 - 0.005 * (S.ledHeat || 0);
  const ie0 = (S.ieBin / 1000) * (led.I / 0.1) * thermal;     // W/sr on axis
  const core = ie0 * PH.CORE;                                  // W in core beam
  r.ie0 = ie0; r.core = core;
  const ntu = sampleNTU(S);
  const cuv = S.sampleKey !== 'empty';
  const c = cuv ? PH.C_WATER + PH.K_NTU * ntu : 0;
  r.ntu = ntu; r.atten = c;
  let ipA = 0, ipB = 0, T = 1;
  const ie = th => ie0 * (0.97 * Math.exp(-Math.LN2 * (th / 3) ** 2) + 0.03 * Math.exp(-Math.LN2 * (th / 20) ** 2));
  if (r.mode === 'benchT' || r.mode === 'benchS') {
    const d = Math.max(5, S.benchDist) / 1000;
    let P = Math.min(ie(Math.abs(S.benchAngle)) * PH.PD_AREA / (d * d), 0.9 * core);
    if (r.mode === 'benchS') {
      const tg = S.target;
      const tf = tg === 'none' ? 1 : tg === 'clear' ? 0.85 * Math.exp(-0.045 * 1.2) : tg === 'milky' ? 0.85 * Math.exp(-(0.045 + PH.K_NTU * 300) * 1.2) : 0;
      P *= tf;
      const pin = core * 0.92;
      const geom = 0.54 * 0.05 * 0.052;
      const frac = tg === 'none' ? 1e-8 : tg === 'clear' ? 3e-6 : tg === 'milky' ? PH.K_NTU * 300 * geom * Math.exp(-(0.045 + PH.K_NTU * 300) * 1.2) : 0.0094;
      ipB = PH.RESP * pin * frac;
    }
    ipA = PH.RESP * P;
  } else if (r.mode === 'jig' || r.mode === 'holder') {
    const pin = core * PH.CAP_LED[r.mode];
    T = cuv ? PH.GLASS * Math.exp(-c * 1.0) : 1;
    ipA = PH.RESP * pin * T * PH.CAP_T[r.mode] * (S.jit ? S.jit.t : 1);
    const stray = PH.STRAY[r.mode] * (cuv ? 1 : 0.3);
    const frac = cuv ? PH.K_NTU * ntu * PH.SCAT_GEOM * Math.exp(-c * 1.1) : 0;
    ipB = PH.RESP * pin * (frac + stray) * (S.jit ? S.jit.s : 1);
  }
  r.T = T; r.ipA = ipA; r.ipB = ipB;

  // ambient light
  const sh = PH.SHIELD[r.shield];
  const amb = PH.AMB_BASE[S.room] * sh;
  const fl = 1 + PH.FLICK[S.room] * 0.07 * Math.cos(2 * Math.PI * 120 * t);
  r.ambA = amb * (r.mode === 'benchT' || r.mode === 'benchS' ? 0.7 : 1) * fl;
  r.ambB = amb * fl;

  // op-amp and reference
  r.opaPowered = r.built.opa && r.vFar > 1.7 && f !== 'oprev';
  r.opaHot = r.built.opa && f === 'oprev' && usb;
  r.vref = r.built.opa && r.vFar > 0 && f !== 'oprev' ? r.vFar / 2 * 1.002 : (r.built.opa && f === 'oprev' && usb ? 0.9 : 0);
  r.vdd8 = r.built.opa ? r.vFar : 0;
  const vmax = Math.max(0, v33 - PH.VOH_DROP), vmin = PH.VOL;
  r.vmax = vmax;
  r.rfA = S.rfA; r.rfB = S.rfB;
  const out = (built, iTot, rf, rev, nofb) => {
    if (!built) return null;
    if (!usb) return 0;
    if (f === 'oprev') return 0.35 + Math.random() * 0.5;
    if (!r.opaPowered) return 0;
    if (rev) return vmin;
    if (nofb) return iTot > 2e-9 ? vmax : r.vref;
    return clamp(r.vref + iTot * rf + 0.00008, vmin, vmax);
  };
  r.iA = ipA + r.ambA + PH.DARK;
  r.iB = ipB + r.ambB + PH.DARK;
  r.outA = out(r.built.chA, r.iA, S.rfA, f === 'pdrev', f === 'norf');
  r.outB = out(r.built.chB, r.iB, S.rfB, false, false);
  r.clipA = r.outA !== null && usb && r.opaPowered && (r.outA >= vmax - 0.003 || r.outA <= vmin + 0.003);
  r.clipB = r.outB !== null && usb && r.opaPowered && (r.outB >= vmax - 0.003 || r.outB <= vmin + 0.003);
  r.adcFound = usb && r.built.adc && f !== 'i2c';
  r.headA = vmax - r.vref; r.headB = vmax - r.vref;
  return r;
}

/* ---------- ADC read model */
const FLOAT = { w0: 1800, w1: 2600 };
function adcRead(S, ch, t) {
  const r = compute(S, t);
  if (!r.adcFound) return 0;
  let v = ch === 0 ? r.outA : ch === 1 ? r.outB : null;
  if (v === null || v === undefined) {
    const k = ch === 0 ? 'w0' : 'w1';
    FLOAT[k] = clamp(FLOAT[k] + gauss() * 45, 150, 5200);
    return Math.round(FLOAT[k] + gauss() * 20);
  }
  v = clamp(v, -0.3, r.v33 + 0.3);
  return clamp(Math.round(v / PH.ADC_LSB + gauss() * 0.8), -32768, 32767);
}
function adcFound(S) { return compute(S, 0).adcFound; }

/* ---------- firmware (Arduino sketches as generators; yield = ms of delay) */
function* fwAvg(io, ch) {
  let tot = 0;
  for (let i = 0; i < 24; i++) { tot += io.read(ch); yield 8.9; yield 3; }
  return Math.trunc(tot / 24);
}
const PROGS = {
  adc: function* (io) {
    yield 1000;
    if (!io.begin()) { io.print('ADC NOT FOUND', 'err'); for (;;) yield 3.6e6; }
    io.print('ADC FOUND');
    for (;;) { const raw = io.read(0); yield 8.9; io.print('A0 raw: ' + raw); yield 500; }
  },
  blink: function* (io) {
    for (;;) { io.led(true); io.print('IR ON'); yield 2000; io.led(false); io.print('IR OFF'); yield 2000; }
  },
  bench: function* (io) {
    io.led(false);
    yield 300;
    if (!io.begin()) { io.print('ADC NOT FOUND', 'err'); for (;;) yield 3.6e6; }
    for (;;) {
      for (const on of [false, true]) {
        io.led(on); yield 80;
        const a0 = io.read(0); yield 8.9;
        const a1 = io.read(1); yield 8.9;
        io.print(`LED ${on ? 'ON  ' : 'OFF '} A0 ${(a0 * PH.ADC_LSB).toFixed(3)} V  A1 ${(a1 * PH.ADC_LSB).toFixed(3)} V`);
        io.sample(a0, a1);
      }
      io.led(false); yield 400;
    }
  },
  csv: function* (io) {
    io.led(false);
    if (!io.begin()) { io.print('ADC NOT FOUND', 'err'); for (;;) yield 3.6e6; }
    io.print('ms,trans_off,trans_on,trans_delta,scatter_off,scatter_on,scatter_delta');
    for (;;) {
      io.led(false); yield 80;
      const tOff = yield* fwAvg(io, 0);
      const sOff = yield* fwAvg(io, 1);
      io.led(true); yield 80;
      const tOn = yield* fwAvg(io, 0);
      const sOn = yield* fwAvg(io, 1);
      io.led(false);
      const tD = tOn - tOff, sD = sOn - sOff;
      io.print(`${Math.round(io.now())},${tOff},${tOn},${tD},${sOff},${sOn},${sD}`);
      io.line({ ms: Math.round(io.now()), tOff, tOn, tD, sOff, sOn, sD });
      yield 500;
    }
  }
};
const PROG_NAMES = { none: 'No sketch running', adc: 'Step 2 ADC test', blink: 'Step 3 IR blink test', bench: 'Bench test sketch (A0 + A1, LED off/on)', csv: 'Step 10 integrated firmware (CSV)' };

class Runner {
  constructor(S, name, hooks) { this.S = S; this.name = name; this.hooks = hooks || {}; this.reset(); }
  reset() {
    this.vt = 0; this.wake = 0; this.S.ledOn = false;
    const p = PROGS[this.name];
    const R = this;
    this.gen = p ? p({
      now: () => R.wake,
      led: on => { R.S.ledOn = on; },
      begin: () => adcFound(R.S),
      read: ch => { if (R.hooks.read) R.hooks.read(ch); return adcRead(R.S, ch, (R.wake + 4) / 1000); },
      print: (l, cls) => R.hooks.print && R.hooks.print(l, cls),
      line: o => R.hooks.line && R.hooks.line(o),
      sample: (a, b) => R.hooks.sample && R.hooks.sample(a, b)
    }) : null;
  }
  advance(dt) {
    if (!this.gen) return;
    this.vt += dt;
    let g = 0;
    while (this.gen && this.wake <= this.vt && g++ < 40000) {
      const res = this.gen.next();
      if (res.done) { this.gen = null; break; }
      const d = res.value || 0;
      const r = this.S.ledOn ? compute(this.S, 0) : null;
      const target = r ? 13 * (r.led.I / 0.027) : 0;
      this.S.ledHeat = target + ((this.S.ledHeat || 0) - target) * Math.exp(-d / 6000);
      this.wake += d;
    }
  }
}

/* run a sketch offline on a copy of the state and collect lines */
function runOffline(S, prog, n, maxMs = 240000) {
  const C = { ...S, jit: { ...(S.jit || { t: 1, s: 1 }) }, usb: true };
  const lines = [], prints = [], samples = [];
  const R = new Runner(C, prog, { line: o => lines.push(o), print: l => prints.push(l), sample: (a, b) => samples.push([a, b]) });
  let t = 0;
  while (t < maxMs && (prog === 'csv' ? lines.length : samples.length) < n && R.gen) { R.advance(50); t += 50; }
  return { lines, prints, samples, state: C };
}
function stats(a) {
  const n = a.length; if (!n) return { n: 0, mean: 0, sd: 0, cv: 0, min: 0, max: 0 };
  const mean = a.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(a.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, n - 1));
  return { n, mean, sd, cv: mean ? Math.abs(sd / mean) : 0, min: Math.min(...a), max: Math.max(...a) };
}
function reseat(S) {
  const m = geomMode(S);
  const sdT = m === 'holder' ? 0.012 : m === 'jig' ? 0.06 : 0;
  const sdS = m === 'holder' ? 0.04 : m === 'jig' ? 0.18 : 0;
  S.jit = { t: clamp(1 + gauss() * sdT, 0.7, 1.3), s: clamp(1 + gauss() * sdS, 0.4, 1.8) };
}
