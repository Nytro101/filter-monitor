/* =====================================================================
   BUILD GUIDE CONTENT
   Each step: goal (one line), do (short actions), tip, check, and
   optional deeper sections that stay folded until opened.
   ===================================================================== */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const H = id => `<button type="button" class="hole" data-hole="${id}">${holeLabel(id)}</button>`;
const P = (ref, t) => `<button type="button" class="show" data-sel="${ref}">${t || ref}</button>`;
const Wr = id => { const w = WIRES.find(x => x[0] === id); const c = w ? NETS[w[3]].color : '#888'; return `<button type="button" class="wchip" data-wire="${id}"><i style="background:${c}"></i>${id}</button>`; };
const sw = net => `<i class="swatch" style="background:${NETS[net].color}"></i>`;
function codeBlock(title, src, id) {
  return `<div class="codewrap"><header><span>${title}</span><button type="button" class="btn" data-copy="${id}">Copy code</button></header><pre id="code-${id}">${esc(src)}</pre></div>`;
}
const CODES = { adc: CODE_ADC, blink: CODE_BLINK, bench: CODE_BENCH, csv: CODE_CSV };
const fmtV = v => (v === null || v === undefined) ? 'open' : v.toFixed(3) + ' V';
const fmtI = a => a >= 1e-3 ? (a * 1e3).toFixed(2) + ' mA' : a >= 1e-6 ? (a * 1e6).toFixed(1) + ' µA' : (a * 1e9).toFixed(1) + ' nA';
const fmtR = r => r >= 1e6 ? (r / 1e6) + ' MΩ' : r >= 1e3 ? (r / 1e3) + ' kΩ' : r + ' Ω';
const ul = a => `<ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>`;

