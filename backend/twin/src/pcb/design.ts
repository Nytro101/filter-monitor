/**
 * FM-1 mainboard design: packages with datasheet pin geometry, every component with its
 * pinout and purpose, a pin-to-pin netlist, and the wiring harness from each connector pin
 * to the real terminal it lands on. Board coordinates are cm, x right, z toward the front.
 * Layout and values are a concept design built from the master plan; pinouts are from the datasheets.
 */
import type { NetClass } from '../data/circuit'

export type XZ = [number, number]
export type Pkg = 'soic8' | 'soic18w' | 'vssop10' | 'to220' | 'to92' | 'to263_5' | 'smb' | 'r0805' | 'c0805' | 'r1206' | 'ecap' | 'ind' | 'jst' | 'jack' | 'do41' | 'nano'

export type Comp = {
  ref: string
  pkg: Pkg
  x: number
  z: number
  rot?: number // degrees about +y, three.js convention
  value: string
  name: string // what the part is
  why: string // what it does in this circuit
  group: string // catalog part id used for highlighting
  size?: number // ecap diameter, inductor size
  n?: number // connector pin count
  pins: string[] // pin names in pin-number order (nano uses named pins)
}

/* ---------------- package geometry (local coords, before rotation) ---------------- */
const SOIC8 = (i: number): XZ => (i <= 4 ? [-0.27, -0.1905 + (i - 1) * 0.127] : [0.27, 0.1905 - (i - 5) * 0.127])
const SOIC18 = (i: number): XZ => (i <= 9 ? [-0.47, -0.508 + (i - 1) * 0.127] : [0.47, 0.508 - (i - 10) * 0.127])
const VSSOP10 = (i: number): XZ => (i <= 5 ? [-0.22, -0.1 + (i - 1) * 0.05] : [0.22, 0.1 - (i - 6) * 0.05])
export const NANO_ROW_A = ['D13', '3V3', 'B0', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'VBUS', 'B1', 'GND', 'VIN']
export const NANO_ROW_B = ['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND2', 'RST', 'RX0', 'TX1']

export function pkgPin(c: Comp, pin: string): XZ {
  const i = parseInt(pin, 10)
  switch (c.pkg) {
    case 'soic8': return SOIC8(i)
    case 'soic18w': return SOIC18(i)
    case 'vssop10': return VSSOP10(i)
    case 'to220': return [-0.254 + (i - 1) * 0.254, 0.32]
    case 'to92': return [-0.127 + (i - 1) * 0.127, 0]
    case 'to263_5': return [(i - 3) * 0.17, 0.62]
    case 'smb': return [i === 1 ? -0.21 : 0.21, 0]
    case 'r0805': case 'c0805': return [i === 1 ? -0.095 : 0.095, 0]
    case 'r1206': return [i === 1 ? -0.155 : 0.155, 0]
    case 'do41': return [i === 1 ? 0.38 : -0.38, 0] // pin 1 = cathode (band side)
    case 'ecap': return [i === 1 ? -(c.size ?? 0.6) * 0.17 : (c.size ?? 0.6) * 0.17, 0]
    case 'ind': return [i === 1 ? -(c.size ?? 1) * 0.38 : (c.size ?? 1) * 0.38, 0]
    case 'jst': { const n = c.n ?? 2; return [(i - (n + 1) / 2) * 0.25, 0.05] }
    case 'jack': return i === 1 ? [0.45, 0] : i === 2 ? [-0.35, 0] : [0, 0.4]
    case 'nano': {
      const a = NANO_ROW_A.indexOf(pin), b = NANO_ROW_B.indexOf(pin)
      if (a >= 0) return [0.762, 1.778 - a * 0.254]
      return [-0.762, 1.778 - b * 0.254]
    }
  }
}
export function padSize(c: Comp): [number, number, boolean] {
  switch (c.pkg) {
    case 'soic8': return [0.155, 0.06, false]
    case 'soic18w': return [0.2, 0.06, false]
    case 'vssop10': return [0.1, 0.026, false]
    case 'to220': return [0.18, 0.18, true]
    case 'to92': return [0.11, 0.11, true]
    case 'to263_5': return [0.08, 0.2, false]
    case 'smb': return [0.2, 0.22, false]
    case 'r0805': case 'c0805': return [0.1, 0.13, false]
    case 'r1206': return [0.12, 0.17, false]
    case 'do41': return [0.16, 0.16, true]
    case 'ecap': return [0.15, 0.28, false]
    case 'ind': return [(c.size ?? 1) * 0.22, (c.size ?? 1) * 0.5, false]
    case 'jst': return [0.17, 0.17, true]
    case 'jack': return [0.22, 0.3, true]
    case 'nano': return [0.16, 0.16, true]
  }
}
export function rotXZ([x, z]: XZ, deg = 0): XZ {
  const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t)
  return [x * c + z * s, -x * s + z * c]
}
export function pinBoard(c: Comp, pin: string): XZ {
  const [x, z] = rotXZ(pkgPin(c, pin), c.rot)
  return [c.x + x, c.z + z]
}

