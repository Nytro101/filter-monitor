/* ---------------- device guide steps ---------------- */
const pre = s => `<pre class="mono" style="background:var(--code-bg);padding:10px 12px;border-radius:10px;overflow:auto;white-space:pre-wrap;margin:6px 0 10px">${s}</pre>`;
const nums = a => `<ol class="todo">${a.map((x, k) => `<li><span class="tick" aria-hidden="true"><span>${k + 1}</span></span><div>${x}</div></li>`).join('')}</ol>`;
const tbl = (rows, head) => `<div class="tblwrap"><table>${head ? `<thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${i && /^[≈$\d]/.test(c) ? ' class="num"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const S2STEPS = [
  { n: 'D1', label: 'Base', pdf: 'Device', title: 'Base, flow cell and before/after valve', sub: 'Stage 1 shrinks to a 22 mm block',
    cam: { refs: ['BASE', 'V0', 'FILT', 'JUG'], dir: [0.3, 0.8, 1] }, prog: 'none', parts: ['BASE', 'V0', 'FILT', 'JUG'],
    goal: 'Move Stage 1 into a small printed flow cell, and give the device two water sources: before the filter and after it.',
    do: [
      'Print the black base (120 × 90 mm) and the Stage 1 flow cell (two glass windows, 10 mm water path).',
      () => `${P('BASE', 'SFH 4550')} in the left face, BPW34 PD1 in the right face, BPW34 PD2 in the front face (90°).`,
      'Two inlet ports on the left edge: rear = after (filter), front = before (jug). USB-C beside them.',
      () => `${P('V0', 'V0 pinch valve')} picks the source. Unpowered = filter, powered = before jug.`,
      () => `Bulkhead near the base of the ${P('FILT', 'pitcher')}’s lower chamber, tube to the rear inlet. Dip tube from the ${P('JUG', 'before jug')} to the front inlet.`
    ],
    tip: 'Every reading is taken twice, before and after the filter. Removal % = 1 − after ÷ before. That cancels batch-to-batch changes in the water.',
    more: [['Why it is much smaller than the bench version', () => ul(['Flow cell instead of cuvette + 50 mm holder.', 'Micro pumps and pinch valves instead of full-size ones.', 'Flow meter removed: peristaltic pumps move a fixed volume per second.', 'Rinse uses filtered sample water, so no DI bottle.', 'One USB-C PD charger replaces the 12 V brick.'])],
      ['Where the before water comes from', () => ul(['Each aging batch is 10 L of tap water with a recorded kaolin dose (and microplastic spike on spike days).', 'Pour about 1.5 L of the same batch into the before jug, the rest into the pitcher.', 'The pitcher and the jug then hold the same water, one filtered and one not.'])]] },
  { n: 'D2', label: 'Fluidics', pdf: 'Device', title: 'Pump, valves and waste', sub: 'One sample pump, two valves, one waste bottle',
    cam: { refs: ['BASE', 'P1', 'V1', 'V2', 'WASTE'], dir: [0.15, 1.1, 0.9] }, prog: 'none', parts: ['P1', 'V1', 'V2', 'WASTE'],
    goal: 'Water path: V0 → sample pump → Stage 1 → V1 → (chlorine module and drain, or microplastic cell) → V2 → (drain or waste).',
    do: [
      () => `${P('P1', 'Kamoer NKCP-S08')} sample pump between V0 and Stage 1.`,
      () => `${P('V1', 'V1')} after Stage 1: unpowered → chlorine module → back drain, powered → microplastic cell.`,
      () => `${P('V2', 'V2')} after the cell: powered → right drain, unpowered → waste bottle.`,
      () => `${P('WASTE', 'Waste bottle')} clips on the right side; tube ends above its opening (air gap).`,
      'Both drain outlets join outside into one tube to a sink or bucket.'
    ],
    tip: 'Calibrate P1 once: run it 60 s into a measuring cylinder, record mL/s. That replaces the flow meter.',
    more: [['What goes where', () => tbl([['Drinking water', 'Never enters the device'], ['Stage 1 and microplastic samples', 'Drain'], ['Chlorine test (after reagent)', 'Drain: DPD at this dose is a tiny amount, same as a pool test kit. Send it to waste instead if your teacher prefers.'], ['Nile Red dose and rinse', 'Waste bottle → school chemical waste']])],
      ['Valves cost a lot: List B skips them', () => `<p>Cole-Parmer 3-way pinch valves (48524-93) are about US$480 each and draw 8 W, so each needs a MOSFET and the box needs a fan. List B removes all three: every line gets its own cheap peristaltic pump, and a stopped pump seals its line. Run the salt carryover test and a 1-hour leak test to prove it.</p>`]] },
  { n: 'D3', label: 'Chlorine', pdf: 'Add-on', title: 'Chlorine module', sub: 'DPD color test, read with green light',
    cam: { refs: ['CLM', 'V1'], dir: [0.35, 0.85, -1], minR: 34 }, prog: 'none', parts: ['CLM'],
    goal: 'A clip-on module on V1’s drain line measures total chlorine in every before and after sample.',
    do: [
      'Print the clip-on body: a 10 mm flow cell with two glass windows, a reagent bottle holder and a pump bay. It hooks onto the back of the base.',
      () => `${P('CLM', 'Kingbright WP7113ZGC')} green LED (525 nm) on one window, BPW34 (PD3) straight across on the other.`,
      'PD3 → second MCP6072, same amplifier circuit as Stage 1 → ADS1115 A2 (the spare channel).',
      'Reagent pump P3 (Kamoer NKP, 12 V) from a 15 mL bottle of DPD reagent into a tee just before a short mixing coil.',
      'Each test: blank reading with green on → dose reagent and push 1 mL → wait 3 min → read again.'
    ],
    tip: 'Many Houston-area utilities disinfect with chloramine, which only shows up as total chlorine. Use the DPD total chlorine reagent, and check your utility’s water quality report.',
    more: [['The math', () => `<p>Absorbance A = log10(blank ÷ reading). In this range A rises in a straight line with chlorine, so a calibration line turns A into mg/L.</p>${pre('removal_cl = 1 − Cl_after ÷ Cl_before')}`],
      ['Calibrate it', () => ul(['Make standards from diluted unscented bleach: 0, 0.5, 1, 2 and 4 mg/L.', 'Check each with a commercial test (a Hach pocket colorimeter if your school has one, or test strips).', 'Fit A against mg/L. Report the slope, the intercept and R².'])],
      ['Reagent life (bench test this first)', () => ul(['Reagent made from Hach 2105669 DPD total chlorine pillows dissolved in DI water. Target ratio: one pillow per 10 mL of sample, scaled to the cell volume.', 'Mixed DPD slowly turns pink on its own in air and light. Store it dark and capped.', 'Every day: run the blank with reagent in DI water. If it drifts, make fresh reagent sooner. Log how many days it lasts.'])]] },
  { n: 'D4', label: 'Microplastic cell', pdf: 'Add-on', title: 'Microplastic cell and dye', sub: '13 mm membrane, camera on top',
    cam: { refs: ['CELL', 'DYE'], dir: [0.4, 0.9, 1], minR: 30 }, prog: 'none', parts: ['CELL', 'DYE'],
    goal: 'A 24 mm cell holds a 13 mm membrane under glass. LEDs and the camera sit in a 30 mm tower above it.',
    do: [
      () => `${P('CELL', 'Sterlitech black PCTE')} 10 µm, 13 mm membrane on the seat, glass window on top, O-ring seal.`,
      'LED ring: 3 Bivar UV5TZ-395-15 (UV), 3 Kingbright WP7113QBC/D (blue), 3 white LEDs behind a polarizer film. Each LED has its own ½ W resistor from 12 V.',
      'Arducam IMX477 Mini HQ (M12 mount) with an M12 macro lens, Thorlabs FGL530 longpass and a second polarizer at 90°. List B: Pi Camera v2 with its lens turned out, and an orange gel.',
      () => `${P('DYE', 'P2 dye pump')} (Kamoer NKP) from a 30 mL amber bottle of concentrate into the cell’s top port. Silicone tubing only.`
    ],
    tip: 'Dye: 100 µg/mL Nile Red (Sigma-Aldrich 72485) in pure DMSO in the bottle. 0.2 mL into the ≈1.8 mL of water already in the cell gives ≈10 µg/mL in 10% DMSO (Kaile et al. 2020). Gloves for every refill.',
    more: [['Camera check', () => ul(['M12 macro lenses for Pi-size cameras can focus about 1 cm from the subject, so the tower height is realistic. Test focus before printing it.', 'The camera polarizer passes roughly half the glow. Set the fixed exposure about 2× longer for the UV and blue photos.'])],
      ['The two things only a bench test can answer', () => ul(['How bright PE, PP, PET and PVC glow with this dye on your camera. Kaile et al. 2020 saw weaker staining of PVC, PP and nylon in water-based mixes, so compare against acetone once.', 'Whether staining works on particles already caught on the membrane. Run it once in a printed test cell.'])]] },
  { n: 'D5', label: 'Electronics', pdf: 'Device', title: 'Electronics stack', sub: 'Perfboard + Pi Zero, one USB-C power',
    cam: { refs: ['ELEC', 'BASE'], dir: [0.2, 1.1, 0.9] }, prog: 'none', parts: ['ELEC'],
    goal: 'Move the Stage 1 circuit onto a perfboard, add the chlorine amplifier and two driver chips, stack the Pi Zero on top.',
    do: [
      'Solder the Nano ESP32, ADS1115, first MCP6072 adapter and passives to a 58 × 40 mm perfboard, same wiring as the breadboard.',
      'Add the second MCP6072 for PD3 (chlorine) and run its output to ADS1115 A2.',
      'Two ULN2803A driver chips for pumps and LEDs, at the far end away from the op-amps. List A adds an IRLZ44N MOSFET + 1N5819 diode per valve (8 W each is too much for a ULN channel).',
      'Power: List A uses a 12 V 3 A supply (or a ≥45 W USB-C PD charger + Adafruit #5807 at 12 V) and a Pololu D24V22F5; List B uses a Mean Well 12 V 2 A adapter and a Pololu D24V10F5. Add an inline fuse, a 1N5822 reverse-polarity diode and a switch.',
      'Raspberry Pi Zero 2 W on 12 mm standoffs above the perfboard; Nano USB to the Pi; camera ribbon to the tower.'
    ],
    tip: 'The Nano never takes a Stage 1 or chlorine reading while a pump, valve or imaging LED is on.',
    more: [['Pin plan', () => tbl(INFO.ELEC.pins, ['Pin', 'Goes to'])],
      ['Messages between Pi and Nano', () => pre(`Pi → Nano   CMD,V0,BEFORE|AFTER   CMD,PURGE,30s   CMD,SAMPLE,2000
            CMD,V1,CELL|DRAIN   CMD,V2,DRAIN|WASTE   CMD,DYE,0.2mL
            CMD,REAGENT,0.15mL   CMD,PUSH,1mL   CMD,RINSE,10
            CMD,UV|BLUE|WHITE|GREEN,1|0
Nano → Pi   S1,before|after,trans_delta,scatter_delta
            CL,before|after,blank,read,A,total_Cl
            EVT,TRIGGER,...   EVT,VOLUME,mL   EVT,FAULT,WASTE_FULL`)]] },
  { n: 'D6', label: 'Classifier', pdf: 'Device', title: 'Classifier and validation', sub: 'Prove it before you trust it',
    cam: { refs: ['CELL'], dir: [0.3, 1.1, 0.8], minR: 22 }, prog: 'none', parts: ['CELL'],
    goal: 'Train the plastic vs natural model on known particles, then prove each module works.',
    do: [
      'Reference membranes through the cell: PE, PET, PVC, PP, cotton, cellulose, kaolin, chitin.',
      '<code>mp.py extract</code> each one into <code>reference.csv</code>, then <code>mp.py train</code>.',
      '<b>Recovery:</b> spike a known count of pre-dyed plastic, run a full cycle, count what comes back.',
      '<b>False positives:</b> natural particles only. <b>Blanks:</b> clean water every session.',
      '<b>Chlorine:</b> the standards from D3, read through the full cycle, not just by hand.',
      '<b>FTIR:</b> 10 to 20% of membranes, picked at random.'
    ],
    tip: 'Targets: microplastic recovery ≥ 85%, plastic vs natural ≥ 90%, blanks ≤ 2 particles, chlorine within ±0.1 mg/L of the reference.',
    more: [['Classifier code (copy to the Pi)', () => codeBlock('mp.py', CODE_MP, 'mp')], ['Install on the Pi', () => pre('sudo apt install -y python3-opencv python3-sklearn python3-joblib python3-serial')]] },
  { n: 'D7', label: 'Run', pdf: 'Device', title: 'Automatic cycle', sub: 'Before, after, three modules, no hands',
    cam: { refs: ['BASE', 'CELL', 'CLM', 'WASTE', 'FILT', 'JUG'], dir: [0.35, 0.8, 1] }, prog: 'none', parts: [],
    goal: 'Every run reads before and after water. Stage 1 and chlorine run every time; the microplastic test runs every 20 L.',
    custom: () => `<div class="checkcard"><div class="cctext"><b>Run one automatic cycle</b><span id="cycleState">Press play. About 45 to 60 minutes in real life, sped up here. Numbers match the Results page at ${Math.round(DASH.L)} L.</span></div><button type="button" class="btn primary" data-act="cycle">▶ Play</button></div>
      <ol class="todo phases">${CYCLE.map((c, i) => `<li data-phase="${i}"><span class="tick" aria-hidden="true"><span>${i + 1}</span></span><div><b>${c[1].replace(/_/g, ' ').toLowerCase()}</b><br><span class="muted">${c[2]}</span></div></li>`).join('')}</ol>
      <h3>The aging experiment</h3>
      ${nums(['6 cartridges: 3 carbon + ion exchange, 3 with a membrane. Two at a time.',
        '<b>Aging:</b> 10 L batches of tap water with a fixed, recorded kaolin dose. Same batch fills the pitcher and the before jug.',
        '<b>Every 20 L:</b> 2 L spiked with about 40 plastic particles/L (PE, PET, PVC, 30 to 300 µm). The microplastic test runs on its own.',
        'Continue to 125% of the rated capacity.',
        'Results page: removal % of each module against liters, for every cartridge.'])}`,
    tip: 'Weekly: refill the dye and DPD reagent, empty the waste, swap the membrane if its background is too bright.',
    more: [['What gets saved per run', () => pre('run_id, liters, source (before|after), trans_delta, scatter_delta, total_Cl, plastic_per_L, natural_per_L, blank, membrane_reuse, images')]] },
  { n: 'P', label: 'Product', pdf: 'Product', title: 'Finished device', sub: 'About 12 × 9 × 5 cm',
    cam: { refs: ['SHELL', 'WASTE', 'DYE', 'CLM', 'FILT', 'JUG'], dir: [0.6, 0.55, 1] }, prog: 'none', parts: ['SHELL'],
    goal: 'Everything in one small box beside the filter. The pitcher and jug behind it show the scale.',
    custom: () => `<p><button type="button" class="btn primary" id="shellBtn" data-act="shell">${PRD.shellOpen ? 'Close the shell' : 'Show inside'}</button></p>
      <div class="facts"><div class="fact"><span>Real size</span><strong>≈18×12×6.5 cm</strong></div><div class="fact"><span>Home unit parts</span><strong>≈$325 (List B)</strong></div><div class="fact"><span>Power</span><strong>1 USB-C</strong></div><div class="fact"><span>Upkeep</span><strong>weekly</strong></div></div>
      <h3>How it is used</h3>
      ${nums(['Tube from the filter outlet to the rear inlet, before jug to the front inlet.',
        'Stage 1 and chlorine run on before and after water every run.',
        'Every 20 L, or when scatter jumps, the microplastic test samples, stains, rinses and photographs on its own.',
        'The display shows the health score, liters used and the weakest module.',
        'Weekly: refill dye and reagent, empty the waste, swap the membrane if needed.'])}`,
    tip: 'Build the bench version first. The compact device is the second build, once Stage 1, the dye test and the DPD reagent test all pass.',
    more: [['Parts cost (checked Nov 2, 2026)', () => tbl([
        ['Parts inside one home unit, List B (no valves, Pi Camera v2, orange gel)', '≈ $325'],
        ['Parts inside one home unit, List A (3 lab pinch valves alone ≈ $1,440)', '≈ $2,000'],
        ['Whole project with spares, validation, chemicals and tools, List B', '≈ $1,080'],
        ['Whole project, List A', '≈ $2,930'],
        ['Running cost at home', '≈ $4–5 / month']]) + '<p class="muted">Full list with main and cheaper picks side by side is in the Parts tab and the components PDF.</p>']] }
];
STEPS.splice(STEPS.length - 1, 0, ...S2STEPS);
