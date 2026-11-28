/* ---------------- automated sample cycle ---------------- */
const CYCLE = [
  [0, 'PURGE_BEFORE', 'V0 to the before jug; sample pump clears the line to the drain'],
  [2000, 'READ_BEFORE', 'Stage 1 IR reading, then the chlorine test, on before water'],
  [6000, 'PURGE_AFTER', 'V0 back to the filter outlet; purge'],
  [8000, 'READ_AFTER', 'Same two readings on after water'],
  [12000, 'TRIGGER', 'Every 20 L, or a scatter jump: run the microplastic test'],
  [12600, 'SAMPLE', 'V1 to the cell, V2 to drain: 2 L through the membrane'],
  [16600, 'PHOTO_BLANK', 'Dark, polarized, UV and blue photos before staining (background)'],
  [19600, 'DOSE', 'V2 to waste, dye pump adds 0.2 mL concentrate (≈10 µg/mL final)'],
  [21200, 'STAIN', 'Wait 10 minutes in the dark (sped up)'],
  [23000, 'RINSE', 'Sample pump pushes filtered water through, to waste'],
  [24800, 'PHOTO_STAINED', 'UV and blue photos after staining'],
  [27400, 'CLASSIFY', 'Subtract the blank photos, label each new particle'],
  [29400, 'LOG', 'Removal % per module = 1 − after ÷ before; health score saved'],
  [30800, 'IDLE', 'Waiting for the next run']
];
const PH2 = Object.fromEntries(CYCLE.map((c, i) => [c[1], i]));
let sampleNo = 17;
function setRing(R, on) { R.leds.forEach(l => { l.material.emissive.set(on ? R.col : '#000000'); l.material.emissiveIntensity = on ? 2.2 : 1; }); R.lamp.intensity = on ? 600 : 0; }
function setGreen(on) { if (!S2.green) return; S2.green.material.emissive.set(on ? '#38e070' : '#000000'); S2.green.material.emissiveIntensity = on ? 2 : 1; }
function setClPink(k) { if (!S2.clLiq) return; S2.clLiq.material.color.set(new THREE.Color('#dbe9ee').lerp(new THREE.Color('#e0418a'), Math.min(1, k))); S2.clLiq.material.userData.base = 0.35 + 0.45 * Math.min(1, k); S2.clLiq.material.opacity = S2.clLiq.material.userData.base * (PARTS.CLM ? PARTS.CLM.opacity : 1); }
function resetStage2() {
  S2.cycle = null; S.ledOn = false;
  if (S2.marks) S2.marks.visible = false;
  S2.spots.forEach(s => { s.material.opacity = 0; });
  Object.values(S2.rings).forEach(R => setRing(R, false));
  Object.values(S2.levers).forEach(l => { l.rotation.y = 0; });
  if (S2.s1led) S2.s1led.material.emissive.set('#000000');
  setGreen(false); setClPink(0);
  if (PARTS.SHELL) setShell(false);
}
function startCycle() {
  S.usb = true; $('usbBtn').setAttribute('aria-pressed', 'true');
  startProgram('none', false); $('serial').hidden = false; $('serial').classList.remove('min'); serialClear();
  $('serialTitle').textContent = 'Nano ↔ Pi Zero · 115200';
  resetStage2(); S2.cycle = { t0: performance.now(), last: -1, vol: 0, volT: 0, sub: '' };
}
function cyclePhase(t) { let k = 0; CYCLE.forEach((c, i) => { if (t >= c[0]) k = i; }); return k; }
/* sub-steps inside a READ phase (4000 ms): fill, IR, blank, dose, wait, read */
function readSub(tp) { return tp < 1100 ? 'fill' : tp < 1700 ? 'ir' : tp < 2200 ? 'blank' : tp < 2800 ? 'dose' : tp < 3400 ? 'wait' : 'read'; }
function tickStage2(now) {
  const C = S2.cycle; if (!C) return;
  const t = now - C.t0; const ph = cyclePhase(t); const name = CYCLE[ph][1]; const tp = t - CYCLE[ph][0];
  const isRead = name === 'READ_BEFORE' || name === 'READ_AFTER';
  const sub = isRead ? readSub(tp) : '';
  const spin = (k, on) => { if (on && S2.rotors[k]) S2.rotors[k].rotation.z -= 0.2; };
  spin('P1', name.startsWith('PURGE') || name === 'SAMPLE' || name === 'RINSE' || sub === 'fill' || sub === 'dose');
  spin('P2', name === 'DOSE');
  spin('P3', sub === 'dose');
  const lever = (k, on) => { if (S2.levers[k]) S2.levers[k].rotation.y += ((on ? Math.PI : 0) - S2.levers[k].rotation.y) * 0.12; };
  lever('V0', name === 'PURGE_BEFORE' || name === 'READ_BEFORE');
  lever('V1', name === 'SAMPLE' || name === 'RINSE' || name === 'DOSE');
  lever('V2', name === 'SAMPLE');
  let mode = 'off';
  if (name === 'PHOTO_BLANK') mode = ['dark', 'white', 'uv', 'blue'][Math.min(3, Math.floor(tp / 750))];
  if (name === 'PHOTO_STAINED') mode = tp < 1300 ? 'uv' : 'blue';
  if (name === 'CLASSIFY' || name === 'LOG') mode = 'blue';
  setRing(S2.rings.uv, mode === 'uv'); setRing(S2.rings.blue, mode === 'blue'); setRing(S2.rings.white, mode === 'white');
  const stained = ph > PH2.STAIN;
  S2.spots.forEach(s => {
    const P = s.userData.plastic, O = s.userData.old; let col = '#ffffff', op = 0;
    if (mode === 'white') { col = '#f5f5f5'; op = O ? 0.5 : (ph > PH2.SAMPLE ? (P ? 0.8 : 0.55) : 0); }
    else if (mode === 'uv' || mode === 'blue') {
      if (O) { col = '#6d6a80'; op = 0.35; }
      else if (stained) { col = mode === 'uv' ? (P ? '#ffe36b' : '#8f7cff') : (P ? '#ff8a1f' : '#c2412b'); op = P ? 0.95 : 0.5; }
    }
    s.material.color.set(col); s.material.opacity = op;
  });
  S2.marks.visible = ph >= PH2.CLASSIFY && ph < PH2.IDLE;
  const irOn = sub === 'ir';
  S2.s1led.material.emissive.set(irOn ? '#ff3cac' : '#000000'); S2.s1led.material.emissiveIntensity = irOn ? 1.5 : 1;
  setGreen(sub === 'blank' || sub === 'read');
  const d = dashNow();
  const clLevel = name === 'READ_BEFORE' ? d.clB : d.clA;
  if (isRead) setClPink(sub === 'dose' ? clLevel / 2 * (tp - 2200) / 600 : (sub === 'wait' || sub === 'read') ? clLevel / 2 : 0);
  else if (!name.startsWith('PURGE')) setClPink(0);
  if (sub !== C.sub) {
    C.sub = sub;
    const which = name === 'READ_BEFORE' ? 'before' : 'after';
    if (sub === 'ir') {
      const D = { ...S, step: 12, usb: true, rfA: 2200, rfB: 1000000, sampleKey: 'cloudy', ntu: which === 'before' ? 60 : 60 * (1 - d.part), fault: 'none' };
      const on = compute({ ...D, ledOn: true }, 0), off = compute({ ...D, ledOn: false }, 0);
      const tD = Math.round((on.outA - off.outA) / PH.ADC_LSB), sD = Math.round((on.outB - off.outB) / PH.ADC_LSB);
      C[which] = sD;
      serialPrint(`S1,${which},trans_delta=${tD},scatter_delta=${sD}`);
    }
    if (sub === 'blank') serialPrint(`CL,${which},blank=${26100 + Math.round(gauss() * 8)} (A2, green on, no reagent)`);
    if (sub === 'dose') serialPrint('PI > CMD,REAGENT,0.15mL  CMD,PUSH,1mL (through the mixing coil)', 'sys');
    if (sub === 'wait') serialPrint('PI > wait 180 s for the pink color', 'sys');
    if (sub === 'read') { const A = clLevel * 0.3; serialPrint(`CL,${which},read=${Math.round(26100 * Math.pow(10, -A))},A=${A.toFixed(3)},total_Cl=${clLevel.toFixed(2)} mg/L`); }
  }
  while (C.last < ph) {
    C.last++;
    const cur = C.last; const [, nm, desc] = CYCLE[cur];
    const el = document.getElementById('cycleState'); if (el) el.innerHTML = `<b>${nm.replace(/_/g, ' ').toLowerCase()}</b> · ${desc}`;
    document.querySelectorAll('[data-phase]').forEach(x => x.classList.toggle('on', +x.dataset.phase === cur));
    const id = 'm' + String(sampleNo).padStart(3, '0');
    if (nm === 'PURGE_BEFORE') serialPrint('PI > CMD,V0,BEFORE  CMD,PURGE,30s', 'sys');
    if (nm === 'PURGE_AFTER') serialPrint('PI > CMD,V0,AFTER  CMD,PURGE,30s', 'sys');
    if (nm === 'TRIGGER') serialPrint(`EVT,TRIGGER,EVERY_20L,liters=${Math.round(d.L)}`);
    if (nm === 'SAMPLE') serialPrint('PI > CMD,V1,CELL  CMD,V2,DRAIN  CMD,SAMPLE,2000mL (pump-timed)', 'sys');
    if (nm === 'PHOTO_BLANK') serialPrint(`PI > capture ${id}_dark, ${id}_pol, ${id}_uv0, ${id}_blue0`, 'sys');
    if (nm === 'DOSE') serialPrint('PI > CMD,V2,WASTE  CMD,DYE,0.2mL (concentrate into ~1.8 mL water)', 'sys');
    if (nm === 'STAIN') serialPrint('PI > wait 600 s (Nile Red ~10 µg/mL, 10% DMSO)', 'sys');
    if (nm === 'RINSE') serialPrint('PI > CMD,RINSE,10mL (to waste)', 'sys');
    if (nm === 'PHOTO_STAINED') serialPrint(`PI > capture ${id}_uv1, ${id}_blue1`, 'sys');
    if (nm === 'CLASSIFY') { const per = Math.max(0, Math.round(40 * (1 - d.mp))); serialPrint(`PI > ${Math.round(per * 2 * 1.4)} new particles ≥100 µm → ${per * 2} plastic, ${Math.round(per * 0.8)} natural (4 old ignored) = ${per} plastic/L after; batch before = 40/L`); }
    if (nm === 'LOG') { serialPrint(`ROW,${id},liters=${Math.round(d.L)},particles=${pct(d.part)},chlorine=${pct(d.cl)},microplastics=${pct(d.mp)},health=${Math.round(d.health)}`); sampleNo++; }
    if (nm === 'IDLE') { serialPrint('EVT,STATE,IDLE  (membrane reuse +1)'); S2.cycle = null; return; }
  }
  if (name === 'SAMPLE' && now - C.volT > 500) { C.volT = now; C.vol = Math.min(2000, (tp / 4000) * 2000); serialPrint(`EVT,VOLUME,${C.vol.toFixed(0)}`); }
}
const pct = v => `${Math.round(v * 100)}%`;
function stage2Dots(now, n) {
  const C = S2.cycle; if (!C) return n;
  const t = now - C.t0; const ph = cyclePhase(t); const name = CYCLE[ph][1]; const tp = t - CYCLE[ph][0];
  const before = ['TJ', 'TB', 'T1', 'T2', 'T3', 'T4', 'T4m', 'T4b'], after = ['Tp', 'TA', 'T1', 'T2', 'T3', 'T4', 'T4m', 'T4b'];
  let keys = { PURGE_BEFORE: before, PURGE_AFTER: after, SAMPLE: ['Tp', 'TA', 'T1', 'T2', 'T3', 'T5', 'T6', 'T7'], DOSE: ['TD1', 'TD2'], RINSE: ['Tp', 'TA', 'T1', 'T2', 'T3', 'T5', 'T6', 'T8'] }[name] || [];
  if (name === 'READ_BEFORE' || name === 'READ_AFTER') { const sub = readSub(tp); keys = sub === 'fill' ? (name === 'READ_BEFORE' ? before : after) : sub === 'dose' ? ['TR1', 'TR2', 'T4m'] : []; }
  keys.forEach(k => {
    const cv = S2.tubes[k], len = S2.tubes[k + '_len']; if (!cv) return;
    _c.set(S2.tubeCol[k] || '#3b8bd4');
    const m = Math.max(3, Math.round(len / 4));
    for (let i = 0; i < m && n < MAXDOTS; i++) { const u = ((now / 1000) * 30 / len + i / m) % 1; const p = cv.getPointAt(u); _m.makeTranslation(p.x, p.y, p.z); _m.scale(V(1.6, 1.6, 1.6)); dots.setMatrixAt(n, _m); dots.setColorAt(n, _c); n++; }
  });
  return n;
}