/* ---------------- pin names ---------------- */
const ADS = ['ADDR', 'ALERT/RDY', 'GND', 'AIN0', 'AIN1', 'AIN2', 'AIN3', 'VDD', 'SDA', 'SCL']
const MCP = ['OUTA', 'VINA−', 'VINA+', 'VSS', 'VINB+', 'VINB−', 'OUTB', 'VDD']
const ULN = ['IN1', 'IN2', 'IN3', 'IN4', 'IN5', 'IN6', 'IN7', 'IN8', 'GND', 'COM', 'OUT8', 'OUT7', 'OUT6', 'OUT5', 'OUT4', 'OUT3', 'OUT2', 'OUT1']
const TWO = ['1', '2'], DIODE = ['K (cathode)', 'A (anode)'], ECAP = ['+', '−'], MOS = ['G (gate)', 'D (drain)', 'S (source)'], NPN = ['E (emitter)', 'B (base)', 'C (collector)']

const R = (ref: string, x: number, z: number, value: string, why: string, group: string, rot = 0, pkg: Pkg = 'r0805'): Comp => ({ ref, pkg, x, z, rot, value, name: pkg === 'r1206' ? '1206 resistor' : '0805 resistor', why, group, pins: TWO })
const Cc = (ref: string, x: number, z: number, value: string, why: string, group: string, rot = 0): Comp => ({ ref, pkg: 'c0805', x, z, rot, value, name: '0805 ceramic capacitor', why, group, pins: TWO })
const J = (ref: string, x: number, z: number, n: number, pins: string[], why: string, rot = 0): Comp => ({ ref, pkg: 'jst', x, z, rot, n, value: `JST-XH ${n}-pin`, name: `${n}-pin JST-XH header, 2.5 mm pitch`, why, group: 'conn', pins })

