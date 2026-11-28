/* =====================================================================
   BUILD DATA: breadboard map, nets, wires, parts, BOM, code
   Breadboard: 830 tie points, columns 1–63, rows a–e (front) and f–j (back).
   Front rails: inner = +3.3 V (red), outer = GND (blue).
   Back rails:  inner = GND (blue), outer = +3.3 V (red).
   ===================================================================== */
const PITCH = 2.54, BB_TOP = 8.5;
const ROWZ = { a: 13.97, b: 11.43, c: 8.89, d: 6.35, e: 3.81, f: -3.81, g: -6.35, h: -8.89, i: -11.43, j: -13.97 };
const RAILZ = { 'N+': 20.32, 'N-': 22.86, 'F-': -20.32, 'F+': -22.86 };
const colX = c => (c - 32) * PITCH;
function holeXYZ(id) {
  let m = /^([a-j])(\d+)$/.exec(id);
  if (m) return [colX(+m[2]), BB_TOP, ROWZ[m[1]]];
  m = /^([NF][+-])(\d+)$/.exec(id);
  if (m) return [colX(+m[2]), BB_TOP, RAILZ[m[1]]];
  throw new Error('bad hole ' + id);
}
const railName = id => ({ 'N+': 'front + rail', 'N-': 'front − rail', 'F-': 'back − rail', 'F+': 'back + rail' })[id.slice(0, 2)];
function holeLabel(id) { return /^[NF]/.test(id) ? `${railName(id)} col ${id.slice(2)}` : id; }

const LAYERS = {
  power: { name: '3.3 V', color: '#d7372f', on: true },
  gnd: { name: 'Ground', color: '#2b2f34', on: true },
  i2c: { name: 'I²C', color: '#2f6fd6', on: true },
  led: { name: 'LED drive', color: '#ec7a17', on: true },
  vref: { name: 'VREF', color: '#8b5bd1', on: true },
  analog: { name: 'Analog out', color: '#c9c9c0', on: true },
  sensor: { name: 'Photodiode leads', color: '#2e9d57', on: true }
};
const NETS = {
  '3V3': { name: '+3.3 V', color: '#d7372f', layer: 'power' },
  GND: { name: 'Ground', color: '#2b2f34', layer: 'gnd' },
  SDA: { name: 'I²C SDA', color: '#2f6fd6', layer: 'i2c' },
  SCL: { name: 'I²C SCL', color: '#e5b81a', layer: 'i2c' },
  D6: { name: 'D6 → R2 (LED control)', color: '#ec7a17', layer: 'led' },
  BASE: { name: 'Q1 base', color: '#ec7a17', layer: 'led' },
  LEDA: { name: 'R1 → LED anode', color: '#e85a92', layer: 'led' },
  COLL: { name: 'Q1 collector → LED cathode', color: '#8a5a2b', layer: 'led' },
  VREF: { name: 'VREF ≈ 1.65 V', color: '#8b5bd1', layer: 'vref' },
  OUTA: { name: 'Op-amp pin 1 → ADC A0', color: '#ecebe4', layer: 'analog' },
  OUTB: { name: 'Op-amp pin 7 → ADC A1', color: '#9aa3ad', layer: 'analog' },
  INA: { name: 'PD1 cathode → op-amp pin 2', color: '#2e9d57', layer: 'sensor' },
  INB: { name: 'PD2 cathode → op-amp pin 6', color: '#14a3a3', layer: 'sensor' },
  PDG: { name: 'Photodiode anodes → ground', color: '#2b2f34', layer: 'sensor' }
};