const STEPS = [
  { n: '0', label: 'Overview', pdf: 'Guide p. 1–4', title: 'What you are building', sub: 'A filter health monitor',
    cam: { refs: ['BB', 'H1', 'CUV'], dir: [0.55, 0.55, 1] }, prog: 'csv', parts: [],
    goal: 'A small box that sits beside a home water filter and measures how well the filter still works, liter by liter.',
    custom: () => `<div class="howit">
        <div><b>1</b><span>It draws water from <em>before</em> and <em>after</em> the filter, on its own.</span></div>
        <div><b>2</b><span>Three modules test each sample.</span></div>
        <div><b>3</b><span>Each module gives a removal %: 1 − after ÷ before.</span></div>
        <div><b>4</b><span>The filter’s health is its weakest module. It fails when any module drops below its line.</span></div></div>
      <div class="modrow">
        <div class="mod"><i style="background:var(--c-part)"></i><b>Particles</b><span>IR light through the water; a side sensor sees what particles scatter</span></div>
        <div class="mod"><i style="background:var(--c-cl)"></i><b>Chlorine</b><span>DPD turns water pink; green light measures how pink</span></div>
        <div class="mod"><i style="background:var(--c-mp)"></i><b>Microplastics</b><span>Nile Red makes plastic glow; a camera counts it</span></div></div>
      <h3>Part 1 · Base unit on a breadboard</h3>
      <p class="muted" style="margin-top:-4px">The particle sensor. Start here; everything else builds on it.</p>
      <ol class="plan">${STEPS.slice(1, 14).map((s, i) => `<li><button type="button" data-step="${i + 1}"><span>${s.n}</span>${s.title}</button></li>`).join('')}</ol>
      <h3>Part 2 · Compact device and add-on modules</h3>
      <ol class="plan">${STEPS.slice(S2_FIRST, PRODUCT_STEP + 1).map((s, i) => `<li><button type="button" data-step="${i + S2_FIRST}"><span>${s.n}</span>${s.title}</button></li>`).join('')}</ol>
      <h3>Part 3 · Results and plan</h3>
      <ol class="plan">${STEPS.slice(DASH_STEP, PLAN_STEP + 1).map((s, i) => `<li><button type="button" data-step="${i + DASH_STEP}"><span>${s.n}</span>${s.title}</button></li>`).join('')}</ol>
      <p class="muted">Each step lists its parts, a short to-do list, and where it applies a <b>Check it</b> button that shows what your real bench should read.</p>`,
    more: [
      ['4 things to know before the base unit', () => ul([
        'The straight-through sensor will likely max out at 3.3 V once it is in the printed holder. Step 9 shows the fix: swap R6 from 10 kΩ to 2.2 kΩ.',
        'The side sensor barely moves for clear water at 100 kΩ. For low-turbidity work, switch to 1 MΩ after the light shielding is in.',
        'In the Arduino IDE keep Tools › Pin Numbering on “By Arduino pin”, or the LED code drives the wrong pin.',
        'Some breadboards split each power rail in the middle. Step 1 checks for it.'])],
      ['Key numbers', () => `<div class="facts"><div class="fact"><span>Light</span><strong>860 nm IR</strong></div><div class="fact"><span>Beam</span><strong>±3°</strong></div><div class="fact"><span>Water path</span><strong>10 mm</strong></div><div class="fact"><span>LED current</span><strong>≈27 mA</strong></div><div class="fact"><span>ADC step</span><strong>125 µV</strong></div><div class="fact"><span>New reading</span><strong>every 1.8 s</strong></div></div>`],
      ['About the simulation', () => `<p>Every part uses its datasheet values. The light model is simplified, so treat the numbers as a guide to what should happen and roughly how big. Your own bench readings are the real values.</p>`]
    ] },

  { n: 'S', label: 'Safety', pdf: 'Guide §3', title: 'Check part directions', sub: 'Before anything gets power',
    cam: { tray: true }, prog: 'none', parts: ['U3', 'Q1', 'D1', 'PD1'], meter: ['ot'],
    goal: 'Four parts only work one way round. Find which way now.',
    do: [
      '<b>Photodiode:</b> hold it under a lamp, meter on DC volts. A <b>positive</b> reading means red is on the anode.',
      '<b>IR LED:</b> the flat edge on the rim is the cathode (−). The long leg is the anode (+).',
      '<b>Transistor:</b> flat face toward you, legs down. Left to right: <b>E · B · C</b>.',
      '<b>Op-amp chip:</b> the small dot is pin 1. It lines up with the “1” on the adapter board.'
    ],
    tip: 'Always unplug USB before you touch a wire or a part.',
    check: 'Each part reads correctly in one direction only.',
    more: [
      ['Try the meter test', () => otWidget()],
      ['Safety rules', () => ul(['The Arduino uses 3.3 V. Never connect 5 V to its pins.', 'Do not look into the IR LED. You cannot see 860 nm well, so your eye gives no warning.', 'Unplug right away if anything gets hot or smells, or USB keeps disconnecting.'])]
    ] },

  { n: '1', label: 'Power', pdf: 'Guide §5', title: 'Power rails', sub: '3.3 V and ground on both sides',
    cam: { refs: ['U1', 'J1', 'J2', 'J3', 'J4', 'N+4', 'F+62'], dir: [0.15, 0.95, 0.9] }, prog: 'none', parts: ['BB', 'U1', 'J1', 'J2', 'J3', 'J4'], meter: ['rail', 'railF'],
    goal: 'Put the Arduino on the board and give both sides 3.3 V and ground.',
    do: [
      () => `Press the ${P('U1', 'Arduino')} into the middle of the board, USB end at column 1. Front pins in row d, columns 3 to 17.`,
      () => `${Wr('J1')} red: ${H('a4')} to ${H('N+4')}`,
      () => `${Wr('J2')} black: ${H('a16')} to ${H('N-16')}`,
      () => `${Wr('J3')} red and ${Wr('J4')} black at the right end join the front rails to the back rails.`,
      'Plug in USB and press <b>Check it</b>.'
    ],
    tip: 'If the red or blue rail line has a break halfway, add a short wire across the break.',
    check: 'Both rails read about 3.3 V.',
    more: [['Real-world notes', () => ul(['Use the 3V3 pin. Leave VBUS (5 V) unused.', 'Use a USB-C cable that carries data, or the IDE will not see the board.', 'With power off, column 1 to column 63 on each rail should beep in continuity mode.'])]] },

  { n: '2', label: 'ADC', pdf: 'Guide §6', title: 'Add the ADC', sub: 'The part that reads the sensors',
    cam: { refs: ['U1', 'U2', 'J5', 'J6', 'J7', 'J8'], dir: [0.1, 0.95, 0.85] }, prog: 'adc', parts: ['U2', 'J5', 'J6', 'J7', 'J8'],
    goal: 'Add the ADS1115 and confirm the Arduino can talk to it.',
    do: [
      'Unplug USB.',
      () => `Push the ${P('U2', 'ADS1115')} pins into row c, columns 22 to 31.`,
      () => `${Wr('J5')} power: ${H('b22')} to ${H('N+22')}`,
      () => `${Wr('J6')} ground: ${H('a23')} to ${H('N-23')}`,
      () => `${Wr('J7')} data (SDA): ${H('b10')} to ${H('b25')}`,
      () => `${Wr('J8')} clock (SCL): ${H('a11')} to ${H('a24')}`,
      'Plug in, upload the ADC test code, open Serial Monitor at 115200.'
    ],
    tip: 'Install the “Adafruit ADS1X15” library and pick the board “Arduino Nano ESP32” first.',
    check: 'Serial Monitor says ADC FOUND.',
    more: [['Code', () => codeBlock('ADC test', CODE_ADC, 'adc')],
      ['If ADC FOUND never appears', () => ul(['The Nano ESP32 drops text printed before Serial Monitor opens. Add <code>while (!Serial &amp;&amp; millis() &lt; 3000) {}</code> after <code>Serial.begin()</code>.', 'Check that SDA and SCL are not swapped.', 'The A0 number wandering around is normal right now.'])]] },

  { n: '3', label: 'IR LED', pdf: 'Guide §7', title: 'IR light source', sub: 'The Arduino switches the LED',
    cam: { refs: ['Q1', 'R1', 'R2', 'R3', 'D1', 'STAND', 'J10', 'a52'], dir: [0.1, 0.9, 1] }, prog: 'blink', parts: ['Q1', 'R2', 'R3', 'R1', 'D1', 'J9', 'J10'], meter: ['r1'],
    goal: 'Wire the LED so pin D6 can turn it on and off.',
    do: [
      'Unplug USB.',
      () => `${P('Q1', 'Transistor')} into ${H('e55')} ${H('e56')} ${H('e57')}, flat face toward you.`,
      () => `${Wr('J10')}: ${H('a55')} to ${H('N-55')}`,
      () => `${P('R2', '1 kΩ')} from ${H('b52')} to ${H('b56')}, then ${Wr('J9')} from ${H('i9')} (D6) to ${H('a52')}.`,
      () => `${P('R3', '100 kΩ')} from ${H('d56')} to ${H('d55')}.`,
      () => `${P('R1', '68 Ω')} from ${H('N+59')} to ${H('a59')}.`,
      () => `${P('D1', 'IR LED')}: long leg wire to ${H('b59')}, short leg wire to ${H('a57')}.`,
      'Plug in and upload the blink code.'
    ],
    tip: 'Tools › Pin Numbering must stay on “By Arduino pin”. Otherwise pin 6 means a different pin and the LED stays dark.',
    check: 'Serial shows IR ON / IR OFF, and the meter across the 68 Ω reads about 1.85 V when on.',
    more: [['Code', () => codeBlock('IR blink test', CODE_BLINK, 'blink')],
      ['Why these numbers', () => ul(['LED current ≈ 27 mA. The LED is rated for 100 mA, so this is safe.', '1.85 V across 68 Ω means 27 mA. That is how to check the LED without seeing it.', 'A phone camera may show a faint purple glow. No glow does not mean it is broken; trust the meter.'])]] },

  { n: '4A', label: 'Solder', pdf: 'Guide §8A', title: 'Solder the op-amp', sub: 'Tiny chip onto its adapter',
    cam: { refs: ['U3'], dir: [0.35, 0.9, 0.8], minR: 14 }, prog: 'none', parts: ['U3'], meter: ['cont', 'contN'],
    goal: 'Solder the small MCP6072 chip onto its breadboard adapter.',
    do: [
      'Line up the chip dot with the “1” on the adapter.',
      'Add flux. Solder pin 1 only.',
      'Check all 8 legs sit on their pads. Reheat and nudge if not.',
      'Solder pin 5 (opposite corner), then the other six.',
      'Solder the 8 header pins underneath.'
    ],
    tip: 'Watch for solder bridging two legs. Wick it away if it does.',
    check: 'Each leg beeps to its own pin. Neighbors do not beep.',
    more: [['Replay the animation', () => `<button type="button" class="btn" data-act="resolder">Replay soldering</button>`],
      ['Tips', () => ul(['Legs are 1.27 mm apart. Use a fine tip, lots of flux, and a magnifier or phone camera.', 'A bridge between pins 1 and 2 makes that channel read a fixed 1.65 V forever.'])]] },

  { n: '4B', label: 'Op-amp', pdf: 'Guide §8B–C', title: 'Power the op-amp', sub: 'And make the 1.65 V reference',
    cam: { refs: ['U3', 'R4', 'R5', 'C1', 'C2', 'C5', 'J11', 'J12', 'J14', 'J15'], dir: [0.05, 0.95, 0.75] }, prog: 'none', parts: ['U3', 'C1', 'C5', 'R4', 'R5', 'C2', 'J11', 'J12', 'J13', 'J14', 'J15'], meter: ['vref', 'pin8'],
    goal: 'Power the op-amp and build a steady half-voltage (1.65 V) for it.',
    do: [
      'Unplug USB.',
      () => `${P('U3', 'Adapter')} across the middle gap, pin 1 in ${H('e40')}.`,
      () => `Power: ${Wr('J11')} ${H('i40')} to ${H('F+39')}. Ground: ${Wr('J12')} ${H('a43')} to ${H('N-44')}.`,
      () => `${P('C1', '100 nF')} from ${H('j40')} to ${H('F-40')}. ${P('C5', '10 µF')} across the back rails at column 37.`,
      () => `${P('R4', '10 kΩ')} from ${H('F+47')} to ${H('j47')}. ${P('R5', '10 kΩ')} from ${H('i47')} to ${H('i48')}. ${Wr('J13')} ${H('j48')} to ${H('F-49')}.`,
      () => `${P('C2', '10 µF')}: + leg in ${H('h47')}, stripe leg in ${H('h48')}.`,
      () => `${Wr('J14')} ${H('g47')} to ${H('g43')} and ${Wr('J15')} ${H('f47')} to ${H('d42')}.`,
      'Plug in and measure.'
    ],
    tip: 'Electrolytic caps have a side: the stripe goes to ground.',
    check: 'VREF reads about 1.65 V. Pin 8 reads about 3.3 V.',
    more: [['Notes', () => ul(['1.634 to 1.666 V is normal with 1 % resistors.', 'Until the next steps, the op-amp outputs may sit at 0 V or 3.3 V. That is expected.', 'C5 is the 10 µF the guide lists for rail smoothing.'])]] },

  { n: '5', label: 'Sensor 1', pdf: 'Guide §9', title: 'Straight-through sensor', sub: 'Measures light that passes through',
    cam: { refs: ['U3', 'R6', 'C3', 'D1', 'PD1', 'J16'], dir: [0.1, 0.7, 1] }, prog: 'bench', parts: ['PD1', 'R6', 'C3', 'J16'], meter: ['a0'],
    goal: 'Add the first photodiode and see it react to the LED.',
    do: [
      'Unplug USB.',
      () => `${P('PD1', 'Photodiode')}: cathode wire to ${H('a41')}, anode wire to ${H('N-45')}.`,
      () => `${P('R6', '10 kΩ')} from ${H('c40')} to ${H('c41')}.`,
      () => `${P('C3', '47 pF')} from ${H('b40')} to ${H('b41')}.`,
      () => `${Wr('J16')}: ${H('a40')} to ${H('a28')} (ADC A0).`,
      'Plug in, upload the bench code, point the LED at the sensor from about 15 cm.'
    ],
    tip: 'Too close and the reading maxes out at 3.3 V. Start far, then move closer.',
    check: 'A0 changes clearly when the LED turns on, and never sits at 0 V or 3.3 V.',
    more: [['Try it: move the LED', () => benchTWidget()],
      ['Code', () => codeBlock('Bench test code', CODE_BENCH, 'bench')],
      ['Why it maxes out', () => `<p>Output = 1.65 V + current × R6, and it cannot go past about 3.28 V. With 10 kΩ that limit is about 163 µA of sensor current, which the LED reaches at about 9 cm. In the printed holder it gets more light still, which is why Step 9 lowers R6.</p>
        <div class="tblwrap"><table><thead><tr><th>R6</th><th>Max current</th><th>Cap needed</th></tr></thead><tbody>${RF_A_OPTS.map(([rf]) => `<tr><td class="num">${fmtR(rf)}</td><td class="num">${fmtI(1.63 / rf)}</td><td class="num">${(cfMin(rf) * 1e12).toFixed(0)} pF (fit ${(cfOf(rf) * 1e12).toFixed(0)})</td></tr>`).join('')}</tbody></table></div>`]] },

  { n: '6', label: 'Sensor 2', pdf: 'Guide §10', title: 'Side (90°) sensor', sub: 'Measures light bounced sideways',
    cam: { refs: ['U3', 'R7', 'C4', 'J17', 'PD2', 'TARGET', 'D1'], dir: [0.1, 0.75, 1] }, prog: 'bench', parts: ['PD2', 'R7', 'C4', 'J17'], meter: ['a1'],
    goal: 'Add the second photodiode and see it react to cloudy water.',
    do: [
      'Unplug USB.',
      () => `${P('PD2', 'Photodiode')}: cathode wire to ${H('j42')}, anode wire to ${H('F-44')}.`,
      () => `${P('R7', '100 kΩ')} from ${H('g41')} to ${H('g42')}.`,
      () => `${P('C4', '47 pF')} from ${H('h41')} to ${H('h42')}.`,
      () => `${Wr('J17')}: ${H('i41')} to ${H('b29')} (ADC A1).`,
      'Plug in. Hold a vial of milky water in the beam with the sensor beside it.'
    ],
    tip: 'Use milky water as the test. A white card bounces so much light it maxes out.',
    check: 'A1 goes up with milky water in the beam and back down without it.',
    more: [['Try it: change the target', () => benchSWidget()],
      ['Why the signal is small', () => ul(['Only a tiny bit of light bounces sideways. Clear water moves A1 by about 2 counts at 100 kΩ.', 'For low cloudiness, use 1 MΩ later, after shielding. Room light would max it out now.'])]] },

  { n: '7', label: 'Test rig', pdf: 'Guide §11', title: 'Cuvette and light shield', sub: 'Test the layout by hand',
    cam: { refs: ['JIG', 'CUV', 'D1', 'PD1', 'PD2'], dir: [0.15, 0.8, 1] }, prog: 'bench', parts: ['JIG', 'CUV'],
    goal: 'Build a quick cardboard holder to prove the layout works before 3D printing.',
    do: [
      'Cuvette in the middle. LED on one side, sensor 1 straight across, sensor 2 at the side (90°).',
      'Black foamboard around it, with 3 mm holes on the beam line.',
      'Fill the cuvette at least 25 mm high. Mark one corner so it always goes in the same way.',
      'Tape over light leaks. Test clear water, then cloudy water, a few times.'
    ],
    tip: 'Wipe the cuvette. A fingerprint on the beam path changes the reading.',
    check: 'Cloudy water always reads different from clear, and reinserting stays within about 10 %.',
    more: [['Try it: samples', () => sampleWidget(true)]] },

  { n: '8', label: 'Print', pdf: 'Guide §12', title: 'Print the holder', sub: 'After the cardboard test works',
    cam: { refs: ['H1', 'PRINTER'], dir: [0.45, 0.6, 1] }, prog: 'none', parts: ['H1'],
    goal: '3D print a holder that locks everything in place.',
    do: [
      'Measure the cuvette width with calipers.',
      'In Optical_Holder_V1.scad set <code>cuvette_side</code> to that number.',
      'Print in black PLA or PETG: 0.2 mm layers, 3 to 4 walls, 25 to 35 % infill.',
      'Test the fit dry. The cuvette should slide in without force.'
    ],
    tip: 'Print a 5 mm-tall test ring of just the slot first. It saves a full reprint.',
    check: 'Print done and the cuvette fits.',
    more: [['Your slot size', () => `<div class="ctl"><label for="cuvSide">Measured cuvette width <span>${S.cuvSide.toFixed(2)} mm → slot ${(S.cuvSide + 0.4).toFixed(2)} mm</span></label><input type="range" id="cuvSide" min="12.2" max="12.8" step="0.01" value="${S.cuvSide}"></div><p><button type="button" class="btn" data-act="print">Replay print</button> <span class="muted mono" id="printStat"></span></p>`],
      ['Gotchas', () => ul(['The first layers squish inward, so the slot bottom can be tighter than the top.', 'Some black plastic lets IR through. If sensor 1 still sees the LED through a 2 mm wall, wrap the holder in black tape.'])]] },

  { n: '9', label: 'Assemble', pdf: 'Guide §13', title: 'Final assembly', sub: 'Everything into the holder',
    cam: { refs: ['H1', 'D1', 'PD1', 'PD2', 'CUV', 'U3'], dir: [0.3, 0.75, 1] }, prog: 'bench', parts: ['H1', 'D1', 'PD1', 'PD2', 'CUV'],
    goal: 'Move the LED, both sensors and the cuvette into the printed holder.',
    do: [
      'Fix the holder next to the board so it cannot slide.',
      'LED into the left pocket until its rim stops it.',
      'Sensor 1 into the right pocket, sensor 2 into the front pocket, faces inward.',
      'Keep sensor wires short and away from the USB cable.',
      () => `Change ${P('R6', 'R6')} to <b>2.2 kΩ</b> and add a <b>10 pF</b> cap from ${H('d40')} to ${H('d41')}.`,
      'Insert the cuvette, tape any light leaks, and re-test.'
    ],
    tip: 'Tape the sensor wires to the bench so they cannot tug the sensors.',
    check: 'Reinserting the cuvette repeats within 3 % (sensor 1) and 10 % (sensor 2).',
    more: [['Try it: R6 value and samples', () => rfSelect('A') + sampleWidget(true)],
      ['Optional current monitor (INA219)', () => `<div class="seg"><button type="button" data-ina="0" aria-pressed="${!S.showINA}">Leave it out</button><button type="button" data-ina="1" aria-pressed="${S.showINA}">Show it</button></div>
        ${S.showINA ? `<p class="muted" style="margin-top:8px">Pins in row h, columns 54 to 59. ${Wr('J18')} power, ${Wr('J19')} ground, ${Wr('J20')} SCL, ${Wr('J21')} SDA. Leave VIN+ and VIN− open for now.</p>` : ''}`]] },

  { n: '10', label: 'Firmware', pdf: 'Guide §14', title: 'Load the final code', sub: 'Live readings to your computer',
    cam: { refs: ['BB', 'H1', 'CUV'], dir: [0.4, 0.7, 1] }, prog: 'csv', parts: [],
    goal: 'Upload the real program and watch the readings stream in.',
    do: [
      'Upload the final code (button below).',
      'Open Serial Monitor at 115200. A new line arrives about every 1.8 seconds.',
      'Watch <b>trans_delta</b> (straight) and <b>scatter_delta</b> (side). Those are your signals.',
      'Let it warm up 2 minutes before you record anything.'
    ],
    tip: 'These are raw numbers. Do not call them NTU until you calibrate.',
    check: 'Lines stream, both deltas are positive, nothing maxes out.',
    more: [['Code', () => codeBlock('Final firmware', CODE_CSV, 'csv')],
      ['Reading the columns', () => ul(['<b>_off</b>: LED off. About 13,200 means the resting 1.65 V.', '<b>_on</b>: LED on.', '<b>_delta</b>: on minus off. Room light cancels out here.', 'Open the <b>Plotter</b> tab in the serial window to see it as a graph.'])]] },

  { n: '✓', label: 'Final test', pdf: 'Guide §15', title: 'Final check', sub: 'Ready for experiments?',
    cam: { refs: ['BB', 'H1'], dir: [0.4, 0.75, 1] }, prog: 'csv', parts: [],
    goal: 'Twelve checks. All green means the hardware is done.',
    custom: () => `<p><button type="button" class="btn primary big" data-act="accept">Run all checks</button></p>
      <ul class="checklist" id="acceptList">${ACCEPT.map((a, i) => `<li><span id="acc${i}"><span class="pill warn">…</span></span><div>${a[0]}<small>${a[1]}</small></div></li>`).join('')}</ul>
      <details class="more"><summary>Failing “No output stuck at a rail”?</summary><div>R6 is still 10 kΩ. Switch it to 2.2 kΩ:${rfSelect('A')}</div></details>` },

  { n: '?', label: 'Help', pdf: 'Guide §16–17', title: 'Something wrong?', sub: 'Find the problem fast',
    cam: { refs: ['BB', 'H1'], dir: [0.4, 0.75, 1] }, prog: 'csv', parts: [],
    goal: 'Pick the symptom. The model shows what that mistake looks like.',
    custom: () => `<div class="symptoms">${TROUBLE.map(t => `<div class="sym"><b>${t[0]}</b><span>${t[1]}</span>${t[3] ? `<button type="button" class="btn" data-fault="${t[3]}">Show me</button>` : ''}</div>`).join('')}</div>
      ${S.fault !== 'none' ? faultWidget() : ''}
      <div class="tipbox"><b>Rule of thumb:</b> if it breaks, undo the newest step and go back to the last check that passed.</div>
      <details class="more"><summary>What comes after the build</summary><div><ol><li>Check stability with one fixed sample.</li><li>Pick a calibration method with your professor.</li><li>Compare both sensors across known particle levels.</li><li>Test whether two sensors beat one.</li><li>Then start filter experiments.</li></ol></div></details>` }
];