export const COMPS: Comp[] = [
  // power entry and buck
  { ref: 'J1', pkg: 'jack', x: -5.75, z: -2.9, value: '5.5 × 2.1 mm', name: 'DC barrel jack', why: '12 V 2 A UL adapter plugs in here. Center pin positive.', group: 'power', pins: ['+12 V tip', 'GND sleeve', 'switch'] },
  { ref: 'F1', pkg: 'r1206', x: -5.0, z: -3.55, value: '2 A', name: '1206 fast fuse', why: 'Opens if a valve or wire shorts, before the adapter or traces overheat.', group: 'power', pins: TWO },
  { ref: 'D1', pkg: 'smb', x: -4.25, z: -3.55, rot: 180, value: 'SS54', name: 'SMB Schottky diode, 5 A 40 V', why: 'Reverse-polarity protection in series: a backwards plug cannot power the board. Costs about 0.3 V.', group: 'power', pins: DIODE },
  { ref: 'C1', pkg: 'ecap', x: -3.3, z: -3.4, size: 0.8, value: '470 µF 25 V', name: 'Aluminum electrolytic', why: 'Bulk storage on the 12 V bus. Supplies the inrush when a valve coil switches on.', group: 'power', pins: ECAP },
  { ref: 'U5', pkg: 'to263_5', x: -4.4, z: -2.35, value: 'LM2596S-5.0', name: 'LM2596 step-down regulator, TO-263-5', why: 'Switches 12 V at 150 kHz into L1 to make 5 V for the transducers, flow meter and light bar.', group: 'power', pins: ['VIN', 'OUTPUT', 'GND', 'FEEDBACK', 'ON/OFF'] },
  { ref: 'D2', pkg: 'smb', x: -3.55, z: -1.5, rot: 90, value: 'SS34', name: 'SMB Schottky, 3 A 40 V', why: 'Buck catch diode: carries inductor current while the LM2596 switch is off.', group: 'power', pins: DIODE },
  { ref: 'L1', pkg: 'ind', x: -5.25, z: -1.35, size: 1.2, value: '33 µH 3 A', name: 'Shielded power inductor', why: 'Stores energy each switching cycle; with C2 it smooths the switch node into 5 V.', group: 'power', pins: TWO },
  { ref: 'C2', pkg: 'ecap', x: -3.0, z: -0.95, size: 0.7, value: '220 µF 10 V', name: 'Low-ESR electrolytic', why: 'Output capacitor of the buck: holds 5 V steady.', group: 'power', pins: ECAP },
  { ref: 'L2', pkg: 'ind', x: 0.55, z: -0.05, size: 0.5, value: '10 µH', name: 'Small power inductor', why: 'With C3, an LC filter that keeps WiFi and buck ripple off the amplifier supply.', group: 'power', pins: TWO },
  { ref: 'C3', pkg: 'ecap', x: 0.55, z: 0.85, size: 0.5, value: '100 µF 6.3 V', name: 'Electrolytic', why: 'LC filter capacitor for the clean analog 3.3 V rail.', group: 'power', pins: ECAP },

  // controller
  { ref: 'U7', pkg: 'nano', x: -4.6, z: 2.0, value: 'ABX00083', name: 'Arduino Nano ESP32 (ESP32-S3)', why: 'Runs the cycle, reads both ADCs over I2C, counts flow pulses, drives valves and LEDs, uploads JSON over WiFi. VIN takes 6 to 21 V, so it runs straight from the 12 V bus.', group: 'nano', pins: [...NANO_ROW_A, ...NANO_ROW_B] },
  R('R24', -2.75, 1.25, '4.7 kΩ', 'I2C SDA pull-up to 3.3 V.', 'nano'),
  R('R25', -2.75, 1.6, '4.7 kΩ', 'I2C SCL pull-up to 3.3 V.', 'nano'),

  // ADCs
  { ref: 'U1', pkg: 'vssop10', x: 1.3, z: 1.05, value: 'ADS1115IDGS', name: 'TI ADS1115, 16-bit ADC, VSSOP-10', why: 'Optics ADC at I2C address 0x48 (ADDR to GND). AIN0 transmission, AIN1 scatter, AIN2 reference, AIN3 fluorescence.', group: 'ads1', pins: ADS },
  Cc('C13', 0.85, 1.4, '100 nF', 'Decoupling right at U1 VDD.', 'ads1'),
  { ref: 'U2', pkg: 'vssop10', x: -1.35, z: -2.15, value: 'ADS1115IDGS', name: 'TI ADS1115, 16-bit ADC, VSSOP-10', why: 'Sensor ADC at 0x49 (ADDR to VDD). AIN0 P1, AIN1 P2, AIN2 conductivity.', group: 'ads2', pins: ADS },
  Cc('C14', -1.85, -2.45, '100 nF', 'Decoupling at U2 VDD.', 'ads2'),

  // analog front end
  { ref: 'U3', pkg: 'soic8', x: 2.45, z: 1.5, value: 'MCP6072-E/SN', name: 'Microchip MCP6072 dual op-amp, SOIC-8', why: 'Transimpedance amplifiers: A for PD1 transmission, B for PD2 scatter.', group: 'opa', pins: MCP },
  { ref: 'U4', pkg: 'soic8', x: 2.45, z: 0.35, value: 'MCP6072-E/SN', name: 'Microchip MCP6072 dual op-amp, SOIC-8', why: 'A for the LED reference photodiode, B for the ISEF fluorescence photodiode.', group: 'opa', pins: MCP },
  R('R6', 3.1, 1.75, '2.2 kΩ 0.1%', 'Rf for transmission. Replaced 10 kΩ, which clipped above about 163 µA.', 'opa'),
  Cc('C6', 3.45, 1.75, '56 pF C0G', 'Cf across R6: keeps the amplifier stable.', 'opa'),
  R('R7', 3.1, 1.3, '1 MΩ 0.1%', 'Rf for 90° scatter: tiny currents need high gain.', 'opa'),
  Cc('C7', 3.45, 1.3, '2.2 pF C0G', 'Cf across R7.', 'opa'),
  R('R8', 3.1, 0.6, '10 kΩ 0.1%', 'Rf for the LED reference photodiode.', 'opa'),
  Cc('C8', 3.45, 0.6, '22 pF C0G', 'Cf across R8.', 'opa'),
  R('R9', 3.1, 0.15, '10 MΩ', 'Rf for 365 nm fluorescence (nanoamp currents). ISEF.', 'opa'),
  Cc('C9', 3.45, 0.15, '1 pF C0G', 'Cf across R9.', 'opa'),
  R('R10', 1.85, 2.4, '10 kΩ 0.1%', 'Top of the VREF divider from analog 3.3 V.', 'opa'),
  R('R11', 2.2, 2.4, '10 kΩ 0.1%', 'Bottom of the VREF divider: VREF = 1.65 V.', 'opa'),
  Cc('C10', 2.55, 2.4, '1 µF', 'Holds VREF quiet.', 'opa'),
  Cc('C11', 1.95, 1.85, '100 nF', 'Decoupling at U3 VDD.', 'opa'),
  Cc('C12', 1.95, 0.7, '100 nF', 'Decoupling at U4 VDD.', 'opa'),

  // LED driver
  { ref: 'Q1', pkg: 'to92', x: 4.2, z: -0.3, value: 'PN2222A', name: 'NPN transistor, TO-92 (E-B-C)', why: 'Low-side switch for the IR LED. Saturates fully with 2.6 mA base current.', group: 'ledq', pins: NPN },
  R('R1', 4.2, 0.45, '68 Ω 1%', 'Sets LED current: (3.3 − 1.45 − 0.1) V / 68 Ω ≈ 26 mA.', 'ledq', 0, 'r1206'),
  R('R2', 3.6, -0.3, '1 kΩ', 'Base resistor from D6: about 2.6 mA into Q1.', 'ledq'),

  // valve drivers
  ...[0, 1.3, 2.6].flatMap((x, k): Comp[] => {
    const v = ['V before', 'V after', 'ping valve'][k], pin = ['D7', 'D8', 'D9'][k]
    return [
      { ref: `Q${k + 2}`, pkg: 'to220', x, z: -3.0, value: 'IRLZ44N', name: 'Logic-level N-MOSFET, TO-220 (G-D-S)', why: `Low-side switch for the ${v} coil. Fully on at 3.3 V gate drive.`, group: 'drivers', pins: MOS },
      { ref: `D${k + 3}`, pkg: 'do41', x, z: -2.15, value: '1N5819', name: 'Schottky diode, DO-41', why: `Flyback diode across the ${v} coil: catches the turn-off spike.`, group: 'drivers', pins: DIODE },
      R(`R${k + 3}`, x - 0.32, -1.7, '100 Ω', `Gate resistor from Nano ${pin}: limits gate charging current and ringing.`, 'drivers'),
      R(`R${k + 12}`, x + 0.32, -1.7, '100 kΩ', `Gate pull-down: keeps the ${v} closed while the Nano boots.`, 'drivers'),
    ]
  }),
  { ref: 'U6', pkg: 'soic18w', x: -1.6, z: 0.85, value: 'ULN2803ADWR', name: 'ULN2803A 8-channel Darlington sink, SOIC-18W', why: 'Sinks current for the light bar (OUT1), UV LED (OUT2) and pump (OUT3 + OUT4 paralleled). COM to 12 V clamps inductive kicks.', group: 'drivers', pins: ULN },

  // sensor conditioning
  R('R15', -2.5, -3.1, '10 kΩ', 'P1 divider top: 0.5 to 4.5 V → ×2/3.', 'ads2'),
  R('R16', -2.5, -2.8, '20 kΩ', 'P1 divider bottom.', 'ads2'),
  R('R17', -1.6, -3.1, '10 kΩ', 'P2 divider top.', 'ads2'),
  R('R18', -1.6, -2.8, '20 kΩ', 'P2 divider bottom.', 'ads2'),
  R('R19', 3.45, -3.1, '10 kΩ', 'Flow pulse divider top: the meter outputs 5 V pulses, the ESP32 pin is 3.3 V only.', 'conn'),
  R('R20', 3.45, -2.8, '20 kΩ', 'Flow divider bottom: 5 V → 3.3 V.', 'conn'),
  R('R21', 4.45, -3.1, '4.7 kΩ', 'DS18B20 one-wire pull-up to 3.3 V.', 'conn'),
  R('R22', 5.3, -3.1, '1 kΩ', 'Conductivity drive A, series resistor from D3.', 'conn'),
  R('R23', 5.65, -3.1, '1 kΩ', 'Conductivity drive B, series resistor from D5.', 'conn'),

  // connectors
  J('J2', 0, -3.75, 2, ['+12 V', 'COIL− (to Q2 drain)'], 'V before solenoid coil.'),
  J('J3', 1.3, -3.75, 2, ['+12 V', 'COIL− (to Q3 drain)'], 'V after solenoid coil.'),
  J('J4', 2.6, -3.75, 2, ['+12 V', 'COIL− (to Q4 drain)'], 'Ping valve coil.'),
  J('J5', -2.5, -3.75, 3, ['+5 V', 'GND', 'SIG 0.5–4.5 V'], 'P1 pressure transducer.'),
  J('J6', -1.6, -3.75, 3, ['+5 V', 'GND', 'SIG 0.5–4.5 V'], 'P2 pressure transducer.'),
  J('J7', 3.6, -3.75, 3, ['+5 V', 'GND', 'PULSE'], 'Hall flow meter.'),
  J('J8', 4.55, -3.75, 3, ['+3.3 V', 'GND', 'DQ'], 'DS18B20 temperature probe.'),
  J('J9', 5.5, -3.75, 2, ['ELECTRODE A', 'ELECTRODE B'], 'Conductivity pins (salt pulse).'),
  J('J10', 5.35, 1.3, 8, ['LED A (+3.3 V)', 'LED K', 'PD1 (transmission)', 'PD2 (scatter)', 'PD REF', 'PD FLUOR', 'VREF (PD common)', 'GND / shield'], 'Optical cell harness to the cell interconnect board.', 90),
  J('J11', -5.95, -0.35, 2, ['+12 V', 'PUMP− (ULN OUT3+4)'], 'Pitcher pump motor.', 90),
  J('J12', 5.95, -1.4, 6, ['+5 V', 'UV LED− (ULN OUT2)', 'SDA', 'SCL', '+3.3 V', 'GND'], 'ISEF expansion: UV LED, imaging pod and AD5933 on I2C.', 90),
  J('J13', 1.0, 3.75, 3, ['+5 V', 'BAR− (ULN OUT1)', 'GND'], 'Status light bar on the front panel.'),
  J('J14', -2.2, 3.75, 2, ['LEAK SENSE', 'GND'], 'Leak pad on the base tray.'),
]
export const COMP: Record<string, Comp> = Object.fromEntries(COMPS.map((c) => [c.ref, c]))

