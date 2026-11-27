export type NetClass = 'v12' | 'v5' | 'v3' | 'i2c' | 'gate' | 'drain' | 'analog' | 'sense' | 'uln'

export const NET_INFO: Record<NetClass, { name: string; color: string }> = {
  v12: { name: '12 V bus', color: '#ff5a3c' },
  v5: { name: '5 V rail', color: '#ff9f40' },
  v3: { name: '3.3 V rails', color: '#ffd23f' },
  i2c: { name: 'I2C bus', color: '#a7c97c' },
  gate: { name: 'MOSFET gates', color: '#c084fc' },
  drain: { name: 'Valve coil current', color: '#ff3b6b' },
  analog: { name: 'LED drive and photodiodes', color: '#7fb6e0' },
  sense: { name: 'Sensor signals', color: '#93c5fd' },
  uln: { name: 'ULN2803A loads', color: '#f472b6' },
}

export type CStep = {
  id: string
  short: string
  title: string
  body: string
  points: string[]
  nets: NetClass[]
  parts: string[]
  probes: string[]
  schematic: 'power' | 'bus' | 'valve' | 'led' | 'tia' | 'i2c' | 'sense' | 'uln' | 'map'
  cam: [number, number, number]
  target: [number, number, number]
}

export const CSTEPS: CStep[] = [
  {
    id: 'power', short: 'Power path', schematic: 'power', nets: ['v12', 'v5', 'v3'], parts: ['power', 'nano'],
    title: '12 V in, three rails out',
    body: 'Current enters at the DC jack, passes the fuse and a Schottky reverse-polarity diode, and charges the 470 µF bulk capacitor. The Nano ESP32 takes this 12 V bus directly on VIN (rated 6 to 21 V) and makes 3.3 V. The LM2596 switches the same 12 V at 150 kHz into L1 to make 5 V for the transducers, flow meter and light bar. An LC filter makes a separate quiet 3.3 V for the amplifiers.',
    points: ['Watch the 12 V current jump when a valve opens', 'The diode costs about 0.3 V but protects a reversed plug', 'Design fix: VIN needs at least 6 V, so it no longer hangs on the 5 V rail'],
    probes: ['J1.1', 'D1.1', 'U5.2', 'C2.1', 'U7.3V3', 'C3.1'],
    cam: [-3.5, 13, 6.5], target: [-4.2, 5.7, -1.6],
  },
  {
    id: 'bus', short: '12 V to valves', schematic: 'bus', nets: ['v12', 'drain'], parts: ['power', 'conn'],
    title: 'The 12 V bus runs along the connector row',
    body: 'Each valve connector has one pin on the 12 V bus and one pin that goes to its own MOSFET. The bus is a wide trace because a coil pulls about 250 mA; thin signal traces would heat up and drop voltage.',
    points: ['12 V traces: 1.2 mm wide. Signal traces: 0.3 mm', 'Current only flows when a MOSFET pulls its pin to ground', 'C1 supplies the inrush so the 5 V rail does not dip'],
    probes: ['C1.1', 'J2.1', 'Q2.2', 'Q3.2'],
    cam: [1, 12, 4.5], target: [0.4, 5.7, -3.2],
  },
  {
    id: 'valve', short: 'Valve driver', schematic: 'valve', nets: ['gate', 'drain', 'v12'], parts: ['drivers', 'vb', 'va'],
    title: 'MOSFET switch and the flyback diode',
    body: 'A 3.3 V pin charges the IRLZ44N gate through 100 Ω and the MOSFET connects the coil to ground: about 250 mA flows and the valve opens. When the pin goes low, the coil tries to keep its current flowing. Without a path it would spike to hundreds of volts. The 1N5819 across the coil gives it a loop, so the drain only rises one diode drop above 12 V while the current dies away.',
    points: ['Turn on Slow motion and watch the diode light up as each valve closes', 'Real flyback lasts about 5 ms; it is stretched here so it can be seen', 'Gate current flows only while switching'],
    probes: ['U7.D7', 'Q2.1', 'Q2.2', 'Q3.2', 'Q4.2'],
    cam: [4.6, 11.5, 5.0], target: [1.3, 5.6, -2.6],
  },
  {
    id: 'led', short: 'LED driver', schematic: 'led', nets: ['analog', 'v3'], parts: ['ledq', 'led'],
    title: 'Switching the IR LED on and off',
    body: 'Pin D6 drives about 2.6 mA into the PN2222A base through 1 kΩ. The transistor saturates and pulls the LED loop to ground: 3.3 V, minus 1.45 V across the LED, minus 0.1 V across the transistor, leaves 1.75 V across R1 = 68 Ω, so about 26 mA flows. Every reading is taken once with the LED off and once on, and subtracted.',
    points: ['Off/on subtraction cancels room light and amplifier offset', 'The LED loop runs down the cell cable and back', 'R1 sets the current; the reference photodiode tracks what the LED actually emits'],
    probes: ['U7.D6', 'Q1.2', 'Q1.3', 'R1.2', 'J10.2'],
    cam: [7.2, 10, 5.5], target: [3.9, 5.6, 0.3],
  },
  {
    id: 'tia', short: 'Photodiode to volts', schematic: 'tia', nets: ['analog', 'v3'], parts: ['opa', 'pd1', 'pd2', 'pdref'],
    title: 'Microamps become volts: the transimpedance amplifier',
    body: 'A photodiode makes current, not voltage. The MCP6072 holds its input at VREF = 1.65 V and pushes whatever voltage it takes through the feedback resistor to cancel the photodiode current. So Vout = 1.65 V + I × Rf. Transmission is a large current and gets 2.2 kΩ; scatter is tiny and gets 1 MΩ.',
    points: ['Transmission: about 120 µA × 2.2 kΩ ≈ 0.26 V above VREF', 'Scatter: under 1 µA × 1 MΩ, larger for before water', 'C0G capacitors across each Rf stop oscillation'],
    probes: ['R11.1', 'U3.1', 'U3.7', 'U4.1', 'U1.4'],
    cam: [6.2, 10.6, 8.0], target: [2.6, 5.6, 1.1],
  },
  {
    id: 'i2c', short: 'I2C to the ADCs', schematic: 'i2c', nets: ['i2c', 'analog'], parts: ['ads1', 'ads2', 'nano'],
    title: 'Two ADCs on one two-wire bus',
    body: 'The Nano clocks SCL and the ADS1115s answer on SDA. Both chips share the same two wires: one has its address pin tied to ground (0x48, optics), the other to 3.3 V (0x49, pressure and conductivity). Each conversion comes back as a signed 16-bit count, 0.125 mV per count at GAIN_ONE.',
    points: ['Idle lines sit high through 4.7 kΩ pull-ups', 'Traffic appears during each LED window', 'Never read optics while a valve coil is switching'],
    probes: ['U7.A4', 'U7.A5', 'U1.9', 'U2.10'],
    cam: [0.5, 12.5, 7.5], target: [-1.2, 5.6, 0.2],
  },
  {
    id: 'sense', short: 'Sensor inputs', schematic: 'sense', nets: ['sense', 'v5'], parts: ['ads2', 'conn', 'p1', 'p2', 'flow', 'temp'],
    title: 'Pressure, flow, temperature and conductivity in',
    body: 'The transducers output 0.5 to 4.5 V for 0 to 100 psi, too high for a 3.3 V ADC, so a 10 k / 20 k divider scales them by 2/3. The flow meter makes 5 V pulses, so a second divider cuts them to 3.3 V before interrupt pin D2. The DS18B20 talks on one wire. The conductivity pins are driven with alternating polarity so they do not plate.',
    points: ['P1 52 psi → 2.58 V → 1.72 V at the ADC', 'Flow: count pulses per second, calibrate by bucket and scale', 'Temperature: 0.0625 °C steps'],
    probes: ['J5.3', 'U2.4', 'U2.5', 'J7.3', 'U7.D2', 'U7.D4', 'J9.1'],
    cam: [-1, 11, 5.5], target: [0.2, 5.4, -3.0],
  },
  {
    id: 'uln', short: 'ULN2803A loads', schematic: 'uln', nets: ['uln', 'v5', 'v12'], parts: ['drivers', 'pump', 'uv'],
    title: 'Low-side switches for lights and the pump',
    body: 'The ULN2803A is eight Darlington switches with built-in flyback diodes. It sinks current to ground for the status light bar, the ISEF UV LED and, in pitcher mode, the peristaltic pump. Turn on the pitcher adapter or ISEF plans to see those channels carry current.',
    points: ['Up to 500 mA per channel; two channels paralleled for the pump', 'Built-in diodes handle the pump motor kickback', 'Inputs work straight from 3.3 V logic'],
    probes: ['U6.18', 'U6.17', 'J11.2', 'U7.D10'],
    cam: [-3.8, 11.5, 8], target: [-1.6, 5.6, 0.8],
  },
  {
    id: 'map', short: 'Probe anything', schematic: 'map', nets: ['v12', 'v5', 'v3', 'i2c', 'gate', 'drain', 'analog', 'sense', 'uln'], parts: [],
    title: 'The whole board, live',
    body: 'Every net is running with the measurement cycle. Click any gold probe pad to put the meter on it. Black lead is on ground at the mounting hole.',
    points: ['Red: 12 V and coil current. Orange: 5 V. Yellow: 3.3 V', 'Blue: LED and photodiodes. Green: I2C. Purple: gates', 'Return current flows back through the ground plane under every trace'],
    probes: ['J1.1', 'C2.1', 'C3.1', 'U3.1', 'Q2.2', 'U7.A4'],
    cam: [0.5, 17.5, 12], target: [0, 5.6, 0],
  },
]