/* Jumper wires: [id, from, to, net, step, purpose] */
const WIRES = [
  ['J1', 'a4', 'N+4', '3V3', 2, 'Nano 3V3 pin to the front + rail'],
  ['J2', 'a16', 'N-16', 'GND', 2, 'Nano GND pin to the front − rail'],
  ['J3', 'N+62', 'F+62', '3V3', 2, 'Bridge front + rail to back + rail'],
  ['J4', 'N-63', 'F-63', 'GND', 2, 'Bridge front − rail to back − rail'],
  ['J5', 'b22', 'N+22', '3V3', 3, 'ADC VDD to + rail'],
  ['J6', 'a23', 'N-23', 'GND', 3, 'ADC GND to − rail'],
  ['J7', 'b10', 'b25', 'SDA', 3, 'Nano A4 (SDA) to ADC SDA'],
  ['J8', 'a11', 'a24', 'SCL', 3, 'Nano A5 (SCL) to ADC SCL'],
  ['J9', 'i9', 'a52', 'D6', 4, 'Nano D6 to R2 (1 kΩ)'],
  ['J10', 'a55', 'N-55', 'GND', 4, 'Q1 emitter to ground'],
  ['J11', 'i40', 'F+39', '3V3', 6, 'Op-amp pin 8 (VDD) to + rail'],
  ['J12', 'a43', 'N-44', 'GND', 6, 'Op-amp pin 4 (VSS) to ground'],
  ['J13', 'j48', 'F-49', 'GND', 6, 'VREF divider bottom to ground'],
  ['J14', 'g47', 'g43', 'VREF', 6, 'VREF to op-amp pin 5 (+IN B)'],
  ['J15', 'f47', 'd42', 'VREF', 6, 'VREF to op-amp pin 3 (+IN A)'],
  ['J16', 'a40', 'a28', 'OUTA', 7, 'Op-amp pin 1 (OUT A) to ADC A0'],
  ['J17', 'i41', 'b29', 'OUTB', 8, 'Op-amp pin 7 (OUT B) to ADC A1'],
  ['J18', 'f54', 'N+58', '3V3', 11, 'INA219 VCC to + rail (optional)'],
  ['J19', 'f55', 'N-61', 'GND', 11, 'INA219 GND to − rail (optional)'],
  ['J20', 'f56', 'b24', 'SCL', 11, 'INA219 SCL to the shared SCL strip (optional)'],
  ['J21', 'f57', 'a25', 'SDA', 11, 'INA219 SDA to the shared SDA strip (optional)']
];
/* fault variants */
const WIRES_FAULT = [
  ['J7x', 'b10', 'b24', 'SDA', 3, 'Fault: SDA landed on the SCL strip'],
  ['J8x', 'a11', 'a25', 'SCL', 3, 'Fault: SCL landed on the SDA strip'],
  ['JR1', 'N+59', 'a59', 'LEDA', 4, 'Fault: jumper where R1 should be']
];

/* Header pin maps */
const NANO_FRONT = ['D13', '3V3', 'B0', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'VBUS', 'B1', 'GND', 'VIN']; // row d, cols 3–17
const NANO_BACK = ['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND', 'RST', 'RX', 'TX'];   // row h, cols 3–17
const ADS_PINS = ['VDD', 'GND', 'SCL', 'SDA', 'ADDR', 'ALRT', 'A0', 'A1', 'A2', 'A3']; // row c, cols 22–31
const INA_PINS = ['VCC', 'GND', 'SCL', 'SDA', 'VIN−', 'VIN+']; // row h, cols 54–59