/* ---------------- netlist ---------------- */
export type NetDef = { name: string; cls: NetClass | 'gnd'; pins: string[]; w: number; what: string }
export const NETS: NetDef[] = [
  { name: 'VIN_RAW', cls: 'v12', w: 0.12, pins: ['J1.1', 'F1.1'], what: 'Adapter 12 V before the fuse.' },
  { name: 'VIN_F', cls: 'v12', w: 0.12, pins: ['F1.2', 'D1.2'], what: 'After the fuse, before the reverse-polarity diode.' },
  { name: '+12V', cls: 'v12', w: 0.12, pins: ['D1.1', 'C1.1', 'U5.1', 'U7.VIN', 'J11.1', 'J2.1', 'D3.1', 'J3.1', 'D4.1', 'J4.1', 'D5.1', 'U6.10'], what: '12 V bus: valve coils, buck input, Nano VIN, pump, ULN COM.' },
  { name: 'SW', cls: 'v5', w: 0.1, pins: ['U5.2', 'D2.1', 'L1.1'], what: 'Buck switch node: a 0 to 12 V square wave at 150 kHz.' },
  { name: '+5V', cls: 'v5', w: 0.08, pins: ['L1.2', 'C2.1', 'U5.4', 'J5.1', 'J6.1', 'J7.1', 'J12.1', 'J13.1'], what: '5 V rail: transducers, flow meter, light bar, UV LED.' },
  { name: '+3V3', cls: 'v3', w: 0.06, pins: ['U7.3V3', 'L2.1', 'R24.1', 'R25.1', 'U2.8', 'U2.1', 'C14.1', 'J10.1', 'R21.1', 'J8.1', 'J12.5'], what: 'Nano 3.3 V output: logic, U2, pull-ups, IR LED anode.' },
  { name: '+3V3A', cls: 'v3', w: 0.06, pins: ['L2.2', 'C3.1', 'C13.1', 'U1.8', 'C11.1', 'U3.8', 'C12.1', 'U4.8', 'R10.1'], what: 'Filtered analog 3.3 V for U1, U3, U4 and VREF.' },
  { name: 'VREF', cls: 'analog', w: 0.04, pins: ['R10.2', 'R11.1', 'C10.1', 'U3.3', 'U3.5', 'U4.3', 'U4.5', 'J10.7'], what: '1.65 V reference: op-amp + inputs and the photodiode common.' },
  { name: 'SDA', cls: 'i2c', w: 0.03, pins: ['U7.A4', 'R24.2', 'U2.9', 'U1.9', 'J12.3'], what: 'I2C data, open-drain with a 4.7 kΩ pull-up.' },
  { name: 'SCL', cls: 'i2c', w: 0.03, pins: ['U7.A5', 'R25.2', 'U2.10', 'U1.10', 'J12.4'], what: 'I2C clock from the Nano.' },
  { name: 'LED_K', cls: 'analog', w: 0.05, pins: ['J10.2', 'R1.2'], what: 'IR LED cathode, returning from the cell.' },
  { name: 'LED_C', cls: 'analog', w: 0.05, pins: ['R1.1', 'Q1.3'], what: 'Q1 collector: pulled to about 0.1 V when the LED is on.' },
  { name: 'LED_EN', cls: 'analog', w: 0.03, pins: ['U7.D6', 'R2.1'], what: 'LED enable from Nano D6.' },
  { name: 'LED_B', cls: 'analog', w: 0.03, pins: ['R2.2', 'Q1.2'], what: 'Q1 base, one diode drop above ground when on.' },
  { name: 'PD1', cls: 'analog', w: 0.03, pins: ['J10.3', 'U3.2', 'R6.1', 'C6.1'], what: 'Transmission photodiode into U3 A inverting input (virtual 1.65 V).' },
  { name: 'TIA_T', cls: 'analog', w: 0.03, pins: ['U3.1', 'R6.2', 'C6.2', 'U1.4'], what: 'Transmission amplifier output into ADC AIN0.' },
  { name: 'PD2', cls: 'analog', w: 0.03, pins: ['J10.4', 'U3.6', 'R7.1', 'C7.1'], what: 'Scatter photodiode into U3 B inverting input.' },
  { name: 'TIA_S', cls: 'analog', w: 0.03, pins: ['U3.7', 'R7.2', 'C7.2', 'U1.5'], what: 'Scatter amplifier output into AIN1.' },
  { name: 'PDREF', cls: 'analog', w: 0.03, pins: ['J10.5', 'U4.2', 'R8.1', 'C8.1'], what: 'Reference photodiode into U4 A.' },
  { name: 'TIA_R', cls: 'analog', w: 0.03, pins: ['U4.1', 'R8.2', 'C8.2', 'U1.6'], what: 'Reference amplifier output into AIN2.' },
  { name: 'PDFL', cls: 'analog', w: 0.03, pins: ['J10.6', 'U4.6', 'R9.1', 'C9.1'], what: 'Fluorescence photodiode into U4 B (ISEF).' },
  { name: 'TIA_F', cls: 'analog', w: 0.03, pins: ['U4.7', 'R9.2', 'C9.2', 'U1.7'], what: 'Fluorescence output into AIN3.' },
  { name: 'G_VB_D', cls: 'gate', w: 0.03, pins: ['U7.D7', 'R3.1'], what: 'Nano D7: V before command.' },
  { name: 'G_VB', cls: 'gate', w: 0.03, pins: ['R3.2', 'Q2.1', 'R12.1'], what: 'Q2 gate.' },
  { name: 'G_VA_D', cls: 'gate', w: 0.03, pins: ['U7.D8', 'R4.1'], what: 'Nano D8: V after command.' },
  { name: 'G_VA', cls: 'gate', w: 0.03, pins: ['R4.2', 'Q3.1', 'R13.1'], what: 'Q3 gate.' },
  { name: 'G_PG_D', cls: 'gate', w: 0.03, pins: ['U7.D9', 'R5.1'], what: 'Nano D9: ping valve command.' },
  { name: 'G_PG', cls: 'gate', w: 0.03, pins: ['R5.2', 'Q4.1', 'R14.1'], what: 'Q4 gate.' },
  { name: 'VB_COIL', cls: 'drain', w: 0.1, pins: ['J2.2', 'D3.2', 'Q2.2'], what: 'V before coil low side: 12 V when off, near 0 V when on.' },
  { name: 'VA_COIL', cls: 'drain', w: 0.1, pins: ['J3.2', 'D4.2', 'Q3.2'], what: 'V after coil low side.' },
  { name: 'PG_COIL', cls: 'drain', w: 0.1, pins: ['J4.2', 'D5.2', 'Q4.2'], what: 'Ping valve coil low side.' },
  { name: 'P1_RAW', cls: 'sense', w: 0.03, pins: ['J5.3', 'R15.1'], what: 'P1 transducer output, 0.5 to 4.5 V.' },
  { name: 'P1_DIV', cls: 'sense', w: 0.03, pins: ['R15.2', 'R16.1', 'U2.4'], what: 'P1 scaled ×2/3 into AIN0.' },
  { name: 'P2_RAW', cls: 'sense', w: 0.03, pins: ['J6.3', 'R17.1'], what: 'P2 transducer output.' },
  { name: 'P2_DIV', cls: 'sense', w: 0.03, pins: ['R17.2', 'R18.1', 'U2.5', 'U7.A1'], what: 'P2 scaled into AIN1, and into Nano A1 for the kHz ping capture.' },
  { name: 'FLOW_RAW', cls: 'sense', w: 0.03, pins: ['J7.3', 'R19.1'], what: 'Flow meter pulses at 5 V.' },
  { name: 'FLOW', cls: 'sense', w: 0.03, pins: ['R19.2', 'R20.1', 'U7.D2'], what: 'Flow pulses at 3.3 V into interrupt pin D2.' },
  { name: 'OW', cls: 'sense', w: 0.03, pins: ['J8.3', 'R21.2', 'U7.D4'], what: 'DS18B20 one-wire data on D4.' },
  { name: 'COND_DA', cls: 'sense', w: 0.03, pins: ['U7.D3', 'R22.1'], what: 'Conductivity drive A.' },
  { name: 'COND_A', cls: 'sense', w: 0.03, pins: ['R22.2', 'J9.1', 'U2.6'], what: 'Electrode A, also measured on AIN2.' },
  { name: 'COND_DB', cls: 'sense', w: 0.03, pins: ['U7.D5', 'R23.1'], what: 'Conductivity drive B (opposite phase).' },
  { name: 'COND_B', cls: 'sense', w: 0.03, pins: ['R23.2', 'J9.2'], what: 'Electrode B.' },
  { name: 'LEAK', cls: 'sense', w: 0.03, pins: ['J14.1', 'U7.A0'], what: 'Leak pad, pulled up inside the ESP32. Water pulls it low.' },
  { name: 'BAR_EN', cls: 'uln', w: 0.03, pins: ['U7.D10', 'U6.1'], what: 'Light bar enable.' },
  { name: 'UV_EN', cls: 'uln', w: 0.03, pins: ['U7.D11', 'U6.2'], what: 'UV LED enable (ISEF).' },
  { name: 'PUMP_EN', cls: 'uln', w: 0.03, pins: ['U7.D12', 'U6.3', 'U6.4'], what: 'Pump enable: two ULN channels in parallel.' },
  { name: 'BAR_K', cls: 'uln', w: 0.05, pins: ['U6.18', 'J13.2'], what: 'Light bar low side.' },
  { name: 'UV_K', cls: 'uln', w: 0.05, pins: ['U6.17', 'J12.2'], what: 'UV LED low side.' },
  { name: 'PUMP_K', cls: 'uln', w: 0.08, pins: ['U6.16', 'U6.15', 'J11.2'], what: 'Pump low side.' },
  { name: 'GND', cls: 'gnd', w: 0, what: 'Ground plane on layer 2. Every ground pin drops straight into it through a via.', pins: [
    'J1.2', 'C1.2', 'U5.3', 'U5.5', 'D2.2', 'C2.2', 'C3.2', 'U7.GND', 'U7.GND2', 'U1.1', 'U1.3', 'C13.2', 'U2.3', 'C14.2', 'U3.4', 'U4.4', 'R11.2', 'C10.2', 'C11.2', 'C12.2',
    'Q1.1', 'Q2.3', 'Q3.3', 'Q4.3', 'R12.2', 'R13.2', 'R14.2', 'U6.9', 'R16.2', 'R18.2', 'R20.2', 'J5.2', 'J6.2', 'J7.2', 'J8.2', 'J10.8', 'J12.6', 'J13.3', 'J14.2'] },
]
export const NET_OF: Record<string, string> = {}
for (const n of NETS) for (const p of n.pins) NET_OF[p] = n.name
export const NET_BY: Record<string, NetDef> = Object.fromEntries(NETS.map((n) => [n.name, n]))

