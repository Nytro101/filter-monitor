/* =====================================================================
   DEVICE: compact automated monitor with add-on modules
   14 D1 base + flow cell + V0 · 15 D2 fluidics · 16 D3 chlorine
   17 D4 microplastic cell + dye · 18 D5 electronics · 19 D6 classifier
   20 D7 automatic cycle · 21 P product · 22 results · 23 plan · 24 help
   Device sits at the origin on a 120 × 90 mm base; mm units; −z is the back.
   ===================================================================== */
const S2_FIRST = 14, PRODUCT_STEP = 21, DASH_STEP = 22, PLAN_STEP = 23, S2_LAST = 23;
Object.assign(INFO, {
  FILT: { name: 'Filter under test ("after" water)', short: 'Filter (after)', kind: 'holder', step: 14, pn: 'e.g. Brita Standard pitcher (carbon + ion exchange, rated 40 gal / 151 L) and LifeStraw Home (membrane + carbon)',
    buy: 'Pour-through pitcher + 6 cartridges (3 carbon-only, 3 with a membrane)',
    role: 'The filter being aged. A small bulkhead near the base of the lower chamber feeds the device with filtered ("after") water.', specs: ['Gravity-fed, used the normal way', 'Shown for scale: the device is much smaller than the pitcher'] },
  JUG: { name: 'Before jug (same batch, unfiltered)', short: 'Before jug', kind: 'cuv', step: 14, pn: '2 L HDPE or glass bottle with a dip-tube cap',
    buy: 'Any clean 2 L bottle; drill the cap for a 1/8" tube',
    role: 'Holds a share of the same water batch that gets poured into the pitcher. The device measures it as the "before" sample, so every reading becomes a removal percentage.', specs: ['Refill from every new 10 L batch', 'Microplastic "before" count is run once per batch, since the batch does not change'] },
  V0: { name: 'V0 before/after selector valve', short: 'V0', kind: 'board', step: 14, pn: 'Cole-Parmer 3-way solenoid pinch valve 48524-93, 12 VDC, 1/16" ID × 1/8" OD tube (List A). List B replaces V0 with two pumps.',
    buy: '12 V 3-way pinch valve, ≈ US$480 each (checked Nov 2, 2026)',
    role: 'Picks which water the device draws: unpowered = filter outlet (after), powered = before jug.', specs: ['Fails safe to the filter side', 'Pinch valve: nothing inside touches the water', '8 W, 0.67 A at 12 V, continuous duty: driven by an IRLZ44N MOSFET + 1N5819 diode (too much for the ULN2803A)'] },
  BASE: { name: 'Base plate + Stage 1 flow cell', short: 'Stage 1 cell', kind: 'holder', step: 14, pn: 'Printed in black PETG; 2 glass windows (cut microscope slide)',
    buy: '3D-printed black base (120 × 90 mm) and flow cell with 2 glass windows',
    role: 'Stage 1 moved off the bench holder into a small sealed flow cell: same SFH 4550 at 860 nm, BPW34 straight across and at 90°, same 10 mm water path.', specs: ['Flow cell ≈ 22 × 18 × 18 mm', 'LED in the left face, PD1 in the right face, PD2 in the front face', 'Two inlet ports on the left edge: after (rear), before (front)'] },
  P1: { name: 'P1 sample pump', short: 'Sample pump', kind: 'board', step: 15, pn: 'Kamoer NKCP-S08, 12 V (≈17–50 mL/min); List B: generic 12 V peristaltic pump, 2 × 4 mm tube',
    buy: '12 V micro peristaltic pump',
    role: 'Pulls water through Stage 1 and the chlorine cell, pushes samples through the microplastic membrane, and rinses.', specs: ['Peristaltic: volume = run time × calibrated mL/s', 'No flow meter needed', 'Draws 200–300 mA at 12 V: fine on a ULN2803A channel', 'Real pumps are about 60–75 mm long; the 3D model draws them smaller'] },
  V1: { name: 'V1 drain / cell valve', short: 'V1', kind: 'board', step: 15, pn: 'Cole-Parmer 3-way solenoid pinch valve 48524-93, 12 VDC (List A)',
    buy: '12 V 3-way pinch valve, ≈ US$480',
    role: 'After Stage 1: unpowered → chlorine module and back drain, powered → microplastic cell.', specs: ['Fails safe to the drain', '8 W; MOSFET-driven', 'With V2 it stays on for the 40-minute SAMPLE phase: 16 W of heat, so valves mount outside the shell or get a fan'] },
  V2: { name: 'V2 drain / waste valve', short: 'V2', kind: 'board', step: 15, pn: 'Cole-Parmer 3-way solenoid pinch valve 48524-93, 12 VDC (List A). List B: a waste pump does this job.',
    buy: '12 V 3-way pinch valve, ≈ US$480',
    role: 'After the microplastic cell: powered → right drain, unpowered → sealed waste bottle.', specs: ['Fails safe to waste, so dye never reaches the drain', 'No wetted seals, so DMSO cannot attack it'] },
  WASTE: { name: 'Waste bottle, 100 mL', short: 'Waste', kind: 'cuv', step: 15, pn: '100 mL glass media bottle, vented cap + small vertical float switch',
    buy: '100 mL glass bottle, vented cap, float switch',
    role: 'Everything that touched dye or reagent. Tube ends above the opening (air gap).', specs: ['Float switch on D10 pauses the dye steps when full', 'Empty into school chemical waste'] },
  CLM: { name: 'Chlorine module (clip-on)', short: 'Chlorine module', kind: 'holder', step: 16, pn: 'Kingbright WP7113ZGC (525 nm) · Vishay BPW34 · Microchip MCP6072-E/SN · Kamoer NKP 12 V · Hach 2105669 DPD total chlorine pillows',
    buy: 'Printed clip-on body, 10 mm flow cell with glass windows, 15 mL reagent bottle',
    role: 'Measures total chlorine with the standard DPD color test. Reagent turns the water pink in proportion to chlorine; a green LED and photodiode read how much green light the pink water absorbs.', specs: ['Green LED 525 nm sits near the DPD color peak', 'PD3 → second MCP6072 → ADS1115 A2', 'Absorbance = log10(blank ÷ reading)', 'Total chlorine also catches chloramine'],
    pins: [['Green LED', 'D8 via second ULN2803A, from 12 V with a 470 Ω ½ W resistor (≈17 mA)'], ['PD3 amp output', 'ADS1115 A2'], ['P3 reagent pump', 'D9 via second ULN2803A']] },
  CELL: { name: 'Microplastic stain-and-image cell', short: 'Microplastic cell', kind: 'holder', step: 17, pn: 'Sterlitech black PCTE 10 µm, 13 mm · 316 stainless 100-mesh support disc · Bivar UV5TZ-395-15 · Kingbright WP7113QBC/D · Thorlabs FGL530 (List B: orange gel) · Arducam IMX477 Mini HQ M12, RobotShop RB-Adu-210 (List B: Pi Camera v2). Do not buy Arducam B0240: it is CS-mount.',
    buy: 'Printed cell, 13 mm black membranes, glass window, O-ring',
    role: 'Catches particles on a 13 mm membrane under a glass window, then stains, rinses and photographs them in place.', specs: ['Cell body ≈ 24 × 12 × 24 mm, tower ≈ 30 × 30 × 40 mm', 'LED ring: 3× 395 nm UV, 3× 465 nm blue, 3× white behind polarizer film; each LED has its own ½ W resistor from 12 V (UV 560 Ω ≈ 14 mA, others 470 Ω ≈ 17 mA)', 'A stainless mesh disc under the membrane keeps it flat', 'Camera: M12 macro lens, 530 nm longpass, polarizer at 90°'] },
  DYE: { name: 'P2 dye pump + 30 mL dye bottle', short: 'Dye', kind: 'cuv', step: 17, pn: 'Kamoer NKP 12 V · Nile Red (Sigma-Aldrich 72485) in DMSO · 30 mL amber glass bottle',
    buy: '12 V micro peristaltic pump, 30 mL amber glass bottle',
    role: 'Stores Nile Red as a 100 µg/mL concentrate in pure DMSO. Doses 0.2 mL into the water-filled cell, giving ≈10 µg/mL in 10% DMSO right where it is used.', specs: ['Mixed with water only at dose time: water-diluted Nile Red should not be stored more than a day', '30 mL ≈ 150 doses; keep dark, cap tight, replace monthly', 'Gloves when refilling: DMSO carries dye through skin'] },
  ELEC: { name: 'Electronics stack', short: 'Electronics', kind: 'board', step: 18, pn: 'Arduino Nano ESP32 ABX00083 · Adafruit ADS1115 #1085 · 2× MCP6072-E/SN · 2× ULN2803A (Adafruit #970) · 3× IRLZ44N + 1N5819 (List A valves) · Raspberry Pi Zero 2 W · List A: 12 V 3 A supply or ≥45 W USB-C PD + Adafruit #5807, Pololu D24V22F5 · List B: Mean Well GST25A12 12 V 2 A, Pololu D24V10F5 · fuse, 1N5822, switch',
    buy: 'Perfboard, Nano ESP32, ADS1115, 2× MCP6072, 2× ULN2803A, Pi Zero 2 W, USB-C PD trigger + 5 V buck',
    role: 'The Stage 1 circuit moved from the breadboard to a perfboard, plus the chlorine amplifier and two driver chips; the Pi Zero sits on standoffs above it.', specs: ['12 V for pumps, valves and all LEDs; 5 V buck for the Pi, which powers the Nano over USB', 'Peak draw: List A ≈ 2 A (needs 12 V 3 A), List B ≈ 1 A', 'ULN2803A channels switch ≈ 300 mA from 3.3 V logic: pumps and LEDs only', 'Inline fuse, reverse-polarity diode and a 10 µH + 100 µF filter on the analog supply', 'Unused half of the second MCP6072 wired as a buffer on VREF'],
    pins: [['D2', 'P1 sample pump'], ['D3', 'V1'], ['D4', 'UV LEDs (3, each 560 Ω from 12 V)'], ['D5', 'Blue LEDs (3, each 470 Ω from 12 V)'], ['D6', 'IR LED (Stage 1)'], ['D7', 'P2 dye pump'], ['D8', 'Green LED (chlorine)'], ['D9', 'P3 reagent pump'], ['D10', 'Waste float switch (input)'], ['D11', 'V0 before/after (MOSFET)'], ['D12', 'White LEDs (3, each 470 Ω from 12 V)'], ['D13', 'V2'], ['A4 / A5', 'I²C to ADS1115 (A0 trans, A1 scatter, A2 chlorine)'], ['USB', 'Nano ↔ Pi Zero serial']] },
  SHELL: { name: 'Finished enclosure', short: 'Enclosure', kind: 'holder', step: PRODUCT_STEP, pn: 'Printed PETG shell',
    buy: '3D-printed shell',
    role: 'Covers everything. Small display on the front; bottles clip on the right side, the chlorine module on the back.', specs: ['Drawn here at about 12 × 9 × 5 cm. With real pump and valve sizes plan on about 18 × 12 × 6.5 cm', 'Two inlets and the power jack on the left, drains on the back and right', 'Vents for the Pi; List A adds a 40 mm fan for valve heat'] }
});