/* Parts: geometry is built in scene.js; this is the build sheet data */
const INFO = {
  BB: { name: 'Breadboard', short: 'Breadboard', kind: 'board', step: 2,
    buy: 'Full-size 830-point breadboard (from the breadboard + jumper kit)',
    role: 'Holds the circuit. Each numbered column a–e is one connected strip, f–j is another; the long rails carry 3.3 V and ground.',
    specs: ['Columns 1–63, rows a–j', 'Front rails: + inner, − outer', 'Back rails: − inner, + outer', 'Check rails for a mid-board break'], pins: null },
  U1: { name: 'Arduino Nano ESP32', short: 'Nano ESP32', kind: 'board', step: 2,
    buy: 'Arduino Nano ESP32 with headers (ABX00083 / ABX00092)', ds: 'https://docs.arduino.cc/resources/pinouts/ABX00083-full-pinout.pdf',
    role: 'Switches the IR LED, talks to the ADC over I²C, and streams readings over USB.',
    specs: ['ESP32-S3 (u-blox NORA-W106 module)', '3.3 V logic. Never drive a GPIO with 5 V', 'A4 = SDA, A5 = SCL (default Wire pins)', 'D6 = ESP32-S3 GPIO9', 'Default pin numbering: “By Arduino pin”'],
    pins: [['3V3', 'd4 → J1 → front + rail'], ['GND', 'd16 → J2 → front − rail'], ['A4 / SDA', 'd10 → J7 → ADC SDA'], ['A5 / SCL', 'd11 → J8 → ADC SCL'], ['D6', 'h9 → J9 → R2 → Q1 base']],
    orient: 'Straddle the center gap with the USB-C port toward column 1. Front header (3V3, A0–A7, GND) in row d, back header (D2–D12) in row h.' },
  U2: { name: 'ADS1115 16-bit ADC', short: 'ADS1115', kind: 'board', step: 3,
    buy: 'Adafruit ADS1115 breakout (#1085)', ds: 'https://learn.adafruit.com/adafruit-4-channel-adc-breakouts/pinouts',
    role: 'Digitizes both amplifier outputs. At GAIN_ONE one count is 125 µV.',
    specs: ['I²C address 0x48 (ADDR pulled to GND on the board)', 'Runs from 3.3 V so SDA/SCL pull-ups stay at 3.3 V', '128 samples/s by default (≈8 ms per reading)', 'Inputs must stay between GND and VDD'],
    pins: [['VDD', 'c22 → J5 → + rail'], ['GND', 'c23 → J6 → − rail'], ['SCL', 'c24 → J8 → Nano A5'], ['SDA', 'c25 → J7 → Nano A4'], ['ADDR', 'c26, leave open (0x48)'], ['ALRT', 'c27, not used'], ['A0', 'c28 ← J16 ← op-amp pin 1'], ['A1', 'c29 ← J17 ← op-amp pin 7'], ['A2, A3', 'c30, c31, not used']],
    orient: 'Header in row c, columns 22–31. The board lies over rows d–g; use holes a and b for wires.' },
  U3: { name: 'MCP6072 dual op-amp on SOIC-8 adapter', short: 'MCP6072', kind: 'ic', step: 5,
    buy: 'Microchip MCP6072-E/SN + SOIC-8 to DIP-8 adapter', ds: 'https://ww1.microchip.com/downloads/aemDocuments/documents/MSLD/ProductDocuments/DataSheets/MCP6071-Family-Data-Sheet-DS20002142C.pdf',
    role: 'Two transimpedance amplifiers: each turns a photodiode current into a voltage, Vout = VREF + I × Rf.',
    specs: ['Supply 1.8–6.0 V, 110 µA per amplifier', 'GBW 1.2 MHz, rail-to-rail in and out', 'Offset ±150 µV max, bias ≈1 pA', 'Pins 1/2/3 = amp A, 5/6/7 = amp B, 8 = VDD, 4 = VSS'],
    pins: [['1 OUT A', 'e40 → J16 → ADC A0'], ['2 −IN A', 'e41 ← PD1 cathode, R6 + C3 to pin 1'], ['3 +IN A', 'e42 ← J15 ← VREF'], ['4 VSS', 'e43 → J12 → ground'], ['5 +IN B', 'f43 ← J14 ← VREF'], ['6 −IN B', 'f42 ← PD2 cathode, R7 + C4 to pin 7'], ['7 OUT B', 'f41 → J17 → ADC A1'], ['8 VDD', 'f40 → J11 → + rail, C1 to ground']],
    orient: 'Pin-1 dot on the chip matches pin 1 on the adapter. On the breadboard, pin 1 goes in e40 (front-left).' },
  U4: { name: 'INA219 current monitor (optional)', short: 'INA219', kind: 'board', step: 11,
    buy: 'Adafruit INA219 breakout (#904)', ds: 'https://learn.adafruit.com/adafruit-ina219-current-sensor-breakout',
    role: 'Optional diagnostic. Measures the LED branch current later. Shares the I²C bus at address 0x40.',
    specs: ['I²C 0x40 (no clash with ADS1115 at 0x48)', '0.1 Ω shunt between VIN+ and VIN−', 'Leave VIN+/VIN− open until you insert it in series with the LED supply'],
    pins: [['VCC', 'h54 → J18 → + rail'], ['GND', 'h55 → J19 → − rail'], ['SCL', 'h56 → J20 → SCL strip (col 24)'], ['SDA', 'h57 → J21 → SDA strip (col 25)'], ['VIN−, VIN+', 'h58, h59: not connected yet']] },
  Q1: { name: 'PN2222A NPN transistor', short: 'PN2222A', kind: 'npn', step: 4,
    buy: 'onsemi PN2222ATA (TO-92)', ds: 'https://www.onsemi.com/download/data-sheet/pdf/pn2222a-d.pdf',
    role: 'Low-side switch for the IR LED. D6 drives the base through 1 kΩ; the collector sinks the LED current.',
    specs: ['E-B-C with the flat face toward you, legs down', 'Base current ≈ (3.3 − 0.7) / 1 kΩ ≈ 2.6 mA', 'Saturated at ≈27 mA collector current', 'TO-92 thermal resistance ≈ 200 °C/W'],
    pins: [['E (emitter)', 'e55 → J10 → ground'], ['B (base)', 'e56 ← R2 1 kΩ, R3 100 kΩ to emitter'], ['C (collector)', 'e57 → LED cathode wire (a57)']],
    orient: 'Flat face toward the front edge of the board. Left leg emitter (e55), middle base (e56), right collector (e57).' },
  D1: { name: 'SFH 4550 IR LED, 860 nm', short: 'SFH 4550', kind: 'led', step: 4,
    buy: 'ams OSRAM SFH 4550', ds: 'https://look.ams-osram.com/m/7d214b223a9adb85/original/SFH-4550.pdf',
    role: 'Shared light source. Narrow ±3° beam through the cuvette center.',
    specs: ['Peak 860 nm, half-angle ±3°', 'IF max 100 mA DC, Ptot max 180 mW', 'Vf 1.5 V typ at 100 mA', 'Ie 710–2800 mW/sr at 100 mA (bin dependent)', 'Output drops ≈0.5 % per °C'],
    pins: [['Anode (longer lead)', 'red wire → b59 (R1 68 Ω → + rail)'], ['Cathode (flat on rim)', 'brown wire → a57 (Q1 collector)']],
    orient: 'Flat on the rim marks the cathode. Confirm with the meter diode test before soldering wires.' },
  PD1: { name: 'BPW34 photodiode, transmission', short: 'BPW34 T', kind: 'pd', step: 7,
    buy: 'Vishay BPW34', ds: 'https://www.vishay.com/docs/81521/bpw34.pdf',
    role: 'Faces the LED straight through the sample. Measures transmitted light.',
    specs: ['Sensitive area 7.5 mm²', '≈0.6 A/W at 860 nm', '70 pF at 0 V, 25 pF at 3 V', 'Body 5.4 × 4.3 × 3.2 mm'],
    pins: [['Cathode', 'green wire → a41 (op-amp pin 2)'], ['Anode', 'black wire → front − rail col 45']],
    orient: 'Sensitive face toward the LED. Cathode to the op-amp input. Find the anode with the meter: in light it reads positive.' },
  PD2: { name: 'BPW34 photodiode, 90° scatter', short: 'BPW34 S', kind: 'pd', step: 8,
    buy: 'Vishay BPW34', ds: 'https://www.vishay.com/docs/81521/bpw34.pdf',
    role: 'Looks at the lit region from the side. Measures light scattered by particles at 90°.',
    specs: ['Same part as PD1', 'Signal is 100 to 10,000 times weaker than transmission', 'Needs higher gain and good shielding'],
    pins: [['Cathode', 'teal wire → j42 (op-amp pin 6)'], ['Anode', 'black wire → back − rail col 44']],
    orient: 'Sensitive face toward the cuvette center, exactly 90° from the beam.' },
  R1: { name: 'R1 68 Ω, LED series', short: '68 Ω', kind: 'res', val: 68, step: 4, buy: '1 % resistor kit',
    role: 'Sets the LED current: (3.3 − Vf − Vce(sat)) / 68 ≈ 27 mA.', specs: ['Bands: blue gray black gold brown', '≈1.85 V across it when the LED is on', '≈50 mW, fine for a ¼ W part'],
    pins: [['Top', 'front + rail col 59'], ['Bottom', 'a59 → LED anode wire (b59)']] },
  R2: { name: 'R2 1 kΩ, base', short: '1 kΩ', kind: 'res', val: 1000, step: 4, buy: '1 % resistor kit',
    role: 'Limits the current from D6 into the transistor base.', specs: ['Bands: brown black black brown brown', '≈2.6 mA from D6 when high'],
    pins: [['Left', 'b52 (D6 strip, J9)'], ['Right', 'b56 (Q1 base strip)']] },
  R3: { name: 'R3 100 kΩ, base pulldown', short: '100 kΩ', kind: 'res', val: 100000, step: 4, buy: '1 % resistor kit',
    role: 'Holds the base low while the Nano boots so the LED stays off.', specs: ['Bands: brown black black orange brown'],
    pins: [['Base side', 'd56'], ['Emitter side', 'd55 (ground strip)']] },
  R4: { name: 'R4 10 kΩ, VREF top', short: '10 kΩ', kind: 'res', val: 10000, step: 6, buy: '1 % resistor kit',
    role: 'Upper half of the 1.65 V divider.', specs: ['Bands: brown black black red brown'], pins: [['Top', 'back + rail col 47'], ['Bottom', 'j47 (VREF strip)']] },
  R5: { name: 'R5 10 kΩ, VREF bottom', short: '10 kΩ', kind: 'res', val: 10000, step: 6, buy: '1 % resistor kit',
    role: 'Lower half of the divider.', specs: ['Bands: brown black black red brown'], pins: [['Top', 'i47 (VREF strip)'], ['Bottom', 'i48 (ground strip via J13)']] },
  R6: { name: 'R6 Rf, transmission gain', short: 'Rf A', kind: 'res', val: 10000, step: 7, buy: '1 % resistor kit',
    role: 'Transimpedance gain for the straight channel: 1 µA of photocurrent gives Rf × 1 µA above VREF.', specs: ['Guide starting value 10 kΩ', 'Max current before clipping ≈ 1.63 V / Rf'],
    pins: [['Pin 1 side', 'c40'], ['Pin 2 side', 'c41']] },
  R7: { name: 'R7 Rf, scatter gain', short: 'Rf B', kind: 'res', val: 100000, step: 8, buy: '1 % resistor kit',
    role: 'Transimpedance gain for the 90° channel.', specs: ['Guide starting value 100 kΩ', '1 MΩ option for low turbidity'],
    pins: [['Pin 7 side', 'g41'], ['Pin 6 side', 'g42']] },
  C1: { name: 'C1 100 nF, op-amp decoupling', short: '100 nF', kind: 'cap', step: 6, buy: '100 nF ceramic',
    role: 'Local supply bypass for the op-amp.', specs: ['Marked 104', 'Between pin 8 strip and ground, close to the adapter'], pins: [['Pin 8 side', 'j40'], ['Ground', 'back − rail col 40']] },
  C2: { name: 'C2 10 µF, VREF filter', short: '10 µF', kind: 'elec', step: 6, buy: '10 µF electrolytic',
    role: 'Smooths VREF. Polarized: stripe (−) to ground.', specs: ['Long lead +', 'Stripe marks −'], pins: [['+', 'h47 (VREF)'], ['−', 'h48 (ground strip)']] },
  C3: { name: 'C3 47 pF, Cf transmission', short: '47 pF', kind: 'cap', step: 7, buy: '47 pF ceramic',
    role: 'Feedback capacitor in parallel with R6. Keeps the amplifier stable.', specs: ['Marked 470 or 47'], pins: [['Pin 1 side', 'b40'], ['Pin 2 side', 'b41']] },
  C4: { name: 'C4 47 pF, Cf scatter', short: '47 pF', kind: 'cap', step: 8, buy: '47 pF ceramic',
    role: 'Feedback capacitor in parallel with R7.', specs: ['Marked 470 or 47'], pins: [['Pin 7 side', 'h41'], ['Pin 6 side', 'h42']] },
  C5: { name: 'C5 10 µF, rail bulk (recommended)', short: '10 µF', kind: 'elec', step: 6, buy: 'second 10 µF from your order',
    role: 'Bulk capacitance on the back rails next to the analog section. The guide lists 10 µF for rail smoothing; this is where it goes.', specs: ['+ lead to the back + rail'], pins: [['+', 'back + rail col 37'], ['−', 'back − rail col 37']] },
  C6: { name: 'C6 extra Cf (only after retuning)', short: 'Cf+', kind: 'cap', step: 7, buy: '10 pF or 47 pF ceramic',
    role: 'Added in parallel with C3 when R6 is lowered, so the amplifier stays stable.', specs: ['2.2 kΩ needs ≈55 pF: add 10 pF', '1 kΩ needs ≈81 pF: add 47 pF'], pins: [['Pin 1 side', 'd40'], ['Pin 2 side', 'd41']] },
  CUV: { name: 'Cuvette, 10 mm path', short: 'Cuvette', kind: 'cuv', step: 9, buy: 'LAB4US four-clear-side glass, 10 mm',
    role: 'Holds the sample in a fixed optical path.', specs: ['12.5 × 12.5 mm outside (measure yours)', '10 mm inside path', 'Fill at least 25 mm so the meniscus sits above the beam'], pins: null,
    orient: 'Mark one top corner and always insert it the same way.' },
  JIG: { name: 'Temporary cardboard jig', short: 'Jig', kind: 'jig', step: 9, buy: 'Black foamboard + electrical tape',
    role: 'Proves the optical geometry by hand before you print anything.', specs: ['3 mm holes on the beam line', 'PD faces a few mm from the glass'], pins: null },
  H1: { name: 'Optical Holder V1 (printed)', short: 'Holder', kind: 'holder', step: 10, buy: 'Black PLA or PETG, Optical_Holder_V1.scad',
    role: 'Locks the LED, cuvette and both photodiodes in the same place every time.', specs: ['50 × 50 × 30 mm body', 'Cuvette slot = measured width + 0.40 mm', 'Beam 15 mm above the base', '3.0 mm apertures, 5.5 mm LED pocket', 'M3 holes 3.2 mm'], pins: null }
};

