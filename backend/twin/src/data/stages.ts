export type Stage = {
  id: string
  short: string
  title: string
  body: string
  points: string[]
  cam: [number, number, number]
  target: [number, number, number]
  explode: number
  lid: boolean
  xray: boolean
  focus: string[]
  ghost?: string[]
  isef?: boolean
  pitcher?: boolean
  flow?: boolean
  tier: 'SEFH' | 'ISEF' | 'Both'
}

export const STAGES: Stage[] = [
  {
    id: 'unit', short: 'The unit', tier: 'Both',
    title: 'FM-1: a filter monitor that tests its own water',
    body: 'A compact unit that sits between the tap and a faucet carbon filter. Every few liters it samples water before and after the cartridge through one shared optical cell, then works out how the filter is failing and how many liters are left.',
    points: ['Replaces "change every N gallons" with measured condition', 'Particle breakthrough, clogging, bypass and seal failure for SEFH', 'Organics, chloramine, imaging, biofilm and acoustics planned for ISEF'],
    cam: [15, 11, 17], target: [0, 2.8, 0], explode: 0, lid: true, xray: false, focus: [],
  },
  {
    id: 'ports', short: 'Ports', tier: 'SEFH',
    title: 'Five ports put it in the water path',
    body: 'Tap water enters IN and leaves through TO FILTER. Filtered water comes back through FROM FILTER and leaves through OUT to the spout. Sample water from the cell exits DRAIN. Line water never stops: sampling only borrows a little.',
    points: ['1/4" push-fit, food-grade PE tubing', 'Full line pressure on IN and FROM FILTER, about 55 psi in Houston', 'A pitcher version uses the left bay instead (last step)'],
    cam: [-9, 8, -15], target: [0, 2, -3], explode: 0, lid: true, xray: false, focus: ['ports'],
  },
  {
    id: 'board', short: 'Mainboard', tier: 'SEFH',
    title: 'Lid off: one board does everything',
    body: 'Power, measurement and valve drive share one board. It is laid out in zones: the quiet analog corner sits right above the optical cell, and the noisy switching parts are pushed to the far edge.',
    points: ['Analog: ADS1115 #1, two MCP6072 amplifiers, LED driver', 'Digital: Nano ESP32, ADS1115 #2 for pressure', 'Switching: buck converter and valve MOSFETs, far from the amplifiers'],
    cam: [6, 15, 11], target: [0, 4.2, 0.4], explode: 0.35, lid: false, xray: false, focus: ['board', 'nano'],
  },
  {
    id: 'power', short: 'Power', tier: 'SEFH',
    title: '12 V in, three clean rails out',
    body: 'A UL-listed 12 V adapter feeds the valve coils directly. A fuse and a reverse-polarity diode protect everything else, then an LM2596 buck makes 5 V for the Nano and transducers. The Nano regulator makes 3.3 V for logic, and an LC filter gives the amplifiers their own quiet supply.',
    points: ['12 V: valves and pump only', '5 V: Nano VIN, pressure transducers', '3.3 V filtered: ADS1115s, MCP6072s, photodiode bias'],
    cam: [11, 11, 9], target: [4, 4.6, 1.8], explode: 0.35, lid: false, xray: false, focus: ['power'],
  },
  {
    id: 'measure', short: 'Measurement', tier: 'SEFH',
    title: 'Microamps to counts',
    body: 'Photodiodes make tiny currents. Each MCP6072 channel turns current into voltage around a 1.65 V reference, and ADS1115 #1 turns that into 16-bit counts. The LED is switched off and on for every reading so room light and offsets subtract out.',
    points: ['LED: D6 → 1 kΩ → PN2222A → R1 68 Ω → about 27 mA', 'Transmission gain fixed so it no longer clips above about 163 µA', 'Every reading is 24 sub-reads: the mean, plus the spread (RSD)'],
    cam: [6, 9.5, 7], target: [2, 4.6, 0.6], explode: 0.35, lid: false, xray: false, focus: ['ads1', 'opa', 'ledq'],
  },
  {
    id: 'drivers', short: 'Valve drivers', tier: 'SEFH',
    title: 'Switching 12 V coils from a 3.3 V pin',
    body: 'Each valve coil hangs off a logic-level IRLZ44N MOSFET. When a coil turns off, its magnetic field kicks back a voltage spike, so a 1N5819 diode across each coil gives that current a safe path.',
    points: ['Q2: V before, Q3: V after, Q4: ping valve', 'ULN2803A: UV LED, pump, status light bar', 'Firmware never reads optics while a valve is moving'],
    cam: [-3, 10, -10], target: [-0.5, 4.6, -3], explode: 0.35, lid: false, xray: false, focus: ['drivers', 'conn'],
  },
  {
    id: 'manifold', short: 'Manifold', tier: 'SEFH',
    title: 'Under the board: one clear block of channels',
    body: 'The bench rig of tees and tubing becomes one machined acrylic manifold. Line water runs in the upper level. Sample and drain water run in the lower level, so paths can cross without mixing.',
    points: ['Tee A splits off a "before" sample ahead of the filter', 'Tee B splits off an "after" sample behind it', 'Valves, sensors and the cell all screw into the top face'],
    cam: [12, 13, 12], target: [0, 2, -0.6], explode: 1, lid: false, xray: true, focus: ['manifold'], ghost: ['board', 'nano', 'ads1', 'ads2', 'opa', 'ledq', 'power', 'drivers', 'conn'],
  },
  {
    id: 'water', short: 'Water paths', tier: 'SEFH',
    title: 'One cycle, two samples, one cell',
    body: 'V before opens and unfiltered water purges the cell. After bubbles settle, the LED reads it. Then V after opens and filtered water takes its place in the same cell. Removal is 1 minus after over before, per channel.',
    points: ['Amber: before the filter. Cyan: after the filter', 'Repeats every 5 to 10 liters of use', 'Removal ratio cancels LED drift and window fouling'],
    cam: [-2, 15, 13], target: [0, 2, -0.5], explode: 1, lid: false, xray: true, focus: ['vb', 'va', 'cell'], ghost: ['board', 'nano', 'ads1', 'ads2', 'opa', 'ledq', 'power', 'drivers', 'conn'],
  },
  {
    id: 'cell', short: 'Optical cell', tier: 'SEFH',
    title: 'Inside the shared optical cell',
    body: 'The 860 nm LED shines across a 10 mm water path. PD1 straight across measures what gets through. PD2 at 90 degrees measures what particles scatter sideways. A reference photodiode watches the LED itself.',
    points: ['Scatter: the main turbidity signal, in calibrated units', 'Transmission vs scatter: carbon fines absorb, clay scatters', 'IR is invisible: the beam is drawn red here'],
    cam: [5.2, 5.4, 5.8], target: [2.9, 3.2, 1.3], explode: 1, lid: false, xray: true, focus: ['cell', 'led', 'pd1', 'pd2', 'pdref'], ghost: ['board', 'nano', 'ads1', 'ads2', 'opa', 'ledq', 'power', 'drivers', 'conn', 'cell'],
  },
  {
    id: 'sensors', short: 'Pressure and flow', tier: 'SEFH',
    title: 'Pressure, flow and temperature',
    body: 'P1 and P2 read line pressure on both sides of the filter. Divided by flow, the drop is the filter resistance: it climbs as the block clogs and falls suddenly if water finds a bypass. Temperature corrects both the LED and water viscosity.',
    points: ['Resistance = (P1 − P2) / flow, temperature corrected', 'Flow pulses also count liters for every curve', 'P1 and P2 auto-zero against each other at no flow'],
    cam: [-8, 10, 9], target: [-1.5, 2.6, -2], explode: 1, lid: false, xray: true, focus: ['p1', 'p2', 'flow', 'temp'], ghost: ['board', 'nano', 'ads1', 'ads2', 'opa', 'ledq', 'power', 'drivers', 'conn'],
  },
  {
    id: 'tests', short: 'SEFH tests', tier: 'SEFH',
    title: 'Active tests for SEFH',
    body: 'Three extra measurements reuse the same hardware. A salt pulse times how water moves through the block. A ping snaps the outlet shut and fits the pressure ringing. The fines vs clay ratio needs no new parts at all.',
    points: ['Salt pulse: septum on IN, conductivity pins on OUT', 'Ping: fast valve on OUT, pressure captured at kHz', 'Fines vs clay: absorption vs scatter from the existing cell'],
    cam: [11, 10, -10], target: [1, 2.4, -2.6], explode: 1, lid: false, xray: true, focus: ['salt', 'cond', 'vping'], ghost: ['board', 'nano', 'ads1', 'ads2', 'opa', 'ledq', 'power', 'drivers', 'conn'],
  },
  {
    id: 'isef', short: 'ISEF add-ons', tier: 'ISEF',
    title: 'Planned for ISEF',
    body: 'Each add-on catches a failure the base unit misses. Organics break through a carbon block first, chloramine last, and bacteria and channeling do not show up optically at all.',
    points: ['v6: inline 365 nm fluorescence and a chloramine chemiresistor', 'v7: lensless holographic imaging pod with ML', 'v8: biofilm impedance coupon and piezo flow noise'],
    cam: [16, 12, 12], target: [2.5, 2.8, 0], explode: 1, lid: false, xray: true, focus: ['uv', 'chem', 'coupon', 'piezo', 'pod'], ghost: ['board', 'nano', 'ads1', 'ads2', 'opa', 'ledq', 'power', 'drivers', 'conn'], isef: true,
  },
  {
    id: 'pitcher', short: 'Pitcher adapter', tier: 'SEFH',
    title: 'Adapting it for gravity pitchers',
    body: 'A pitcher has no line pressure and no place for tees. The left bay takes a pump cartridge instead: a peristaltic pump pulls a fixed volume from the pitcher reservoir (before) and the filtered chamber (after) into the same cell.',
    points: ['Same cell, board and firmware cycle', 'Pump moves a fixed volume per turn, so no flow meter needed', 'Pressure channels go idle in pitcher mode'],
    cam: [-17, 9, 9], target: [-6.5, 2.6, 1], explode: 0.35, lid: true, xray: false, focus: ['pbay', 'pump'], pitcher: true,
  },
]