export function splitPin(id: string): [Comp, string] {
  const i = id.indexOf('.')
  return [COMP[id.slice(0, i)], id.slice(i + 1)]
}
export function pinName(id: string) {
  const [c, p] = splitPin(id)
  if (c.pkg === 'nano') return p === 'GND2' ? 'GND' : p
  return c.pins[parseInt(p, 10) - 1] ?? p
}
export function allPins(c: Comp): string[] {
  if (c.pkg === 'nano') return [...NANO_ROW_A, ...NANO_ROW_B].map((p) => `${c.ref}.${p}`)
  const n = c.pkg === 'jst' ? c.n ?? 2 : c.pins.length
  return Array.from({ length: n }, (_, i) => `${c.ref}.${i + 1}`)
}

/* ---------------- 45-degree routing, chained nearest-neighbour ---------------- */
export function route(a: XZ, b: XZ): XZ[] {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  if (Math.abs(dx) < 1e-3 || Math.abs(dz) < 1e-3) return [a, b]
  if (Math.abs(dx) >= Math.abs(dz)) return [a, [b[0] - Math.sign(dx) * Math.abs(dz), a[1]], b]
  return [a, [a[0], b[1] - Math.sign(dz) * Math.abs(dx)], b]
}
export type Seg = { net: string; cls: NetClass; w: number; pts: XZ[]; from: string; to: string }
export function netSegments(): Seg[] {
  const out: Seg[] = []
  for (const n of NETS) {
    if (n.cls === 'gnd') continue
    const left = [...n.pins]
    let cur = left.shift()!
    while (left.length) {
      const a = pinBoard(...splitPin(cur))
      let bi = 0, bd = Infinity
      left.forEach((p, i) => { const b = pinBoard(...splitPin(p)); const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < bd) { bd = d; bi = i } })
      const nxt = left.splice(bi, 1)[0]
      out.push({ net: n.name, cls: n.cls, w: n.w, pts: route(a, pinBoard(...splitPin(nxt))), from: cur, to: nxt })
      cur = nxt
    }
  }
  return out
}