/* Purchased-parts list (from the guide's Section 2 and Appendix A) */
const BOM = [
  ['Arduino Nano ESP32 with headers', 1, '1', 'U1', 'Main controller'],
  ['Adafruit ADS1115 16-bit ADC breakout', 1, '1', 'U2', 'Reads both amplifier outputs'],
  ['ams OSRAM SFH 4550 near-IR LED', 1, '1', 'D1', 'Optical source, 860 nm'],
  ['Vishay BPW34 PIN photodiode', 2, '2', 'PD1, PD2', 'Straight + side sensors'],
  ['Microchip MCP6072 dual op-amp (SOIC-8)', 1, '1', 'U3', 'Two current-to-voltage amplifiers'],
  ['SOIC-8 to DIP-8 adapter', 1, '1', 'U3', 'Makes the op-amp breadboard-friendly'],
  ['Adafruit INA219 current monitor', 1, '0–1', 'U4', 'Optional diagnostic'],
  ['onsemi PN2222ATA NPN transistor', 3, '1', 'Q1', 'LED switch + 2 spares'],
  ['1 % resistor kit', 1, '8', 'R1–R7', '68 Ω ×1, 1 kΩ ×1, 10 kΩ ×3, 100 kΩ ×2'],
  ['100 nF ceramic capacitor', 3, '1', 'C1', 'Op-amp decoupling'],
  ['10 µF capacitor', 2, '2', 'C2, C5', 'VREF filter + rail bulk'],
  ['10 pF ceramic capacitor', 3, '0–1', 'C6', 'Only if R6 is lowered to 2.2 kΩ'],
  ['47 pF ceramic capacitor', 3, '2–3', 'C3, C4 (+C6)', 'Feedback compensation'],
  ['Breadboard + jumper kit', 1, '17 wires', 'J1–J17', '21 wires with the INA219'],
  ['LAB4US 10 mm four-clear-side cuvettes', 1, '1+', 'CUV', 'Sample holder'],
  ['Digital multimeter', 1, '1', 'meter', 'Voltage, continuity, diode test']
];
const SUPPLIES = ['USB-C cable that carries data', 'Soldering iron, fine solder, flux', 'Fine-tip tweezers', 'Black foamboard or cardboard + black electrical tape', 'Calipers or a small ruler', 'Heat-shrink tubing', 'Safety glasses', 'Black PLA or PETG filament (≈25 g)'];