const TROUBLE = [
  ['ADC not found', 'Power, ground, SDA = A4, SCL = A5, header solder, library installed.', 'Rewiring analog channels.', 'i2c'],
  ['IR LED seems dead', 'Transistor orientation, LED polarity, 68 Ω resistor, D6 in code, pin-numbering mode. Measure across R1.', 'Removing the LED resistor.', 'gpio'],
  ['Transmission stuck near 0 V', 'VREF, photodiode polarity, op-amp pins 1/2/3, ground short.', 'Raising LED current first.', 'pdrev'],
  ['Transmission stuck near 3.3 V', 'Too much light for 10 kΩ (most likely in the holder), or the feedback loop is open.', 'A larger feedback resistor.', 'norf'],
  ['Scatter signal tiny', 'Alignment and shielding first, then 1 MΩ feedback.', 'Assuming the photodiode is broken.', ''],
  ['Readings change when you touch the setup', 'Mechanical motion, ambient light, loose wires, unshielded high-impedance nodes.', 'Holding sensors by hand.', ''],
  ['Huge noise', 'Short photodiode wires, 100 nF at the op-amp, shielding, breadboard contacts.', 'Averaging thousands of bad samples.', ''],
  ['USB disconnects or resets', 'Possible short or excess current. Unplug and inspect rails and the LED branch.', 'Reconnecting repeatedly.', 'oprev'],
  ['Transistor gets hot', 'R1 missing or shorted. LED current far above 100 mA.', 'Touching it.', 'nor1'],
  ['LED weak, signals drift', 'Transistor in backwards (C and E swapped).', 'Raising the gain to compensate.', 'qflip'],
  ['VREF reads 0 V, LED dead', 'Split power rails not bridged.', 'Replacing parts.', 'split'],
  ['Clear water varies after reinsertion', 'Holder fit and orientation; mark the cuvette.', 'Calibrating before repeatability improves.', '']
];

/* acceptance tests: [title, criterion] (evaluated in ui.js) */
const ACCEPT = [
  ['3.3 V rail is stable', '3.25 to 3.35 V with the LED on and off'],
  ['VREF stays near 1.65 V', '1.60 to 1.70 V'],
  ['ADC is detected every boot', 'ACK at 0x48'],
  ['IR LED switches on and off', 'LED current 15 to 40 mA when on, 0 when off'],
  ['Transmission responds', 'trans_delta above 500 counts'],
  ['Scatter responds to a scattering change', 'cloudy minus clear above 10 counts'],
  ['No output stuck at a rail', 'all on/off readings between 0.05 V and 3.25 V'],
  ['Nothing gets hot', 'Q1 rise under 20 °C, LED under 100 mA, op-amp normal'],
  ['Reinsertion is repeatable', 'transmission spread under 3 % over 5 reinsertions'],
  ['Shielding cuts room light', 'room-light offset under 2 % of the open-bench value'],
  ['20 stable readings', 'transmission CV under 1 %, scatter CV under 5 %'],
  ['Wires and sensors stay fixed', 'manual check: nothing moves during a run']
];