/* ---------------- off-board wiring harness ---------------- */
/** where each wire lands, in unit (world) coordinates before explode, and which part it moves with */
export type Land = { at: [number, number, number]; ex: string }
export type Wire = { pin: string; color: string; land: Land }
const W = (pin: string, color: string, at: [number, number, number], ex: string): Wire => ({ pin, color, land: { at, ex } })
const RED = '#d8382b', BLK = '#1d1f23', YEL = '#e6c229', GRN = '#3aa957', BLU = '#3b7ddb', WHT = '#e8e6df', ORG = '#e8873a', VIO = '#8a5cd6', GRY = '#8b939c', BRN = '#7a4b2a'
export const HARNESS: Wire[] = [
  // valves: spade terminals on each coil cap
  W('J2.1', RED, [-4.58, 4.33, 0.8], 'vb'), W('J2.2', BLK, [-4.22, 4.33, 0.8], 'vb'),
  W('J3.1', RED, [-0.08, 4.33, 0.8], 'va'), W('J3.2', BLK, [0.28, 4.33, 0.8], 'va'),
  W('J4.1', RED, [5.2, 4.33, -2.48], 'vping'), W('J4.2', BLK, [5.2, 4.33, -2.12], 'vping'),
  // transducers: 3-core cable out of the gland
  W('J5.1', RED, [-5.05, 4.62, -2.8], 'p1'), W('J5.2', BLK, [-4.95, 4.62, -2.8], 'p1'), W('J5.3', GRN, [-5.0, 4.62, -2.72], 'p1'),
  W('J6.1', RED, [-0.55, 4.62, -2.8], 'p2'), W('J6.2', BLK, [-0.45, 4.62, -2.8], 'p2'), W('J6.3', GRN, [-0.5, 4.62, -2.72], 'p2'),
  // flow meter Hall board pads
  W('J7.1', RED, [3.05, 2.42, -1.48], 'flow'), W('J7.2', BLK, [3.2, 2.42, -1.48], 'flow'), W('J7.3', YEL, [3.35, 2.42, -1.48], 'flow'),
  // DS18B20 leads out of the heat-shrink
  W('J8.1', RED, [4.15, 4.02, -1.2], 'temp'), W('J8.2', BLK, [4.25, 4.02, -1.2], 'temp'), W('J8.3', YEL, [4.2, 4.02, -1.14], 'temp'),
  // conductivity pins
  W('J9.1', WHT, [4.86, 3.02, -3.3], 'cond'), W('J9.2', BLU, [5.14, 3.02, -3.3], 'cond'),
  // optical cell interconnect board: 8 pads in a row
  ...[BRN, RED, ORG, YEL, GRN, BLU, VIO, GRY].map((c, i) => W(`J10.${i + 1}`, c, [3.72, 4.16, 1.3 + (i - 3.5) * 0.18], 'cell')),
  // pump motor terminals (pitcher mode)
  W('J11.1', RED, [-3.95, 2.62, 1.12], 'pump'), W('J11.2', BLK, [-3.95, 2.38, 1.12], 'pump'),
  // ISEF expansion to the imaging pod connector
  ...[RED, VIO, BLU, YEL, ORG, BLK].map((c, i) => W(`J12.${i + 1}`, c, [7.32, 3.3, -0.3 + i * 0.16], 'pod')),
  // front light bar
  W('J13.1', RED, [0.95, 5.55, 4.12], 'front'), W('J13.2', BLK, [1.1, 5.55, 4.12], 'front'), W('J13.3', GRY, [1.25, 5.55, 4.12], 'front'),
  // leak pad on the base
  W('J14.1', WHT, [-2.3, 0.66, 3.2], 'base'), W('J14.2', BLK, [-1.7, 0.66, 3.2], 'base'),
]