/* Code */
const CODE_ADC = `#include <Wire.h>
#include <Adafruit_ADS1X15.h>

Adafruit_ADS1115 ads;

void setup() {
  Serial.begin(115200);
  delay(1000);

  if (!ads.begin()) {
    Serial.println("ADC NOT FOUND");
    while (1) {}
  }

  ads.setGain(GAIN_ONE); // ±4.096 V full-scale
  Serial.println("ADC FOUND");
}

void loop() {
  int16_t raw = ads.readADC_SingleEnded(0);
  Serial.print("A0 raw: ");
  Serial.println(raw);
  delay(500);
}`;
const CODE_BLINK = `const int IR_LED_PIN = 6; // board pin D6

void setup() {
  pinMode(IR_LED_PIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  digitalWrite(IR_LED_PIN, HIGH);
  Serial.println("IR ON");
  delay(2000);

  digitalWrite(IR_LED_PIN, LOW);
  Serial.println("IR OFF");
  delay(2000);
}`;
const CODE_BENCH = `// Bench check for Steps 5 to 9: reads A0 and A1 with the IR LED off, then on.
#include <Wire.h>
#include <Adafruit_ADS1X15.h>

Adafruit_ADS1115 ads;
const int IR_LED_PIN = D6;   // D6 works in both pin-numbering modes

void setup() {
  Serial.begin(115200);
  unsigned long t0 = millis();
  while (!Serial && millis() - t0 < 3000) {}   // wait for the Serial Monitor
  pinMode(IR_LED_PIN, OUTPUT);
  digitalWrite(IR_LED_PIN, LOW);
  if (!ads.begin()) {
    Serial.println("ADC NOT FOUND");
    while (1) { delay(10); }
  }
  ads.setGain(GAIN_ONE);      // 125 uV per count
}

void loop() {
  for (int on = 0; on <= 1; on++) {
    digitalWrite(IR_LED_PIN, on ? HIGH : LOW);
    delay(80);
    float a0 = ads.computeVolts(ads.readADC_SingleEnded(0));
    float a1 = ads.computeVolts(ads.readADC_SingleEnded(1));
    Serial.print(on ? "LED ON   A0 " : "LED OFF  A0 ");
    Serial.print(a0, 3);
    Serial.print(" V  A1 ");
    Serial.print(a1, 3);
    Serial.println(" V");
  }
  digitalWrite(IR_LED_PIN, LOW);
  delay(400);
}`;
const CODE_CSV = `#include <Wire.h>
#include <Adafruit_ADS1X15.h>

Adafruit_ADS1115 ads;
const int IR_LED_PIN = 6; // D6

int16_t averageADC(uint8_t channel, int samples = 24) {
  long total = 0;
  for (int i = 0; i < samples; i++) {
    total += ads.readADC_SingleEnded(channel);
    delay(3);
  }
  return (int16_t)(total / samples);
}

void setup() {
  Serial.begin(115200);
  pinMode(IR_LED_PIN, OUTPUT);
  digitalWrite(IR_LED_PIN, LOW);

  if (!ads.begin()) {
    Serial.println("ADC NOT FOUND");
    while (1) {}
  }
  ads.setGain(GAIN_ONE); // ±4.096 V full-scale
  Serial.println("ms,trans_off,trans_on,trans_delta,scatter_off,scatter_on,scatter_delta");
}

void loop() {
  digitalWrite(IR_LED_PIN, LOW);
  delay(80);
  int16_t tOff = averageADC(0);
  int16_t sOff = averageADC(1);

  digitalWrite(IR_LED_PIN, HIGH);
  delay(80);
  int16_t tOn = averageADC(0);
  int16_t sOn = averageADC(1);
  digitalWrite(IR_LED_PIN, LOW);

  long tDelta = (long)tOn - tOff;
  long sDelta = (long)sOn - sOff;

  Serial.print(millis()); Serial.print(',');
  Serial.print(tOff); Serial.print(',');
  Serial.print(tOn); Serial.print(',');
  Serial.print(tDelta); Serial.print(',');
  Serial.print(sOff); Serial.print(',');
  Serial.print(sOn); Serial.print(',');
  Serial.println(sDelta);
  delay(500);
}`;