const S2 = { tubes: {}, tubeCol: {}, rotors: {}, levers: {}, spots: [], marks: null, rings: {}, cycle: null, s1led: null, green: null, clLiq: null };
function tubeOf(g, key, pts, col = '#3b8bd4', r = 1.0) { const t = smoothTube(pts.map(p => V(...p)), r, M('#e9eef0', { op: 0.6, r: 0.3 }), 8); g.add(t); S2.tubes[key] = t.userData.curve; S2.tubes[key + '_len'] = t.userData.curve.getLength(); S2.tubeCol[key] = col; return t; }
function wire(g, pts, color, r = 0.45) { g.add(smoothTube(pts.map(p => V(...p)), r, M(color, { r: 0.6 }), 6)); }
function microPump(g, key, x, z, sc = 1) {
  add(g, box(22 * sc, 14 * sc, 14 * sc), M('#2e3439', { r: 0.6 }), x, 10 * sc, z);
  const h = add(g, cyl(7 * sc, 7 * sc, 6 * sc, 22), M('#d8dde0', { op: 0.8, r: 0.3 }), x, 10 * sc, z + 10 * sc); h.rotation.x = Math.PI / 2;
  const rot = new THREE.Group(); rot.position.set(x, 10 * sc, z + 13.2 * sc); g.add(rot); S2.rotors[key] = rot;
  [0, 1, 2].forEach(k => { const a = k * 2.094; add(rot, cyl(1.2 * sc, 1.2 * sc, 0.8, 10), M('#9aa1a7', { m: 0.8 }), Math.cos(a) * 4 * sc, Math.sin(a) * 4 * sc, 0).rotation.x = Math.PI / 2; });
}
function microValve(g, key, x, z) {
  add(g, box(10, 8, 10), M('#7a8794', { m: 0.5, r: 0.4 }), x, 7, z);
  add(g, cyl(4, 4, 9, 16), M('#1b1d20', { r: 0.5 }), x, 15.5, z);
  const lever = new THREE.Group(); lever.position.set(x, 20.5, z); g.add(lever); S2.levers[key] = lever;
  add(lever, box(1.4, 1, 7), M('#e85d24'), 0, 0, 3.5);
}
function bottle(g, x, z, r, h, color, op) {
  add(g, cyl(r, r, h, 24), M(color, { op, r: 0.2 }), x, h / 2, z);
  add(g, cyl(r * 0.45, r * 0.45, 5, 16), M('#1b1b1b'), x, h + 2.5, z);
}
function sticker(g, text, w, h, x, y, z, ry = 0, bg = '#f2c94c', fg = '#1d1a10') {
  const t = tex(256, Math.round(256 * h / w), (c, W, H) => { c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = fg; c.font = `700 ${Math.round(H * 0.42)}px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, W / 2, H / 2 + 2); });
  const p = add(g, new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }), x, y, z); p.rotation.y = ry; p.material.userData.base = 1; p.userData.noPick = false; return p;
}
const DEV = new Set();
function devPart(ref, step, build, opts = {}) { const g = new THREE.Group(); build(g); const rec = addPart(ref, g, { step }); rec.device = true; rec.devCond = opts.cond || null; DEV.add(ref); return rec; }
const CONTEXT = s => s === 14 || s >= 20;

/* ---------- context: pitcher (after) and before jug ---------- */
devPart('FILT', 14, g => {
  const cx = -195, cz = -40;
  add(g, box(100, 200, 130), M('#e6f1f4', { op: 0.22, r: 0.05 }), cx, 100, cz);
  add(g, box(98, 70, 128), M('#cfe4ec', { op: 0.35 }), cx, 36, cz);
  add(g, box(80, 50, 108), M('#efece2', { op: 0.6 }), cx, 160, cz);
  add(g, box(102, 6, 132), M('#3a5d8f', { r: 0.5 }), cx, 203, cz);
  add(g, cyl(20, 18, 95, 28), M('#f2efe6', { r: 0.85 }), cx, 108, cz);
  add(g, cyl(22, 22, 8, 28), M('#3a5d8f', { r: 0.5 }), cx, 157, cz);
  add(g, cyl(4, 4, 8, 16), M('#9aa1a7', { m: 0.6 }), cx + 52, 12, -25).rotation.z = Math.PI / 2;
  add(g, cyl(3, 3, 9, 16), M('#e3a33b'), -78, 8, -25).rotation.z = Math.PI / 2;
  sticker(g, 'AFTER', 26, 9, cx + 50.6, 60, cz + 30, Math.PI / 2, '#0b7480', '#ffffff');
  tubeOf(g, 'Tp', [[-141, 12, -25], [-110, 6, -25], [-80, 8, -25], [-63, 8, -25]]);
}, { cond: CONTEXT });
devPart('JUG', 14, g => {
  const cx = -175, cz = 95;
  add(g, cyl(46, 46, 160, 36), M('#eaf3f6', { op: 0.25, r: 0.05 }), cx, 80, cz);
  add(g, cyl(44.5, 44.5, 118, 36), M('#d7e3dc', { op: 0.42 }), cx, 60, cz);
  add(g, cyl(16, 20, 14, 28), M('#eaf3f6', { op: 0.3 }), cx, 167, cz);
  add(g, cyl(17, 17, 9, 28), M('#2b62c4', { r: 0.5 }), cx, 178, cz);
  sticker(g, 'BEFORE', 34, 11, cx + 33, 80, cz + 33, Math.PI / 4, '#2b62c4', '#ffffff');
  tubeOf(g, 'TJ', [[cx, 30, cz], [cx, 150, cz], [cx, 184, cz], [cx + 14, 192, cz - 6], [-120, 110, 50], [-90, 24, 10], [-72, 8, -2], [-63, 8, -2]]);
}, { cond: CONTEXT });

/* ---------- step 14: base + Stage 1 flow cell + V0 ---------- */
devPart('BASE', 14, g => {
  const sh = new THREE.Shape(); const w = 120, d = 90, r = 8;
  sh.moveTo(-w / 2 + r, -d / 2); sh.lineTo(w / 2 - r, -d / 2); sh.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r); sh.lineTo(w / 2, d / 2 - r); sh.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2); sh.lineTo(-w / 2 + r, d / 2); sh.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r); sh.lineTo(-w / 2, -d / 2 + r); sh.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false }); geo.rotateX(Math.PI / 2); geo.translate(0, 3, 0);
  add(g, geo, M('#2a2e33', { r: 0.8 }));
  add(g, box(22, 18, 18), M('#202326', { r: 0.7 }), -12, 12, -25);
  add(g, box(0.6, 8, 8), M('#e4f2f6', { op: 0.5 }), -18, 12, -25); add(g, box(0.6, 8, 8), M('#e4f2f6', { op: 0.5 }), -6, 12, -25);
  const led = add(g, cyl(2.5, 2.5, 6, 16), M('#d7e7f2', { op: 0.85, emissive: '#000000' }), -25, 12, -25); led.rotation.z = Math.PI / 2; S2.s1led = led;
  add(g, box(3, 5.4, 4.3), M('#dfe6ea', { op: 0.8 }), 0.5, 12, -25); add(g, box(0.3, 2.7, 2.7), M('#3b3f8f'), 2.1, 12.3, -25);
  add(g, box(4.3, 5.4, 3), M('#dfe6ea', { op: 0.8 }), -12, 12, -14.5); add(g, box(2.7, 2.7, 0.3), M('#3b3f8f'), -12, 12.3, -12.9);
  [[-18, -25], [-6, -25]].forEach(([x, z]) => add(g, cyl(1.6, 1.6, 4, 12), M('#3a3f45'), x, 23, z));
  add(g, box(3, 6, 6), M('#3a3f45'), -61.5, 8, -25);
  add(g, box(3, 6, 6), M('#2b62c4'), -61.5, 8, -2);
  add(g, box(9, 4, 9), M('#c3c8cc', { m: 0.6 }), -61, 6, 16);
}, {});
devPart('V0', 14, g => {
  microValve(g, 'V0', -50, -8);
  tubeOf(g, 'TA', [[-60, 8, -25], [-57, 8, -21], [-53, 7, -16], [-52, 7, -13]]);
  tubeOf(g, 'TB', [[-60, 8, -2], [-57, 7, -4], [-55, 7, -6]]);
});

/* ---------- step 15: pump, valves, waste ---------- */
devPart('P1', 15, g => {
  microPump(g, 'P1', -40, -32);
  tubeOf(g, 'T1', [[-45, 7, -8], [-43, 8, -12], [-44, 10, -17], [-44, 10, -19]]);
  tubeOf(g, 'T2', [[-36, 10, -19], [-30, 18, -22], [-22, 28, -25], [-18, 25, -25]]);
});
devPart('V1', 15, g => {
  microValve(g, 'V1', 12, -25);
  tubeOf(g, 'T3', [[-6, 25, -25], [-2, 29, -25], [5, 20, -25], [7, 8, -25]]);
  tubeOf(g, 'T5', [[17, 7, -25], [21, 7, -20], [26, 8, -14]]);
});
devPart('V2', 15, g => {
  microValve(g, 'V2', 38, 20);
  tubeOf(g, 'T6', [[38, 6, 2], [38, 6, 10], [38, 6, 15]]);
  tubeOf(g, 'T7', [[43, 6, 24], [52, 6, 32], [64, 6, 32]]);
});
devPart('WASTE', 15, g => {
  bottle(g, 78, 18, 13, 48, '#e7eef0', 0.45);
  add(g, cyl(11.5, 11.5, 14, 20), M('#e85a92', { op: 0.35 }), 78, 9, 18);
  sticker(g, 'WASTE', 12, 6, 78, 28, 31.2, 0);
  add(g, box(4, 46, 6), M('#2a2e33'), 62.5, 23, 18);
  tubeOf(g, 'T8', [[38, 6, 25], [48, 16, 30], [66, 52, 22], [78, 60, 18], [78, 55, 18]], '#e85a92');
});

/* ---------- step 16: chlorine module (clip-on, back) ---------- */
devPart('CLM', 16, g => {
  const cz = -60;
  add(g, box(50, 28, 24), M('#202326', { op: 0.22, r: 0.8 }), -4, 17, cz);
  add(g, box(50, 3, 24), M('#2a2e33', { r: 0.8 }), -4, 1.5, cz);
  add(g, box(14, 6, 3), M('#2a2e33'), -4, 4, -47);
  add(g, box(12, 14, 12), M('#26292d', { r: 0.7 }), 0, 12, cz);
  add(g, box(0.6, 8, 8), M('#e4f2f6', { op: 0.5 }), -5.5, 12, cz); add(g, box(0.6, 8, 8), M('#e4f2f6', { op: 0.5 }), 5.5, 12, cz);
  const liq = add(g, box(9.6, 10, 9.6), new THREE.MeshStandardMaterial({ color: '#dbe9ee', transparent: true, opacity: 0.35, roughness: 0.2 }), 0, 12, cz); liq.userData.noPick = true; liq.material.userData.base = 0.35; S2.clLiq = liq;
  const gl = add(g, cyl(2.5, 2.5, 6, 16), M('#c9f2d2', { op: 0.9, emissive: '#000000' }), -9.5, 12, cz); gl.rotation.z = Math.PI / 2; S2.green = gl;
  add(g, box(3, 5.4, 4.3), M('#dfe6ea', { op: 0.8 }), 8, 12, cz); add(g, box(0.3, 2.7, 2.7), M('#3b3f8f'), 6.4, 12.3, cz);
  const coil = add(g, new THREE.TorusGeometry(3.6, 0.8, 8, 26), M('#e9eef0', { op: 0.7 }), -16, 14, -54); coil.rotation.y = Math.PI / 2;
  add(g, box(10, 8, 10), M('#2e3439', { r: 0.6 }), -22, 7, -66);
  const rot = new THREE.Group(); rot.position.set(-22, 7, -60.5); g.add(rot); S2.rotors.P3 = rot;
  add(g, cyl(3.6, 3.6, 2.6, 18), M('#d8dde0', { op: 0.8 }), -22, 7, -61.6).rotation.x = Math.PI / 2;
  [0, 1, 2].forEach(k => { const a = k * 2.094; add(rot, cyl(0.7, 0.7, 0.6, 8), M('#9aa1a7', { m: 0.8 }), Math.cos(a) * 2, Math.sin(a) * 2, 0).rotation.x = Math.PI / 2; });
  bottle(g, 15, -65, 5.5, 22, '#f3e3ea', 0.7);
  sticker(g, 'DPD', 8, 4, 15, 12, -59.4, 0, '#ffffff', '#b8352a');
  add(g, box(14, 1.6, 10), M('#1f7a3a', { r: 0.6 }), 12, 5, -52); add(g, box(5, 1.4, 4), M('#161616'), 12, 6.4, -52);
  tubeOf(g, 'T4', [[12, 6, -30], [12, 6, -42], [0, 7, -50], [-12, 10, -54], [-13, 13, -54]]);
  tubeOf(g, 'T4m', [[-19, 15, -54], [-20, 20, -58], [-8, 21, -60], [0, 19.6, -60]]);
  tubeOf(g, 'T4b', [[0, 4.8, -60], [6, 3, -66], [18, 3, -74], [26, 3, -82]]);
  tubeOf(g, 'TR1', [[15, 27, -65], [12, 31, -69], [-10, 26, -70], [-22, 13, -68], [-22, 11, -66]], '#e88aa8', 0.7);
  tubeOf(g, 'TR2', [[-22, 7, -59], [-18, 8, -56], [-14, 10, -54]], '#e88aa8', 0.7);
});

/* ---------- step 17: microplastic cell + dye ---------- */
devPart('CELL', 17, g => {
  const cx = 38, cz = -10;
  add(g, box(24, 12, 24), M('#26292d', { r: 0.7 }), cx, 9, cz);
  add(g, cyl(6.5, 6.5, 0.5, 28), M('#151515', { r: 0.7 }), cx, 15.2, cz);
  add(g, cyl(7.5, 7.5, 0.8, 28), M('#e4f2f6', { op: 0.35 }), cx, 15.9, cz);
  const wall = () => M('#202326', { op: 0.3, r: 0.9 });
  add(g, box(30, 28, 1.2), wall(), cx, 30, cz - 15); add(g, box(30, 28, 1.2), wall(), cx, 30, cz + 15);
  add(g, box(1.2, 28, 30), wall(), cx - 15, 30, cz); add(g, box(1.2, 28, 30), wall(), cx + 15, 30, cz);
  const disc = new THREE.Group(); disc.position.set(cx, 15.5, cz); g.add(disc);
  const marks = new THREE.Group(); disc.add(marks); S2.marks = marks; marks.visible = false;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 30; k++) {
    const old = k >= 26, plastic = k < 18;
    const r = 0.8 + Math.sqrt(rnd()) * 5, a = rnd() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r;
    let s;
    if (!plastic && !old && k % 2) { s = add(disc, cyl(0.07, 0.07, 1.6 + rnd(), 6), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0 }), x, 0.15, z); s.rotation.z = Math.PI / 2; s.rotation.y = rnd() * 3; }
    else s = add(disc, new THREE.SphereGeometry(0.14 + rnd() * 0.18, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0 }), x, 0.15, z);
    s.userData.noPick = true; s.userData.plastic = plastic; s.userData.old = old; s.material.userData.base = 0; S2.spots.push(s);
    if (!old) { const ring = add(marks, new THREE.TorusGeometry(0.55, 0.06, 6, 18), new THREE.MeshBasicMaterial({ color: plastic ? '#2ecc71' : '#e5484d' }), x, 0.3, z); ring.rotation.x = Math.PI / 2; ring.userData.noPick = true; }
  }
  const plate = add(g, new THREE.TorusGeometry(10, 1.6, 10, 36), M('#2b2f33'), cx, 23, cz); plate.rotation.x = Math.PI / 2;
  const sets = [['uv', '#8a4dff', '#e9e1ff', 0], ['blue', '#3b6dff', '#e1ebff', 1], ['white', '#fff4dc', '#ffffff', 2]];
  sets.forEach(([key, col, ledc, o]) => {
    const leds = []; for (let k = 0; k < 3; k++) { const a = (k * 3 + o) * (Math.PI * 2 / 9); leds.push(add(g, cyl(1.1, 1.1, 1.8, 10), M(ledc, { emissive: '#000000' }), cx + Math.cos(a) * 10, 21.6, cz + Math.sin(a) * 10)); }
    const lamp = new THREE.PointLight(col, 0, 40); lamp.position.set(cx, 20, cz); g.add(lamp);
    S2.rings[key] = { leds, lamp, col };
  });
  const pol = add(g, new THREE.RingGeometry(8.5, 12, 36), M('#4a4f55', { op: 0.5, side: THREE.DoubleSide }), cx, 22.2, cz); pol.rotation.x = Math.PI / 2;
  add(g, cyl(5, 5, 0.8, 24), M('#4a4f55', { op: 0.6 }), cx, 26.6, cz);
  add(g, cyl(5, 5, 1, 24), M('#f08a1c', { op: 0.7 }), cx, 27.5, cz);
  add(g, cyl(4, 4.5, 8, 20), M('#151515', { r: 0.4 }), cx, 32, cz);
  add(g, box(25, 1.6, 24), M('#1f7a3a', { r: 0.6 }), cx, 37, cz);
  add(g, box(8, 2, 8), M('#151515'), cx, 38.6, cz);
});
devPart('DYE', 17, g => {
  bottle(g, 78, -28, 9.5, 34, '#8a4b12', 0.85);
  sticker(g, 'NILE RED', 13, 5, 78, 18, -18.3, 0);
  add(g, box(4, 34, 6), M('#2a2e33'), 62.5, 17, -28);
  microPump(g, 'P2', 40, -43);
  tubeOf(g, 'TD1', [[78, 39, -28], [74, 46, -32], [58, 20, -32], [51, 10, -30], [48, 10, -30]], '#e85a92', 0.8);
  tubeOf(g, 'TD2', [[32, 10, -30], [30, 16, -26], [33, 17, -22], [36, 15.5, -21]], '#e85a92', 0.8);
});

/* ---------- step 18: electronics stack ---------- */
devPart('ELEC', 18, g => {
  const cx = -27, cz = 22;
  add(g, box(58, 1.6, 40), M('#c99c55', { r: 0.8 }), cx, 4.8, cz);
  add(g, box(45, 1.6, 18), M('#0e6c72'), cx - 4, 7.2, cz - 9);
  add(g, box(28, 1.6, 17.8), M('#1c3e8a'), cx + 10, 7.2, cz + 10);
  add(g, box(10.8, 1.6, 12.2), M('#1c4f35'), cx - 18, 7.2, cz + 10);
  add(g, box(10.8, 1.6, 12.2), M('#1c4f35'), cx - 5, 7.2, cz + 13);
  add(g, box(23, 3.6, 7.5), M('#151515'), cx - 14, 7.4, cz + 1);
  add(g, box(23, 3.6, 7.5), M('#151515'), cx + 14, 7.4, cz + 1);
  [[-26, -9], [26, -9], [-26, 11], [26, 11]].forEach(([dx, dz]) => add(g, cyl(1.2, 1.2, 12, 10), M('#c3c8cc', { m: 0.8 }), cx + 2 + dx * 1.2, 11.5, cz + dz));
  add(g, box(65, 1.4, 30), M('#1f7a3a', { r: 0.55 }), cx + 2, 18, cz);
  add(g, box(10, 1.2, 10), M('#c3c8cc', { m: 0.8, r: 0.3 }), cx, 19.3, cz);
  add(g, box(51, 2.5, 5), M('#151515'), cx + 2, 20, cz - 12);
  add(g, box(14, 4, 10), M('#3a3f45'), -46, 6.5, 12);
  wire(g, [[cx + 34, 18, cz], [10, 44, 12], [26, 42, -10], [30, 38, -10]], '#e3a33b', 0.8);
  wire(g, [[-12, 12, -16], [-12, 8, -8], [-20, 9, 10]], '#2e9d57'); wire(g, [[0.5, 12, -22.5], [2, 8, -5], [-12, 9, 12]], '#14a3a3'); wire(g, [[-25, 12, -27.5], [-34, 8, -10], [-36, 9, 12]], '#e85a92');
  wire(g, [[-10, 9, 30], [10, 8, 34], [38, 8, 28], [38, 12, 22]], '#8b5bd1'); wire(g, [[-14, 9, 28], [6, 8, 10], [12, 10, -18]], '#8b5bd1');
  wire(g, [[-30, 9, 36], [-46, 8, 10], [-40, 10, -26]], '#ec7a17'); wire(g, [[-6, 9, 26], [24, 8, -2], [40, 10, -32]], '#ec7a17');
  wire(g, [[0, 9, 24], [22, 10, 6], [30, 22, -4]], '#7a3cff');
  wire(g, [[-40, 9, 20], [-50, 10, 4], [-50, 16, -8]], '#ec7a17');
  wire(g, [[-20, 9, 24], [-28, 8, -10], [-4, 6, -40], [6, 6, -52]], '#2f8f4e');
}, {});

/* ---------- step 21: finished enclosure ---------- */
const PRD = { shellOpen: false };
devPart('SHELL', PRODUCT_STEP, g => {
  const w = 124, d = 94, h = 48, r = 10;
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2 + r, -d / 2); sh.lineTo(w / 2 - r, -d / 2); sh.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r); sh.lineTo(w / 2, d / 2 - r); sh.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2); sh.lineTo(-w / 2 + r, d / 2); sh.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r); sh.lineTo(-w / 2, -d / 2 + r); sh.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: 2.5, bevelSize: 2.5, bevelSegments: 3, curveSegments: 10 }); geo.rotateX(-Math.PI / 2); geo.translate(0, 3, 0);
  add(g, geo, M('#eef1f3', { r: 0.45 }));
  const scr = tex(320, 170, (c, W, H) => {
    c.fillStyle = '#0d1418'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#5dff9a'; c.font = `700 28px ${MONO}`; c.fillText('HEALTH 27', 14, 36);
    c.fillStyle = '#cfe4ec'; c.font = `500 18px ${MONO}`; c.fillText('82 / 151 L', 200, 34);
    c.fillText('Particles  70%', 14, 74); c.fillText('Chlorine   96%', 14, 104); c.fillText('Microplas  16%', 14, 134);
    c.fillStyle = '#f2c94c'; c.fillText('weakest: microplastic', 14, 162);
  });
  const panel = add(g, new THREE.PlaneGeometry(32, 17), new THREE.MeshBasicMaterial({ map: scr }), -25, 32, d / 2 + 2.6); panel.material.userData.base = 1;
  add(g, cyl(2.5, 2.5, 1, 20), M('#2ecc71', { emissive: '#2ecc71', ei: 0.8 }), 5, 32, d / 2 + 2.6).rotation.x = Math.PI / 2;
  add(g, cyl(3.5, 3.5, 1.5, 20), M('#c3c8cc', { m: 0.5 }), 15, 32, d / 2 + 2.6).rotation.x = Math.PI / 2;
}, { cond: s => s >= PRODUCT_STEP && s <= S2_LAST });
window.__prdShell = () => PRD.shellOpen;
function setShell(open) { PRD.shellOpen = open; const rec = PARTS.SHELL; setPartOpacity(rec, rec.opacity, true); const b = document.getElementById('shellBtn'); if (b) b.textContent = open ? 'Close the shell' : 'Show inside'; }
