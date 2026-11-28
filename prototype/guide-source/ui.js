/* =====================================================================
   UI: panels, instruments, interaction, main loop
   ===================================================================== */
const $ = id => document.getElementById(id);
const body = $('tabbody');
const NSTEP = STEPS.length;
const CHAPTERS = [['Start', 0, 0], ['Base unit', 1, 13], ['Device', S2_FIRST, PRODUCT_STEP], ['Results', DASH_STEP, PLAN_STEP], ['Help', NSTEP - 1, NSTEP - 1]];
const chapterOf = i => CHAPTERS.find(c => i >= c[1] && i <= c[2]) || CHAPTERS[0];
function renderChapters() {
  const cur = chapterOf(S.step);
  $('chapters').innerHTML = CHAPTERS.map(c => {
    const n = c[2] - c[1] + 1;
    const dots = n > 1 ? `<span class="dotrow" aria-hidden="true">${Array.from({ length: n }, (_, k) => `<i class="${c[1] + k === S.step ? 'cur' : c[1] + k < S.step && c === cur ? 'done' : ''}"></i>`).join('')}</span>` : '';
    return `<button type="button" data-ch="${c[1]}" aria-current="${c === cur}">${c[0]}${c === cur ? dots : ''}</button>`;
  }).join('');
  $('chapters').querySelectorAll('[data-ch]').forEach(b => b.addEventListener('click', () => { const t = +b.dataset.ch; if (chapterOf(t) !== chapterOf(S.step)) goStep(t); }));
}

/* ---------------- widgets embedded in guide steps ---------------- */
const OT = {
  pv: { name: 'BPW34 photodiode (DC volts under a lamp)', leads: ['Lead by the notch', 'Plain lead'], read: (r, b) => r === b ? null : (r === 1 ? ['+0.352', 'V DC', 'Red is on the anode. The notch lead is the cathode.'] : ['-0.352', 'V DC', 'Negative: probes are reversed. Red is on the cathode.']) },
  led: { name: 'SFH 4550 IR LED (diode test)', leads: ['Long lead', 'Short lead (flat side)'], read: (r, b) => r === b ? null : (r === 0 ? ['1.096', 'V  ▶|', 'Conducts: red is on the anode. The short lead by the flat is the cathode.'] : ['OL', '▶|', 'Open: reversed. This proves the polarity as much as the forward reading.']) },
  q: { name: 'PN2222A transistor (diode test)', leads: ['E (left)', 'B (middle)', 'C (right)'], read: (r, b) => {
    if (r === b) return null;
    if (r === 1) return [b === 0 ? '0.684' : '0.677', 'V  ▶|', `Base-${b === 0 ? 'emitter' : 'collector'} junction conducts. The middle leg is the base. Emitter reads a few mV higher than collector.`];
    return ['OL', '▶|', 'Open. Only red on the base conducts in an NPN.'];
  } }
};
function otWidget() {
  const t = OT[S.ot.test];
  const rd = t.read(S.ot.red, S.ot.blk);
  return `<div class="ctl"><label>Part under test</label><div class="seg">${Object.entries(OT).map(([k, v]) => `<button type="button" data-ot="${k}" aria-pressed="${S.ot.test === k}">${v.name.split(' (')[0]}</button>`).join('')}</div></div>
    <div class="grid2"><div class="ctl"><label for="otRed">Red probe on</label><select id="otRed">${t.leads.map((l, i) => `<option value="${i}" ${S.ot.red === i ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="ctl"><label for="otBlk">Black probe on</label><select id="otBlk">${t.leads.map((l, i) => `<option value="${i}" ${S.ot.blk === i ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <p class="mono" style="margin:0 0 4px">${t.name}: <b>${rd ? rd[0] + ' ' + rd[1] : 'both probes on one lead'}</b></p><p class="muted">${rd ? rd[2] : 'Move one probe.'}</p>`;
}
function benchTWidget() {
  return `<div class="ctl"><label for="bDist">LED to PD1 distance <span id="bDistV">${S.benchDist} mm</span></label><input type="range" id="bDist" min="20" max="300" step="5" value="${S.benchDist}"></div>
    <div class="ctl"><label for="bAng">LED aim off-axis <span id="bAngV">${S.benchAngle}°</span></label><input type="range" id="bAng" min="0" max="15" step="0.5" value="${S.benchAngle}"></div>
    ${rfSelect('A')}
    <table class="live"><tbody>
    <tr><td>PD1 photocurrent (LED on)</td><td data-live="ipAon"></td></tr>
    <tr><td>A0, LED off</td><td data-live="a0off"></td></tr>
    <tr><td>A0, LED on</td><td data-live="a0on"></td></tr>
    <tr><td>Delta</td><td data-live="a0d"></td></tr></tbody></table>`;
}
function benchSWidget() {
  return `<div class="ctl"><label>Target in the beam</label><div class="seg">${TARGETS.map(([k, n]) => `<button type="button" data-target="${k}" aria-pressed="${S.target === k}">${n}</button>`).join('')}</div></div>
    ${rfSelect('B')}${roomSelect()}
    <table class="live"><tbody>
    <tr><td>PD2 photocurrent from LED</td><td data-live="ipBon"></td></tr>
    <tr><td>PD2 current from room light</td><td data-live="ambB"></td></tr>
    <tr><td>A1, LED off</td><td data-live="a1off"></td></tr>
    <tr><td>A1, LED on</td><td data-live="a1on"></td></tr>
    <tr><td>Delta</td><td data-live="a1d"></td></tr></tbody></table>`;
}
function sampleWidget(withReseat) {
  return `<div class="ctl"><label>Sample</label><div class="seg">${SAMPLES.map(([k, n, ntu]) => `<button type="button" data-sample="${k}" aria-pressed="${S.sampleKey === k}" title="≈${ntu} NTU">${n}</button>`).join('')}</div></div>
    ${withReseat ? `<p><button type="button" class="btn" data-act="reseat">Pull and reinsert the cuvette</button> <span class="muted mono" id="reseatInfo">seat factor T ${S.jit.t.toFixed(3)} · S ${S.jit.s.toFixed(3)}</span></p>` : ''}
    <table class="live"><tbody>
    <tr><td>Transmission factor through sample</td><td data-live="T"></td></tr>
    <tr><td>trans_delta (counts)</td><td data-live="tD"></td></tr>
    <tr><td>scatter_delta (counts)</td><td data-live="sD"></td></tr>
    <tr><td>scatter ÷ transmission</td><td data-live="ratio"></td></tr></tbody></table>`;
}
function rfSelect(ch) {
  const opts = ch === 'A' ? RF_A_OPTS : RF_B_OPTS, cur = ch === 'A' ? S.rfA : S.rfB;
  return `<div class="ctl"><label>${ch === 'A' ? 'R6, transmission feedback' : 'R7, scatter feedback'} <span>${ch === 'A' ? 'clips above ' + fmtI(1.63 / S.rfA) : 'clips above ' + fmtI(1.63 / S.rfB)}</span></label><div class="seg">${opts.map(([v, n]) => `<button type="button" data-rf${ch.toLowerCase()}="${v}" aria-pressed="${cur === v}">${n}</button>`).join('')}</div></div>`;
}
function roomSelect() { return `<div class="ctl"><label>Room light</label><div class="seg">${ROOMS.map((n, i) => `<button type="button" data-room="${i}" aria-pressed="${S.room === i}">${n}</button>`).join('')}</div></div>`; }
function faultWidget() {
  const f = FAULTS[S.fault];
  return `<div class="ctl"><label for="faultSel">Injected fault</label><select id="faultSel">${Object.entries(FAULTS).map(([k, v]) => `<option value="${k}" ${S.fault === k ? 'selected' : ''}>${v.name}</option>`).join('')}</select></div>
    ${S.fault !== 'none' ? `<div class="faultbox"><b>${f.name}</b><p style="margin:4px 0"><b>Symptom.</b> ${f.sym}</p><p style="margin:4px 0"><b>Why.</b> ${f.why}</p><p style="margin:4px 0 0"><b>Fix.</b> ${f.fix}</p>${effStep(S) < f.minStep ? `<p class="muted" style="margin:4px 0 0">This fault needs parts from a later step. Jump ahead to see it.</p>` : ''}</div>` : ''}`;
}

/* ---------------- parts box icons ---------------- */
function icon(ref) {
  const i = INFO[ref]; const k = WIREREC[ref] ? 'wire' : i ? i.kind : 'board';
  const s = (inner) => `<svg width="34" height="22" viewBox="0 0 34 22" aria-hidden="true">${inner}</svg>`;
  if (k === 'wire') { const c = NETS[WIREREC[ref].net].color; return s(`<path d="M3 18 C3 2, 31 2, 31 18" fill="none" stroke="${c}" stroke-width="3"/><rect x="1" y="15" width="4" height="6" fill="#222"/><rect x="29" y="15" width="4" height="6" fill="#222"/>`); }
  if (k === 'res') { const b = bandsFor(resValue(ref)); return s(`<line x1="0" y1="11" x2="34" y2="11" stroke="#999" stroke-width="1.5"/><rect x="7" y="6" width="20" height="10" rx="4" fill="#86b5d8"/>${b.map((c, j) => `<rect x="${[9, 12.5, 15, 17.5, 23][j]}" y="6" width="1.8" height="10" fill="${c}"/>`).join('')}`); }
  if (k === 'cap') return s(`<line x1="13" y1="14" x2="13" y2="22" stroke="#999"/><line x1="21" y1="14" x2="21" y2="22" stroke="#999"/><circle cx="17" cy="9" r="7" fill="${ref === 'C1' ? '#3b77c4' : '#d9772b'}"/>`);
  if (k === 'elec') return s(`<rect x="11" y="1" width="12" height="17" rx="2" fill="#1f2b47"/><rect x="19" y="1" width="3" height="17" fill="#b9c0c8"/><line x1="14" y1="18" x2="14" y2="22" stroke="#999"/><line x1="20" y1="18" x2="20" y2="22" stroke="#999"/>`);
  if (k === 'led') return s(`<path d="M8 6 h12 a6 5 0 0 1 0 10 h-12 z" fill="#d7e7f2" stroke="#8aa"/><line x1="0" y1="9" x2="8" y2="9" stroke="#999"/><line x1="0" y1="13" x2="8" y2="13" stroke="#999"/><path d="M27 11 l6 -3 M27 11 l6 3" stroke="var(--ir)"/>`);
  if (k === 'pd') return s(`<rect x="11" y="3" width="12" height="11" fill="#dfe6ea" stroke="#889"/><rect x="14" y="5" width="6" height="6" fill="#3b3f8f"/><line x1="14" y1="14" x2="14" y2="22" stroke="#999"/><line x1="20" y1="14" x2="20" y2="22" stroke="#999"/>`);
  if (k === 'npn') return s(`<path d="M11 14 V7 a6 6 0 0 1 12 0 V14 z" fill="#1a1a1a"/><line x1="13" y1="14" x2="13" y2="22" stroke="#999"/><line x1="17" y1="14" x2="17" y2="22" stroke="#999"/><line x1="21" y1="14" x2="21" y2="22" stroke="#999"/>`);
  if (k === 'ic') return s(`<rect x="6" y="3" width="22" height="16" fill="#1c4f35"/><rect x="11" y="7" width="12" height="8" fill="#161616"/><circle cx="13" cy="9" r="1" fill="#777"/>`);
  if (k === 'cuv') return s(`<rect x="12" y="1" width="10" height="20" fill="none" stroke="#7aa" stroke-width="1.5"/><rect x="13" y="8" width="8" height="12" fill="#cfe4ec"/>`);
  if (k === 'holder' || k === 'jig') return s(`<rect x="5" y="4" width="24" height="15" fill="#26292d"/><rect x="14" y="4" width="6" height="6" fill="var(--panel)"/>`);
  return s(`<rect x="3" y="4" width="28" height="14" rx="2" fill="${ref === 'U1' ? '#0e6c72' : ref === 'BB' ? '#e7e4dc' : '#1c3e8a'}" stroke="#777" stroke-width="0.6"/>`);
}
function partsBox(list) {
  if (!list.length) return '';
  const groups = {};
  list.forEach(r => { const k = WIREREC[r] ? 'wires' : r; (groups[k] = groups[k] || []).push(r); });
  return `<div class="partsbox">${Object.entries(groups).map(([k, rs]) => k === 'wires'
    ? `<span class="pcard" data-sel-wires="${rs.join(',')}">${icon(rs[0])}<span>Jumpers</span><em>×${rs.length}</em></span>`
    : `<span class="pcard" data-sel="${k}">${icon(k)}<b>${k}</b><span>${INFO[k] ? INFO[k].short : k}</span><em>×1</em></span>`).join('')}</div>`;
}

/* ---------------- tabs ---------------- */
function setTab(t) {
  S.tab = t;
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t || (t === 'part' && b.dataset.tab === (S.sel && S.sel.kind === 'wire' ? 'circuit' : 'bom')))));
  render();
}
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
let openKey = '', openSet = [];
function render() {
  const key = S.tab + ':' + S.step;
  const nowOpen = [...body.querySelectorAll('details[open] > summary')].map(x => x.textContent);
  openSet = key === openKey ? nowOpen : []; openKey = key;
  const keep = body.scrollTop;
  if (S.tab === 'guide') renderGuide();
  else if (S.tab === 'bench') renderBench();
  else if (S.tab === 'part') renderPart();
  else if (S.tab === 'bom') renderBOM();
  else renderCircuit();
  body.querySelectorAll('details > summary').forEach(x => { if (openSet.includes(x.textContent)) x.parentElement.open = true; });
  wireUp();
  updateLive(true);
  return keep;
}
function rerender() { const k = body.scrollTop; render(); body.scrollTop = k; }

function renderGuide() {
  const st = STEPS[S.step], ch = chapterOf(S.step);
  const ticks = S.ticks[S.step] || (S.ticks[S.step] = []);
  const items = (st.do || []).map(x => typeof x === 'function' ? x() : x);
  const done = items.filter((_, k) => ticks[k]).length;
  const nIn = ch[2] - ch[1] + 1, kIn = S.step - ch[1] + 1;
  const eyebrow = S.step === 0 ? 'Start here' : nIn > 1 ? `${ch[0]} · step ${kIn} of ${nIn}` : ch[0];
  const nx = STEPS[S.step + 1];
  body.innerHTML = `<div class="stephead"><p class="eyebrow">${eyebrow}${/^Guide/.test(st.pdf) ? ` · ${st.pdf}` : ''}</p><h2>${st.title}</h2></div>
    <div class="progress" title="Progress through the whole project"><div style="width:${(S.step / (NSTEP - 1)) * 100}%"></div></div>
    <p class="goal">${st.goal}</p>
    ${partsBox(st.parts)}
    ${items.length ? `<div class="todohead"><h3>Do this</h3><span class="muted">${done} of ${items.length} done</span></div>
      <ol class="todo">${items.map((x, k) => `<li class="${ticks[k] ? 'done' : ''}"><button type="button" class="tick" data-tick="${k}" aria-pressed="${!!ticks[k]}" aria-label="Mark step ${k + 1} done"><span>${k + 1}</span></button><div>${x}</div></li>`).join('')}</ol>` : ''}
    ${st.custom ? st.custom() : ''}
    ${st.tip ? `<div class="tipbox"><b>Good to know</b>${st.tip}</div>` : ''}
    ${st.check ? `<div class="checkcard"><div class="cctext"><b>Check your work</b><span>${st.check}</span></div><button type="button" class="btn primary" data-run="1">Check it</button><div class="cpresult" id="cpresult"></div></div>` : ''}
    ${(st.more || []).length ? `<p class="morelabel">Go deeper</p>` : ''}
    ${(st.more || []).map(([t, f]) => `<details class="more"><summary>${t}</summary><div>${f()}</div></details>`).join('')}
    <details class="more small allsteps"><summary>See every step</summary><div><ol class="steplist">${CHAPTERS.map(c => `<li class="ch">${c[0]}</li>` + STEPS.slice(c[1], c[2] + 1).map((x, j) => { const i = c[1] + j; return `<li><button type="button" data-step="${i}" ${i === S.step ? 'aria-current="step"' : ''}><span class="n">${i === 0 ? '' : x.n}</span><span>${x.title}</span></button></li>`; }).join('')).join('')}</ol></div></details>
    <div class="stepnav"><button type="button" class="btn" data-step="${Math.max(0, S.step - 1)}" ${S.step === 0 ? 'disabled' : ''}>Back</button>
    ${nx ? `<button type="button" class="btn primary nextlabel" data-step="${S.step + 1}"><small>${S.step === 0 ? 'Start building' : 'Next'}</small>${nx.title} →</button>` : '<span class="muted">You reached the end.</span>'}</div>`;
  if (lastCP && lastCP.step === S.step) showCP(lastCP.res);
}

function renderBench() {
  const sec = (t, html, open) => `<details class="more" ${open ? 'open' : ''}><summary>${t}</summary><div>${html}</div></details>`;
  body.innerHTML = `<p class="eyebrow">Base unit circuit${S.step >= 1 && S.step <= 13 ? ` · as built at step ${STEPS[S.step].n}` : ''}</p><h2>Simulator</h2>
    <p class="goal">Change a value and watch the 3D bench, the meter and the serial window react. Every part uses its datasheet numbers.</p>
    ${sec('Power and code', `<div class="ctl"><label>USB</label><div class="seg"><button type="button" data-usb="1" aria-pressed="${S.usb}">Plugged in</button><button type="button" data-usb="0" aria-pressed="${!S.usb}">Unplugged</button></div></div>
    <div class="ctl"><label for="progSel">Code running</label><select id="progSel">${Object.entries(PROG_NAMES).map(([k, n]) => `<option value="${k}" ${S.program === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    ${S.program === 'none' ? `<div class="ctl"><label>LED</label><div class="seg"><button type="button" data-led="1" aria-pressed="${S.ledOn}">On</button><button type="button" data-led="0" aria-pressed="${!S.ledOn}">Off</button></div></div>` : ''}`, true)}
    ${sec('Sample and room light', sampleWidget(geomMode(S) === 'jig' || geomMode(S) === 'holder') + roomSelect() + `<div class="ctl"><label for="shieldSel">Light shielding</label><select id="shieldSel">${[['auto', 'Match the step'], ['open', 'None (open bench)'], ['jig', 'Cardboard'], ['holder', 'Printed holder'], ['tape', 'Holder + black tape']].map(([k, n]) => `<option value="${k}" ${S.shieldOverride === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`, true)}
    ${sec('Live readings', `<div class="tblwrap"><table class="live"><tbody>
      <tr><td>3.3 V rail</td><td data-live="v33"></td></tr><tr><td>VREF</td><td data-live="vref"></td></tr>
      <tr><td>LED current</td><td data-live="iLed"></td></tr>
      <tr><td>Sensor 1 output (A0)</td><td data-live="outA"></td></tr><tr><td>Sensor 2 output (A1)</td><td data-live="outB"></td></tr><tr><td>ADC</td><td data-live="adc"></td></tr>
      <tr><td>Back rails</td><td data-live="vFar"></td></tr><tr><td>Transistor heat</td><td data-live="pQ"></td></tr>
      <tr><td>Sensor 1 current (LED + room)</td><td data-live="iA"></td></tr><tr><td>Sensor 2 current (LED + room)</td><td data-live="iB"></td></tr></tbody></table></div>`, true)}
    ${sec('Resistor values and LED', rfSelect('A') + rfSelect('B') + `<div class="ctl"><label>LED resistor R1 <span>${(compute({ ...S, step: 12, ledOn: true, usb: true }).led.I * 1e3).toFixed(1)} mA</span></label><div class="seg">${RLED_OPTS.map(([v, n]) => `<button type="button" data-rled="${v}" aria-pressed="${S.rLed === v}">${n}</button>`).join('')}</div></div>
    <div class="ctl"><label>LED brightness (varies part to part)</label><div class="seg">${IE_OPTS.map(([v, n]) => `<button type="button" data-ie="${v}" aria-pressed="${S.ieBin === v}">${n}</button>`).join('')}</div></div>`)}
    ${sec('Run a test', `<div class="seg"><button type="button" data-act="stab">20 readings</button><button type="button" data-act="reins">Reinsert 5 times</button><button type="button" data-act="sweep">All samples</button></div><div id="measOut" class="cpresult"></div>`)}
    ${sec('Break something on purpose', faultWidget(), S.fault !== 'none')}`;
}

function renderPart() {
  if (!S.sel) { body.innerHTML = `<p class="eyebrow">Part</p><h2>Nothing selected</h2><p class="empty">Click a part or wire in the 3D bench, a label, or a name in the guide.</p>`; return; }
  if (S.sel.kind === 'wire') {
    const w = WIREREC[S.sel.id];
    body.innerHTML = `<p class="sheetback"><button type="button" class="btn" data-tabgo="circuit">← Circuit</button></p><p class="eyebrow"><i class="swatch" style="background:${NETS[w.net].color}"></i>${NETS[w.net].name}</p><h2>${w.id}: ${w.purpose}</h2>
      <div class="tblwrap"><table><tbody><tr><th>From</th><td>${H(w.from)}</td></tr><tr><th>To</th><td>${H(w.to)}</td></tr><tr><th>Length</th><td class="num">${Math.round(w.len)} mm of wire</td></tr><tr><th>Added in</th><td>Step ${STEPS[w.step].n}: ${STEPS[w.step].title}</td></tr></tbody></table></div>
      <p class="muted">Pre-cut solid jumpers are tidier for short runs; flexible male-male jumpers work everywhere.</p>`;
    return;
  }
  const ref = S.sel.ref, i = INFO[ref];
  if (!i) { body.innerHTML = `<h2>${(PARTS[ref] && PARTS[ref].info && PARTS[ref].info.name) || ref}</h2><p class="muted">Temporary bench item.</p>`; return; }
  const live = PART_LIVE[ref];
  body.innerHTML = `<p class="sheetback"><button type="button" class="btn" data-tabgo="bom">← Parts</button></p><p class="eyebrow">${/^[A-Z]{3,}$/.test(ref) ? 'Device part' : ref}</p><h2>${i.name}</h2><p class="goal">${i.role}</p>
    ${i.pn ? `<div class="facts"><div class="fact" style="grid-column:1/-1"><span>Part number</span><strong style="font-size:14px">${i.pn}</strong></div>${i.buy && i.buy !== i.pn ? `<div class="fact" style="grid-column:1/-1"><span>What to get</span><strong style="font-size:14px;font-weight:600">${i.buy}</strong></div>` : ''}</div>` : i.buy ? `<p class="muted">${i.buy}</p>` : ''}
    ${i.orient ? `<div class="tipbox"><b>Which way round</b>${i.orient}</div>` : ''}
    ${live ? `<h3>Live in the simulation</h3><div class="tblwrap"><table class="live"><tbody>${live.map(([k, lab]) => `<tr><td>${lab}</td><td data-live="${k}"></td></tr>`).join('')}</tbody></table></div>` : ''}
    ${i.specs ? `<h3>Key specs</h3><ul>${i.specs.map(s => `<li>${s}</li>`).join('')}</ul>` : ''}
    ${i.pins ? `<h3>Connections</h3><div class="tblwrap"><table><thead><tr><th>Pin</th><th>Goes to</th></tr></thead><tbody>${i.pins.map(([a, b]) => `<tr><td class="mono">${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <p class="muted">Added in step ${STEPS[Math.min(i.step, NSTEP - 1)].n}: ${STEPS[Math.min(i.step, NSTEP - 1)].title}. <button type="button" class="show" data-step="${i.step}">Go there</button></p>
    ${i.ds ? `<p><a href="${i.ds}" target="_blank" rel="noopener">Datasheet / reference ↗</a></p>` : ''}`;
}
const PART_LIVE = {
  U1: [['v33', '3V3 pin'], ['usbS', 'USB'], ['d6', 'D6 output'], ['prog', 'Sketch']],
  U2: [['adc', 'Status'], ['a0c', 'A0 input'], ['a1c', 'A1 input']],
  U3: [['vdd8', 'Pin 8 VDD'], ['vref', 'Pins 3 and 5 (VREF)'], ['outA', 'Pin 1 OUT A'], ['outB', 'Pin 7 OUT B']],
  Q1: [['ib', 'Base current'], ['iLed', 'Collector current'], ['vce', 'V CE'], ['pQ', 'Power / temperature rise']],
  D1: [['iLed', 'Forward current'], ['vf', 'Forward voltage'], ['pLed', 'Power (max 180 mW)'], ['ie', 'Radiant intensity on axis'], ['heat', 'Warm-up output loss']],
  R1: [['vR1', 'Voltage across'], ['iLed', 'Current'], ['pR1', 'Power']],
  R6: [['rfA', 'Value'], ['clipIA', 'Clips above']], R7: [['rfB', 'Value'], ['clipIB', 'Clips above']],
  PD1: [['ipAon', 'Signal current (LED on)'], ['ambA', 'Room-light current'], ['outA', 'Amplifier output']],
  PD2: [['ipBon', 'Signal current (LED on)'], ['ambB', 'Room-light current'], ['outB', 'Amplifier output']],
  R4: [['vref', 'VREF node']], R5: [['vref', 'VREF node']], C2: [['vref', 'VREF node']]
};

function renderBOM() {
  const m = v => v ? '$' + (v >= 20 ? Math.round(v).toLocaleString('en-US') : v.toFixed(2)) : '$0';
  const uni = { no: 'Retail only', sponsor: 'Sponsoring lab only', fee: 'Borrow or pay for time' };
  body.innerHTML = `<p class="eyebrow">Prices checked ${PL.checked}</p><h2>Parts</h2>
    <p class="goal">Every component with its main pick and the cheaper pick right under it. List A (lab grade) ≈ <b>${m(PL.totA)}</b>, List B (low cost) ≈ <b>${m(PL.totB)}</b> for the whole project.</p>
    <div class="tipbox"><b>How to read this</b>Prices with ✓ in the PDF were read from the store on ${PL.checked}; others are typical prices. “Not in List B” means the cheaper part is too risky to use.</div>
    ${PL.groups.map(([g, rows]) => `<h3>${g.replace(/^\d+\.\s*/, '')}</h3><div class="plist">${rows.map(r => `<div class="pitem">
      <div class="pname"><b>${r.n}</b>${r.q > 1 ? ` <span class="muted">×${r.q}</span>` : ''}<span class="pu">${uni[r.u]}</span></div>
      <div class="pdesc">${r.d}</div>
      <div class="popt main"><span>Main</span><div><b>${r.m}</b> · ${m(r.mp)}<br><small>${r.mv}</small></div></div>
      ${r.c ? `<div class="popt cheap"><span>Cheaper</span><div>${r.b ? '' : '<em class="nb">Not in List B. </em>'}<b>${r.c}</b> · ${m(r.cp)}${r.t ? `<br><small>${r.t}</small>` : ''}</div></div>` : `<div class="popt cheap"><span>Cheaper</span><div class="muted">Same part in both lists.</div></div>`}
      ${r.f ? `<div class="pflag">⚠ ${r.f}</div>` : ''}</div>`).join('')}</div>`).join('')}
    <details class="more"><summary>Every placed component, by step</summary><div><div class="tblwrap"><table><thead><tr><th>Ref</th><th>Part</th><th>Step</th></tr></thead><tbody>
    ${Object.entries(INFO).filter(([k]) => k !== 'BB').map(([k, v]) => `<tr class="clickable" data-sel="${k}"><td class="id">${/^[A-Z]{3,}$/.test(k) ? '' : k}</td><td>${v.name}</td><td class="num">${STEPS[Math.min(v.step, NSTEP - 1)].n}</td></tr>`).join('')}</tbody></table></div></div></details>`;
}
function renderCircuit() {
  body.innerHTML = `<p class="eyebrow">Base unit circuit · live values</p><h2>Circuit</h2>
    <p class="goal">The schematic updates with the simulator. Labels with the same name are connected.</p>
    <div class="schemwrap">${schematicSVG()}</div>
    <div class="tblwrap" style="margin-top:10px"><table class="live"><tbody><tr><td>Transmission headroom (VREF to top rail)</td><td data-live="headA"></td></tr><tr><td>R6 clips above</td><td data-live="clipIA"></td></tr><tr><td>R7 clips above</td><td data-live="clipIB"></td></tr><tr><td>Cf needed / fitted, channel A</td><td data-live="cfA"></td></tr></tbody></table></div>
    <p class="morelabel">Go deeper</p>
    <details class="more"><summary>Hole-by-hole wiring</summary><div>${wiresHTML()}</div></details>
    <details class="more"><summary>Device pin plan (Nano ESP32)</summary><div><div class="tblwrap"><table><thead><tr><th>Pin</th><th>Goes to</th></tr></thead><tbody>${INFO.ELEC.pins.map(([a, b]) => `<tr><td class="mono">${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div><p class="muted">The chlorine amplifier is a copy of the Stage 1 transmission channel: BPW34 cathode to the inverting input, VREF on the non-inverting input, feedback resistor + small cap, output to ADS1115 A2.</p></div></details>`;
}
function wiresHTML() {
  return `<p class="muted">Every jumper with its exact holes. Rows a–e are the front half, f–j the back half. Tap a row to highlight it.</p>
    <div class="ctl"><label>Wire layers in 3D</label><div class="seg">${Object.entries(LAYERS).map(([k, l]) => `<button type="button" data-layer="${k}" aria-pressed="${l.on}"><i class="swatch" style="background:${l.color}"></i>${l.name}</button>`).join('')}</div></div>
    <div class="tblwrap"><table><thead><tr><th>Wire</th><th>From</th><th>To</th><th>Step</th></tr></thead><tbody>
    ${WIRES.map(w => `<tr class="clickable" data-wire="${w[0]}"><td class="id"><i class="swatch" style="background:${NETS[w[3]].color}"></i>${w[0]}</td><td>${holeLabel(w[1])}</td><td>${holeLabel(w[2])}<br><span class="muted">${w[5]}</span></td><td class="num">${STEPS[w[4]].n}</td></tr>`).join('')}</tbody></table></div>
    <h3>Component legs</h3><div class="tblwrap"><table><thead><tr><th>Part</th><th>Holes</th></tr></thead><tbody>
    ${Object.entries(RES_HOLES).map(([r, h]) => `<tr class="clickable" data-sel="${r}"><td class="id">${r} ${fmtR(resValue(r))}</td><td>${h.map(holeLabel).join(' ↔ ')}</td></tr>`).join('')}
    <tr class="clickable" data-sel="C1"><td class="id">C1 100 nF</td><td>j40 ↔ back − rail col 40</td></tr><tr class="clickable" data-sel="C2"><td class="id">C2 10 µF</td><td>h47 (+) ↔ h48</td></tr>
    <tr class="clickable" data-sel="C3"><td class="id">C3 47 pF</td><td>b40 ↔ b41</td></tr><tr class="clickable" data-sel="C4"><td class="id">C4 47 pF</td><td>h41 ↔ h42</td></tr>
    <tr class="clickable" data-sel="C5"><td class="id">C5 10 µF</td><td>back + rail col 37 (+) ↔ back − rail col 37</td></tr>
    <tr class="clickable" data-sel="Q1"><td class="id">Q1</td><td>E e55 · B e56 · C e57</td></tr>
    <tr class="clickable" data-sel="U3"><td class="id">U3</td><td>pins 1–4: e40–e43 · pins 8–5: f40–f43</td></tr>
    <tr class="clickable" data-sel="U1"><td class="id">U1</td><td>row d cols 3–17 (D13…VIN) · row h cols 3–17 (D12…TX)</td></tr>
    <tr class="clickable" data-sel="U2"><td class="id">U2</td><td>row c cols 22–31 (VDD…A3)</td></tr>
    <tr class="clickable" data-sel="D1"><td class="id">D1 leads</td><td>anode → b59 · cathode → a57</td></tr>
    <tr class="clickable" data-sel="PD1"><td class="id">PD1 leads</td><td>cathode → a41 · anode → front − rail col 45</td></tr>
    <tr class="clickable" data-sel="PD2"><td class="id">PD2 leads</td><td>cathode → j42 · anode → back − rail col 44</td></tr></tbody></table></div>
    <h3>Nets</h3><div class="tblwrap"><table><tbody>${Object.values(NETS).map(n => `<tr><td><i class="swatch" style="background:${n.color}"></i>${n.name}</td><td>${LAYERS[n.layer].name}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------------- schematic ---------------- */
function schematicSVG() {
  const L = []; const w = pts => L.push(`<polyline class="w" points="${pts.map(p => p.join(',')).join(' ')}"/>`);
  const dot = (x, y) => L.push(`<circle cx="${x}" cy="${y}" r="2.6" fill="var(--ink)"/>`);
  const t = (x, y, s, cls = '', anchor = 'start', id = '') => L.push(`<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}" ${id ? `id="${id}"` : ''}>${s}</text>`);
  const gnd = (x, y) => { w([[x, y], [x, y + 6]]); L.push(`<line class="w" x1="${x - 8}" y1="${y + 6}" x2="${x + 8}" y2="${y + 6}"/><line class="w" x1="${x - 5}" y1="${y + 9}" x2="${x + 5}" y2="${y + 9}"/><line class="w" x1="${x - 2}" y1="${y + 12}" x2="${x + 2}" y2="${y + 12}"/>`); };
  const vcc = (x, y, s = '3V3') => { w([[x, y], [x, y - 8]]); L.push(`<line class="w" x1="${x - 8}" y1="${y - 8}" x2="${x + 8}" y2="${y - 8}"/>`); t(x, y - 12, s, '', 'middle'); };
  const tag = (x, y, s, dir = 'r') => { const wd = s.length * 6.2 + 10; const pts = dir === 'r' ? `${x},${y} ${x + 6},${y - 7} ${x + wd},${y - 7} ${x + wd},${y + 7} ${x + 6},${y + 7}` : `${x},${y} ${x - 6},${y - 7} ${x - wd},${y - 7} ${x - wd},${y + 7} ${x - 6},${y + 7}`; L.push(`<polygon points="${pts}" fill="var(--panel)" stroke="var(--ink)" stroke-width="1"/>`); t(dir === 'r' ? x + 8 : x - wd + 4, y + 3.5, s); };
  const zig = (pts) => L.push(`<polyline class="w" points="${pts.map(p => p.join(',')).join(' ')}"/>`);
  const resV = (x, y1, y2, lab, id) => { const m = (y1 + y2) / 2; w([[x, y1], [x, m - 12]]); const z = [[x, m - 12]]; for (let i = 0; i < 6; i++) z.push([x + (i % 2 ? -5 : 5), m - 12 + 2 + i * 4]); z.push([x, m + 12]); zig(z); w([[x, m + 12], [x, y2]]); t(x + 9, m + 3, lab, 'lbl', 'start', id || ''); };
  const resH = (x1, x2, y, lab, id) => { const m = (x1 + x2) / 2; w([[x1, y], [m - 12, y]]); const z = [[m - 12, y]]; for (let i = 0; i < 6; i++) z.push([m - 12 + 2 + i * 4, y + (i % 2 ? -5 : 5)]); z.push([m + 12, y]); zig(z); w([[m + 12, y], [x2, y]]); t(m, y - 8, lab, 'lbl', 'middle', id || ''); };
  const capV = (x, y1, y2, lab) => { const m = (y1 + y2) / 2; w([[x, y1], [x, m - 3]]); w([[x, m + 3], [x, y2]]); L.push(`<line class="w" x1="${x - 8}" y1="${m - 3}" x2="${x + 8}" y2="${m - 3}"/><line class="w" x1="${x - 8}" y1="${m + 3}" x2="${x + 8}" y2="${m + 3}"/>`); t(x + 11, m + 3, lab, 'lbl'); };
  const capH = (x1, x2, y, lab, id) => { const m = (x1 + x2) / 2; w([[x1, y], [m - 3, y]]); w([[m + 3, y], [x2, y]]); L.push(`<line class="w" x1="${m - 3}" y1="${y - 8}" x2="${m - 3}" y2="${y + 8}"/><line class="w" x1="${m + 3}" y1="${y - 8}" x2="${m + 3}" y2="${y + 8}"/>`); t(m, y - 11, lab, 'lbl', 'middle', id || ''); };
  const diodeV = (x, y1, y2, up, kind) => { const m = (y1 + y2) / 2; w([[x, y1], [x, m - 6]]); w([[x, m + 6], [x, y2]]);
    const tri = up ? `${x - 7},${m + 6} ${x + 7},${m + 6} ${x},${m - 6}` : `${x - 7},${m - 6} ${x + 7},${m - 6} ${x},${m + 6}`; const by = up ? m - 6 : m + 6;
    L.push(`<polygon points="${tri}" fill="var(--panel)" stroke="var(--ink)" stroke-width="1.4"/><line class="w" x1="${x - 7}" y1="${by}" x2="${x + 7}" y2="${by}"/>`);
    if (kind === 'led') L.push(`<path class="w ir" d="M${x + 9} ${m - 2} l10 -7 m-4 0 h4 v4 M${x + 9} ${m + 4} l10 -7 m-4 0 h4 v4" />`);
    else L.push(`<path class="w ir" d="M${x - 22} ${m - 12} l10 7 m-4 1 h4 v-4 M${x - 22} ${m - 4} l10 7 m-4 1 h4 v-4" />`); };
  const opamp = (x, y, lab) => { L.push(`<polygon points="${x},${y - 30} ${x},${y + 30} ${x + 56},${y}" fill="var(--panel-2)" stroke="var(--ink)" stroke-width="1.4"/>`); t(x + 5, y - 11, '−', '', 'start'); t(x + 5, y + 19, '+', '', 'start'); t(x + 14, y + 4, lab, 'lbl'); };
  const box = (x, y, wd, ht, title, pins, side = 'r') => { L.push(`<rect class="box" x="${x}" y="${y}" width="${wd}" height="${ht}" rx="4"/>`); t(x + 8, y + 15, title, '', 'start'); pins.forEach(([py, n]) => { t(side === 'r' ? x + wd - 6 : x + 6, py + 3, n, 'lbl', side === 'r' ? 'end' : 'start'); }); };
  // U1
  box(14, 24, 112, 158, 'U1 Nano ESP32', [[56, '3V3'], [80, 'GND'], [104, 'A4/SDA'], [128, 'A5/SCL'], [152, 'D6']]);
  [[56, '3V3'], [80, 'GND'], [104, 'SDA'], [128, 'SCL'], [152, 'D6']].forEach(([y, n]) => { w([[126, y], [150, y]]); tag(150, y, n); });
  // U2
  box(14, 214, 112, 156, 'U2 ADS1115', [[246, 'VDD'], [268, 'GND'], [290, 'SDA'], [312, 'SCL'], [334, 'A0'], [356, 'A1']]);
  [[246, '3V3'], [268, 'GND'], [290, 'SDA'], [312, 'SCL'], [334, 'A0'], [356, 'A1']].forEach(([y, n]) => { w([[126, y], [150, y]]); tag(150, y, n); });
  t(20, 392, 'ADDR → GND (0x48)', 'lbl');
  t(20, 420, 'A0 counts', 'lbl'); t(110, 420, '', 'live', 'end', 'sx-a0c');
  t(20, 436, 'A1 counts', 'lbl'); t(110, 436, '', 'live', 'end', 'sx-a1c');
  // LED driver
  vcc(330, 44); resV(330, 44, 104, 'R1 68 Ω', 'sx-r1'); diodeV(330, 104, 168, false, 'led'); t(344, 140, 'D1 SFH 4550', 'lbl');
  w([[330, 168], [330, 194]]);
  L.push(`<circle cx="318" cy="214" r="17" fill="none" stroke="var(--ink)" stroke-width="1.2"/><line class="w" x1="310" y1="203" x2="310" y2="225"/><line class="w" x1="310" y1="208" x2="330" y2="196"/><line class="w" x1="310" y1="220" x2="330" y2="232"/><polygon points="330,232 322,231 327,225" fill="var(--ink)"/>`);
  w([[330, 196], [330, 194]]); w([[330, 232], [330, 250]]); gnd(330, 250); t(342, 218, 'Q1 PN2222A', 'lbl');
  w([[296, 214], [310, 214]]); dot(270, 214); resH(222, 296, 214, 'R2 1 kΩ'); tag(222, 214, 'D6', 'l');
  resV(270, 214, 266, 'R3 100 kΩ'); gnd(270, 266);
  t(240, 300, 'I LED', 'lbl'); t(330, 300, '', 'live', 'end', 'sx-iled');
  t(240, 316, 'V R1', 'lbl'); t(330, 316, '', 'live', 'end', 'sx-vr1');
  // VREF
  vcc(468, 44); resV(468, 44, 100, 'R4 10 kΩ'); dot(468, 110); w([[468, 100], [468, 120]]); resV(468, 120, 172, 'R5 10 kΩ'); gnd(468, 172);
  w([[468, 110], [520, 110]]); dot(520, 110); capV(520, 110, 150, 'C2 10 µF'); gnd(520, 150); w([[520, 110], [560, 110]]); tag(560, 110, 'VREF');
  t(612, 130, '', 'live', 'start', 'sx-vref');
  // decoupling
  vcc(640, 44); capV(640, 44, 90, 'C1 100 nF'); gnd(640, 90); t(608, 116, 'at U3 pin 8', 'lbl');
  // TIA A
  const ta = (y0, pd, rf, cf, out, idp, idr, ido, label) => {
    const yi = y0 - 15, yp = y0 + 15;
    opamp(520, y0, label);
    w([[456, yi], [520, yi]]); dot(490, yi); diodeV(456, yi, yi + 50, true, 'pd'); gnd(456, yi + 50); t(400, yi + 64, pd, 'lbl');
    w([[506, yp], [520, yp]]); tag(506, yp, 'VREF', 'l');
    w([[490, yi], [490, y0 - 64]]); resH(490, 600, y0 - 64, rf, idr); w([[600, y0 - 64], [600, y0]]);
    w([[490, y0 - 64], [490, y0 - 88]]); capH(490, 600, y0 - 88, cf); w([[600, y0 - 88], [600, y0 - 64]]); dot(490, y0 - 64); dot(600, y0 - 64);
    w([[576, y0], [624, y0]]); dot(600, y0); tag(624, y0, out);
    t(400, yi + 78, '', 'live', 'start', idp); t(624, y0 + 26, '', 'live', 'start', ido);
  };
  ta(320, 'PD1 BPW34', 'R6', 'C3 47 pF', 'A0', 'sx-ipa', 'sx-rfa', 'sx-outa', 'U3A');
  ta(500, 'PD2 BPW34', 'R7', 'C4 47 pF', 'A1', 'sx-ipb', 'sx-rfb', 'sx-outb', 'U3B');
  t(14, 520, 'Vout = VREF + I × Rf', 'lbl'); t(14, 536, 'U3 pin 8 → 3V3, pin 4 → GND', 'lbl');
  return `<svg class="schem" viewBox="0 0 720 580" role="img" aria-label="Circuit schematic with live values">${L.join('')}</svg>`;
}
/* ---------------- live values ---------------- */
let liveR = null, liveOn = null, liveOff = null, liveT = 0;
function fmtCounts(v) { return v === null || v === undefined ? 'open' : Math.round(v / PH.ADC_LSB).toLocaleString('en-US'); }
function updateLive(force) {
  const now = performance.now();
  if (!force && now - liveT < 220) return; liveT = now;
  const r = compute(S, now / 1000);
  const on = compute({ ...S, ledOn: true, usb: true }, 0), off = compute({ ...S, ledOn: false, usb: true }, 0);
  liveR = r; liveOn = on; liveOff = off;
  const clipf = (c) => c ? '<span class="flag clip">CLIPPED</span>' : '';
  const dCounts = (a, b) => (a === null || b === null || !on.adcFound) ? '–' : Math.round((a - b) / PH.ADC_LSB).toLocaleString('en-US');
  const Lv = {
    v33: r.v33.toFixed(3) + ' V', vFar: r.vFar.toFixed(3) + ' V', vref: r.built.opa ? r.vref.toFixed(3) + ' V' : 'not built', vdd8: r.built.opa ? r.vdd8.toFixed(3) + ' V' : 'not built',
    iLed: fmtI(r.led.I) + (r.ledOver ? ' <span class="flag clip">OVER 100 mA</span>' : ''), ib: fmtI(r.led.Ib), vce: r.led.I ? r.led.Vce.toFixed(2) + ' V' : '–', vf: r.led.Vf ? r.led.Vf.toFixed(2) + ' V' : '–',
    pQ: (r.pQ * 1e3).toFixed(1) + ' mW / +' + r.tQ.toFixed(0) + ' °C' + (r.qHot ? ' <span class="flag clip">HOT</span>' : ''),
    pLed: (r.pLed * 1e3).toFixed(0) + ' mW', ie: (r.ie0 * 1000).toFixed(0) + ' mW/sr', heat: '−' + (0.5 * (S.ledHeat || 0)).toFixed(1) + ' %',
    vR1: r.vR1.toFixed(3) + ' V', pR1: (r.pR1 * 1e3).toFixed(1) + ' mW',
    iA: r.built.chA ? fmtI(r.ipA) + ' + ' + fmtI(r.ambA) : 'not built', iB: r.built.chB ? fmtI(r.ipB) + ' + ' + fmtI(r.ambB) : 'not built',
    ipAon: fmtI(on.ipA), ipBon: fmtI(on.ipB), ambA: fmtI(on.ambA), ambB: fmtI(on.ambB),
    outA: (r.outA === null ? 'not built' : r.outA.toFixed(3) + ' V') + clipf(r.clipA), outB: (r.outB === null ? 'not built' : r.outB.toFixed(3) + ' V') + clipf(r.clipB),
    a0off: fmtV(off.outA) + clipf(off.clipA), a0on: fmtV(on.outA) + clipf(on.clipA), a0d: on.outA === null ? '–' : ((on.outA - off.outA) * 1000).toFixed(0) + ' mV',
    a1off: fmtV(off.outB) + clipf(off.clipB), a1on: fmtV(on.outB) + clipf(on.clipB), a1d: on.outB === null ? '–' : ((on.outB - off.outB) * 1000).toFixed(1) + ' mV',
    adc: !r.built.adc ? 'not built' : r.adcFound ? 'found at 0x48' : (S.usb ? '<span class="flag clip">NO ACK</span>' : 'unpowered'),
    a0c: fmtCounts(r.outA), a1c: fmtCounts(r.outB), usbS: S.usb ? 'plugged in' : 'unplugged', d6: r.ledCmd ? 'HIGH' : 'LOW', prog: PROG_NAMES[S.program],
    T: r.mode === 'jig' || r.mode === 'holder' ? (on.T * 100).toFixed(1) + ' %' : '–',
    tD: dCounts(on.outA, off.outA) + clipf(on.clipA), sD: dCounts(on.outB, off.outB) + clipf(on.clipB),
    ratio: on.outA !== null && on.outB !== null && on.outA - off.outA > 0.001 ? ((on.outB - off.outB) / (on.outA - off.outA)).toFixed(4) : '–',
    rfA: fmtR(S.rfA), rfB: fmtR(S.rfB), clipIA: fmtI(1.63 / S.rfA), clipIB: fmtI(1.63 / S.rfB), headA: r.built.opa ? (r.vmax - r.vref).toFixed(2) + ' V' : '–',
    cfA: (cfMin(S.rfA) * 1e12).toFixed(0) + ' / ' + (cfOf(S.rfA) * 1e12).toFixed(0) + ' pF'
  };
  document.querySelectorAll('[data-live]').forEach(el => { const k = el.dataset.live; if (Lv[k] !== undefined && el._v !== Lv[k]) { el.innerHTML = Lv[k]; el._v = Lv[k]; } });
  const sx = { 'sx-a0c': fmtCounts(r.outA), 'sx-a1c': fmtCounts(r.outB), 'sx-iled': fmtI(r.led.I), 'sx-vr1': r.vR1.toFixed(2) + ' V', 'sx-vref': r.built.opa ? r.vref.toFixed(3) + ' V' : '', 'sx-ipa': 'I = ' + fmtI(r.iA), 'sx-ipb': 'I = ' + fmtI(r.iB), 'sx-outa': r.outA === null ? '' : r.outA.toFixed(3) + ' V' + (r.clipA ? ' CLIP' : ''), 'sx-outb': r.outB === null ? '' : r.outB.toFixed(3) + ' V' + (r.clipB ? ' CLIP' : ''), 'sx-rfa': 'R6 ' + fmtR(S.rfA), 'sx-rfb': 'R7 ' + fmtR(S.rfB), 'sx-r1': 'R1 ' + fmtR(S.rLed) };
  Object.entries(sx).forEach(([id, v]) => { const el = document.getElementById(id); if (el && el.textContent !== v) el.textContent = v; });
}

/* ---------------- serial monitor + plotter ---------------- */
const slog = $('slog'), splot = $('splot');
let serialLines = 0; const plotA = [], plotB = []; let plotMode = 'volts';
function serialPrint(line, cls) {
  const div = document.createElement('div'); if (cls) div.className = cls; div.textContent = line; slog.appendChild(div);
  if (++serialLines > 300) { slog.removeChild(slog.firstChild); serialLines--; }
  slog.scrollTop = slog.scrollHeight;
}
function serialClear() { slog.innerHTML = ''; serialLines = 0; plotA.length = 0; plotB.length = 0; }
let runner = null;
function startProgram(name, announce = true) {
  S.program = name; serialClear();
  plotMode = name === 'csv' ? 'delta' : 'volts';
  runner = new Runner(S, name, {
    print: (l, c) => serialPrint(l, c),
    line: o => { plotA.push(o.tD); plotB.push(o.sD); if (plotA.length > 160) { plotA.shift(); plotB.shift(); } },
    sample: (a, b) => { plotA.push(a * PH.ADC_LSB); plotB.push(b * PH.ADC_LSB); if (plotA.length > 240) { plotA.shift(); plotB.shift(); } },
    read: () => { S.lastI2C = performance.now(); }
  });
  $('serial').hidden = name === 'none';
  $('serialTitle').textContent = `${PROG_NAMES[name]} · 115200`;
  if (announce && name !== 'none') serialPrint(S.usb ? `[ ${PROG_NAMES[name]} uploaded, port open ]` : '[ Port closed: plug in USB ]', 'sys');
}
function drawPlot() {
  if (splot.hidden) return;
  const r = splot.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (splot.width !== Math.round(r.width * dpr)) { splot.width = Math.round(r.width * dpr); splot.height = Math.round(r.height * dpr); }
  const g = splot.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = r.width, Hh = r.height; const css = getComputedStyle(document.documentElement);
  g.clearRect(0, 0, W, Hh);
  const series = [[plotA, css.getPropertyValue('--accent').trim(), plotMode === 'delta' ? 'trans_delta' : 'A0 V'], [plotB, css.getPropertyValue('--ir').trim(), plotMode === 'delta' ? 'scatter_delta' : 'A1 V']];
  const half = plotMode === 'delta';
  series.forEach(([arr, col, name], si) => {
    const top = half ? (si ? Hh / 2 : 0) : 0, h = half ? Hh / 2 : Hh;
    let mn = Infinity, mx = -Infinity; arr.forEach(v => { mn = Math.min(mn, v); mx = Math.max(mx, v); });
    if (!half) { mn = 0; mx = 3.3; }
    if (!isFinite(mn)) { mn = 0; mx = 1; } if (mx - mn < 1e-6) { mx += 1; mn -= 1; }
    const pad = (mx - mn) * 0.15; mn -= pad; mx += pad;
    g.strokeStyle = css.getPropertyValue('--line').trim(); g.lineWidth = 1; g.beginPath(); g.moveTo(0, top + h - 0.5); g.lineTo(W, top + h - 0.5); g.stroke();
    g.fillStyle = css.getPropertyValue('--muted').trim(); g.font = `10px ${MONO}`;
    g.fillText(`${name}  ${arr.length ? (half ? Math.round(arr[arr.length - 1]) : arr[arr.length - 1].toFixed(3)) : ''}`, 6 + (half ? 0 : si * 110), top + 12);
    if (half) { g.fillText(Math.round(mx), W - 46, top + 12); g.fillText(Math.round(mn), W - 46, top + h - 4); } else if (si === 0) { g.fillText('3.3 V', W - 34, 12); g.fillText('0 V', W - 24, Hh - 4); }
    if (arr.length < 2) return;
    g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath();
    arr.forEach((v, i) => { const x = (i / (Math.max(arr.length, half ? 40 : 120) - 1)) * W; const y = top + h - ((v - mn) / (mx - mn)) * h; i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
  });
}
$('sMon').addEventListener('click', () => { $('sMon').setAttribute('aria-pressed', 'true'); $('sPlot').setAttribute('aria-pressed', 'false'); slog.hidden = false; splot.hidden = true; });
$('sPlot').addEventListener('click', () => { $('sPlot').setAttribute('aria-pressed', 'true'); $('sMon').setAttribute('aria-pressed', 'false'); slog.hidden = true; splot.hidden = false; drawPlot(); });
$('sSpeed').addEventListener('click', e => { S.speed = S.speed === 1 ? 4 : 1; e.currentTarget.setAttribute('aria-pressed', String(S.speed === 4)); });
$('sClear').addEventListener('click', serialClear);
$('sMin').addEventListener('click', () => $('serial').classList.toggle('min'));

/* ---------------- multimeter ---------------- */
const MP = {
  rail: { label: 'Front rails: red + / black −', red: 'N+29', blk: 'N-29', read: r => r.v33 },
  railF: { label: 'Back rails: red + / black −', red: 'F+29', blk: 'F-29', read: r => r.vFar },
  r1: { label: 'Across R1: red rail end / black a59', red: 'N+59', blk: 'a59', lift: [2, 0], read: r => r.vR1 },
  vref: { label: 'VREF: red on C2 + lead (h47) / black back − rail', red: 'h47', blk: 'F-50', lift: [1.5, 0], read: r => r.vref },
  pin8: { label: 'Op-amp pin 8: red j40 / black back − rail', red: 'j40', blk: 'F-50', lift: [1.5, 0], read: r => r.vdd8 },
  a0: { label: 'A0: red d40 (pin 1 strip) / black front − rail', red: 'd40', blk: 'N-50', read: r => r.outA ?? 0 },
  a1: { label: 'A1: red j41 (pin 7 strip) / black back − rail', red: 'j41', blk: 'F-50', read: r => r.outB ?? 0 },
  cont: { label: 'Continuity: chip pin 1 to header pin 1', mode: 'cont', ok: true },
  contN: { label: 'Continuity: header pin 1 to pin 2 (neighbors)', mode: 'cont', ok: false },
  ot: { label: 'Tester probes', mode: 'ot' }
};
function setMeter(key) {
  S.meter = key; const m = $('meter');
  if (!key) { m.hidden = true; PROBES.visible = false; return; }
  const list = (STEPS[S.step].meter && STEPS[S.step].meter.includes(key)) ? STEPS[S.step].meter : [key];
  $('meterSel').innerHTML = list.map(k => `<option value="${k}" ${k === key ? 'selected' : ''}>${MP[k].label}</option>`).join('');
  m.hidden = false; placeProbes();
}
$('meterSel').addEventListener('change', e => setMeter(e.target.value));
$('meterClose').addEventListener('click', () => { $('meter').hidden = true; PROBES.visible = false; });
function holeTip(id, lift = 0) { const p = V(...holeXYZ(id)); p.y += 0.6 + lift; return p; }
function placeProbes() {
  const m = MP[S.meter]; if (!m) return;
  PROBES.visible = true;
  if (m.mode === 'ot') {
    const t = S.ot.test; const pts = t === 'pv' ? [TRAYPTS.pdK, TRAYPTS.pdA] : t === 'led' ? [TRAYPTS.ledA, TRAYPTS.ledK] : [TRAYPTS.qE, TRAYPTS.qB, TRAYPTS.qC];
    placeProbe(probeRed, pts[S.ot.red] || pts[0], [-0.5, 0.35]); placeProbe(probeBlk, pts[S.ot.blk] || pts[1], [0.5, 0.35]);
  } else if (m.mode === 'cont') {
    const u = PARTS.U3.group; u.updateMatrixWorld(true);
    const p1 = V(-1.905, BB_TOP + 4.3, 3.15).applyMatrix4(u.matrixWorld), h1 = V(-3.81, BB_TOP + 4.3, 3.81 + 0.2).applyMatrix4(u.matrixWorld), h2 = V(-1.27, BB_TOP + 4.3, 3.81 + 0.2).applyMatrix4(u.matrixWorld);
    if (m.ok) { placeProbe(probeRed, p1, [-0.3, -0.5]); placeProbe(probeBlk, h1, [0.3, 0.6]); } else { placeProbe(probeRed, h1, [-0.5, 0.5]); placeProbe(probeBlk, h2, [0.5, 0.5]); }
  } else { placeProbe(probeRed, holeTip(m.red, m.lift ? m.lift[0] : 0), [-0.45, 0.4]); placeProbe(probeBlk, holeTip(m.blk), [0.45, 0.4]); }
}
function updateMeter() {
  if ($('meter').hidden || !S.meter) return;
  const m = MP[S.meter]; let val, unit = 'V DC', mode = 'DC VOLTS · 20 V', probes = m.label;
  if (m.mode === 'ot') { const rd = OT[S.ot.test].read(S.ot.red, S.ot.blk); val = rd ? rd[0] : '0.000'; unit = rd ? rd[1] : 'V'; mode = S.ot.test === 'pv' ? 'DC VOLTS · 2 V' : 'DIODE TEST'; probes = `Red: ${OT[S.ot.test].leads[S.ot.red]} · Black: ${OT[S.ot.test].leads[S.ot.blk]}`; }
  else if (m.mode === 'cont') { val = m.ok ? '0.3' : 'OL'; unit = m.ok ? 'Ω  ♪ beep' : 'Ω'; mode = 'CONTINUITY'; }
  else { const r = compute(S, performance.now() / 1000); const v = m.read(r); val = (v + (v > 0.01 ? gauss() * 0.0006 : 0)).toFixed(v < 2 ? 3 : 2); }
  $('meterVal').textContent = val; $('meterUnit').textContent = unit; $('meterMode').textContent = mode;
  $('meterProbes').innerHTML = `<i style="background:#c8281e"></i>${probes}`;
}

/* ---------------- step navigation ---------------- */
let lastCP = null;
function goStep(i, opts = {}) {
  i = Math.max(0, Math.min(NSTEP - 1, i));
  const prev = S.step; S.step = i; lastCP = null;
  resetStage2();
  const st = STEPS[i];
  const hadFault = S.fault !== 'none';
  if (hadFault && !opts.keepFault) S.fault = 'none';
  if (hadFault) rebuildFaultBits();
  // bench defaults per step
  if (i === 9) { if (S.sampleKey === 'empty') { S.sampleKey = 'di'; S.ntu = 0.1; } }
  if (i === 7 || i === 8) { S.benchAngle = 0; }
  // physical rule: unplug while building, plug in for checks
  S.usb = i === 0 || i >= 12;
  $('usbBtn').setAttribute('aria-pressed', String(S.usb));
  startProgram(st.prog, true);
  applyStep(i, true);
  setMeter(i === 1 ? 'ot' : null);
  $('serial').classList.toggle('min', i < 12);
  $('badgeNum').textContent = i === 0 ? '★' : st.n; $('badgeTitle').textContent = st.title; $('badgeSub').textContent = `${chapterOf(i)[0]} · ${st.sub}`;
  renderChapters();
  $('stepTop').textContent = `${i} / ${NSTEP - 1}`;
  controls.autoRotate = i === 0 && !reduceMotion;
  if (i === 5) startSolder(); else finishSolder();
  if (i === 10) startPrint(); else stopPrint();
  setTimeout(() => frameStep(), reduceMotion ? 0 : (prev === i ? 0 : 120));
  if (S.tab === 'guide' || opts.toGuide) setTab('guide'); else rerender();
  body.scrollTop = 0;
}
function frameStep() {
  const st = STEPS[S.step];
  if (st.cam.tray) { frameBox(new THREE.Box3().setFromObject(TRAY), [0.1, 1.0, 1.3], 30); return; }
  frameRefs(st.cam.refs, st.cam.dir, S.step, st.cam.minR || 30);
}
$('prevTop').addEventListener('click', () => goStep(S.step - 1));
$('nextTop').addEventListener('click', () => goStep(S.step + 1));
window.addEventListener('keydown', e => {
  if (e.target && e.target.closest && e.target.closest('input, textarea, select')) return;
  if (e.key === 'ArrowRight') goStep(S.step + 1);
  if (e.key === 'ArrowLeft') goStep(S.step - 1);
});

/* ---------------- toolbar toggles ---------------- */
function setUSB(on) {
  S.usb = on; $('usbBtn').setAttribute('aria-pressed', String(on));
  if (runner) { runner.reset(); serialClear(); if (S.program !== 'none') serialPrint(on ? '[ Port open ]' : '[ Port closed: USB unplugged ]', 'sys'); }
  if (!on) S.ledOn = false;
  if (S.tab === 'bench') rerender();
}
$('usbBtn').addEventListener('click', () => setUSB(!S.usb));
$('labelsBtn').addEventListener('click', e => { S.labels = !S.labels; e.currentTarget.setAttribute('aria-pressed', String(S.labels)); });
$('beamBtn').addEventListener('click', e => { S.beam = !S.beam; e.currentTarget.setAttribute('aria-pressed', String(S.beam)); });
$('flowBtn').addEventListener('click', e => { S.flow = !S.flow; e.currentTarget.setAttribute('aria-pressed', String(S.flow)); });
$('xrayBtn').addEventListener('click', e => { xray = !xray; e.currentTarget.setAttribute('aria-pressed', String(xray)); ['H1', 'JIG'].forEach(k => setPartOpacity(PARTS[k], PARTS[k].opacity, true)); });
$('resetBtn').addEventListener('click', frameStep);
$('topBtn').addEventListener('click', () => { controls.autoRotate = false; flyTo(V(10, 330, 1), V(10, 0, 0)); });

function renderLegend() {
  $('legend').innerHTML = Object.entries(LAYERS).map(([k, l]) => `<button type="button" class="chip" data-layer="${k}" aria-pressed="${l.on}"><i style="background:${l.color}"></i>${l.name}</button>`).join('');
  $('legend').querySelectorAll('[data-layer]').forEach(b => b.addEventListener('click', () => toggleLayer(b.dataset.layer)));
}
function toggleLayer(k) { LAYERS[k].on = !LAYERS[k].on; applyStep(S.step, false); renderLegend(); if (S.tab === 'circuit') rerender(); }

/* ---------------- fault visuals ---------------- */
function rebuildFaultBits() {
  rebuildResistor('R1'); rebuildResistor('R6'); rebuildResistor('R7');
  rebuildC6();
  ['PD1', 'D1', 'PD2'].forEach(k => { if (PARTS[k].shown) rebuildLeads(PARTS[k]); });
}
function setFault(k) {
  S.fault = k;
  rebuildFaultBits();
  applyStep(S.step, false);
  if (runner) { runner.reset(); serialClear(); }
  rerender();
  if (k !== 'none') toast(`Fault injected: ${FAULTS[k].name}`);
}

/* ---------------- checkpoints ---------------- */
function showCP(res) {
  const el = $('cpresult'); if (!el) return;
  el.innerHTML = `<div class="verdict ${res.pass ? 'pass' : 'fail'}"><b>${res.pass ? '✓ Looks right' : '✗ Not yet'}</b><span>${res.title}</span></div>${res.lines.length ? `<details class="more small"><summary>What the bench reads</summary><div><ul>${res.lines.map(l => `<li>${l}</li>`).join('')}</ul></div></details>` : ''}`;
  const cc = el.closest('.checkcard'); if (cc) cc.classList.toggle('passed', res.pass);
}
function runCheckpoint() {
  const i = S.step;
  if (i !== 1 && i !== 5 && i !== 10) setUSB(true);
  const st = STEPS[i]; if (st.prog !== 'none' && S.program !== st.prog) startProgram(st.prog);
  if (st.meter && !S.meter) setMeter(st.meter[0]);
  $('serial').classList.remove('min');
  let res;
  const on = compute({ ...S, ledOn: true }, 0), off = compute({ ...S, ledOn: false }, 0);
  const r = compute(S, 0);
  if (i === 1) {
    S.ot.done = { pv: 1, led: 1, q: 1 };
    res = { pass: true, title: 'All three diodes identified.', lines: ['BPW34: +0.352 V with red on the plain lead → plain lead is the anode, notch lead the cathode.', 'SFH 4550: 1.096 V with red on the long lead, OL reversed → long lead is the anode.', 'PN2222A: 0.684 V B→E and 0.677 V B→C, OL everywhere else → middle leg is the base.', 'MCP6072: dot at pin 1, matched to the adapter “1”.'] };
  } else if (i === 2) {
    const ok = r.v33 > 3.2 && r.v33 < 3.4 && r.vFar > 3.2;
    res = { pass: ok, title: ok ? 'Rails are good.' : 'A rail is missing.', lines: [`Front rails: ${r.v33.toFixed(3)} V`, `Back rails: ${r.vFar.toFixed(3)} V`, ok ? 'Unplug USB before Step 2.' : FAULTS.split.fix] };
    setMeter(ok ? 'railF' : 'railF');
  } else if (i === 3) {
    const ok = r.adcFound;
    res = { pass: ok, title: ok ? 'ADC answers at 0x48.' : 'No ACK from the ADC.', lines: [ok ? 'Serial: ADC FOUND, then A0 raw values that wander (A0 is open).' : 'Serial: ADC NOT FOUND. Check 3.3 V, GND, SDA = A4 (col 10 → col 25), SCL = A5 (col 11 → col 24).'] };
  } else if (i === 4) {
    const ok = on.led.I > 0.015 && on.led.I < 0.04 && !on.qHot;
    res = { pass: ok, title: ok ? 'LED switches cleanly.' : 'LED branch is wrong.', lines: [`LED on: ${fmtI(on.led.I)} (R1 reads ${on.vR1.toFixed(2)} V)`, `LED off: ${fmtI(off.led.I)}`, `Q1: ${(on.pQ * 1e3).toFixed(1)} mW, about +${on.tQ.toFixed(0)} °C`].concat(S.fault !== 'none' ? [FAULTS[S.fault].fix] : []) };
    setMeter('r1');
  } else if (i === 5) {
    res = { pass: true, title: 'Joints good.', lines: ['Chip pin 1 to header pin 1: 0.3 Ω, beeps.', 'Header pin 1 to pin 2: OL. Repeat for all 7 neighbor pairs on each side.'] };
  } else if (i === 6) {
    const ok = r.vref > 1.6 && r.vref < 1.7 && r.vdd8 > 3.2;
    res = { pass: ok, title: ok ? 'Op-amp powered, VREF good.' : 'VREF or supply is wrong.', lines: [`VREF: ${r.vref.toFixed(3)} V`, `Pin 8: ${r.vdd8.toFixed(3)} V`].concat(S.fault !== 'none' ? [FAULTS[S.fault].fix] : []) };
    setMeter('vref');
  } else if (i === 7) {
    const d = on.outA - off.outA; const ok = d > 0.1 && !on.clipA && !off.clipA;
    res = { pass: ok, title: ok ? 'Transmission channel responds.' : on.clipA ? 'A0 is clipped at the rail.' : 'A0 does not respond.', lines: [`A0 off: ${off.outA.toFixed(3)} V · on: ${on.outA.toFixed(3)} V · delta ${(d * 1000).toFixed(0)} mV`, on.clipA ? `PD1 gets ${fmtI(on.iA)}; 10 kΩ allows ${fmtI(1.63 / S.rfA)}. Move the LED back or lower R6.` : `PD1 current ${fmtI(on.ipA)} at ${S.benchDist} mm.`] };
    setMeter('a0');
  } else if (i === 8) {
    const withT = compute({ ...S, ledOn: true }, 0), noneOn = compute({ ...S, target: 'none', ledOn: true }, 0), noneOff = compute({ ...S, target: 'none', ledOn: false }, 0);
    const dT = (withT.outB - off.outB) / PH.ADC_LSB, dN = (noneOn.outB - noneOff.outB) / PH.ADC_LSB;
    const ok = dT - dN > 15 && !withT.clipB && !off.clipB;
    res = { pass: ok, title: ok ? 'Scatter channel responds.' : withT.clipB || off.clipB ? 'A1 is clipped.' : 'Scatter change too small.', lines: [`With ${TARGETS.find(t => t[0] === S.target)[1].toLowerCase()}: delta ${dT.toFixed(0)} counts`, `With nothing in the beam: delta ${dN.toFixed(0)} counts`, withT.clipB || off.clipB ? 'Room light or a white card saturates A1. Shield it, use the milky vial, or go back to 100 kΩ.' : 'Good: the difference comes from scattering by the sample.'] };
    setMeter('a1');
  } else if (i === 9 || i === 11) {
    const runs = k => { const C = { ...S, sampleKey: k, ntu: SAMPLES.find(x => x[0] === k)[2] }; const out = []; for (let n = 0; n < 4; n++) { reseat(C); const a = compute({ ...C, ledOn: true }, 0), b = compute({ ...C, ledOn: false }, 0); out.push([(a.outA - b.outA) / PH.ADC_LSB, (a.outB - b.outB) / PH.ADC_LSB, a.clipA || b.clipA]); } return out; };
    const clear = runs('di'), cloudy = runs('cloudy');
    const sc = stats(clear.map(x => x[0])), sb = stats(clear.map(x => x[1]));
    const consistent = cloudy.every((c, k) => c[0] < clear[k][0] && c[1] > clear[k][1]);
    const clipped = clear.some(x => x[2]);
    const lim = i === 9 ? [0.10, 0.6] : [0.03, 0.10];
    const ok = consistent && !clipped && sc.cv < lim[0] && sb.cv < lim[1];
    res = { pass: ok, title: ok ? 'Geometry works.' : clipped ? 'Transmission clips: lower R6.' : 'Not repeatable enough yet.', lines: [
      `Clear trans_delta over 4 reinsertions: ${Math.round(sc.mean)} ± ${Math.round(sc.sd)} counts (${(sc.cv * 100).toFixed(1)} %)`,
      `Clear scatter_delta: ${sb.mean.toFixed(1)} ± ${sb.sd.toFixed(1)} counts (${(sb.cv * 100).toFixed(0)} %)`,
      `Cloudy is lower in transmission and higher in scatter every time: ${consistent ? 'yes' : 'no'}`,
      clipped ? `Transmission sits at the rail with R6 = ${fmtR(S.rfA)}. Open Bench sim › Gains and choose 2.2 kΩ + 10 pF.` : i === 11 ? 'Compare with Step 7: the holder should cut the spread by several times.' : 'Scatter spread is large in a hand-cut jig; the printed holder fixes that.'] };
  } else if (i === 10) {
    res = { pass: S.cuvSide + 0.4 > S.cuvSide, title: 'Printed. Dry-fit the cuvette.', lines: [`Slot ${(S.cuvSide + 0.4).toFixed(2)} mm for a ${S.cuvSide.toFixed(2)} mm cuvette: 0.20 mm gap each side.`, '150 layers at 0.20 mm. If the cuvette binds only at the bottom, that is elephant\'s foot.'] };
    startPrint();
  } else if (i === 12) {
    const o = runOffline({ ...S }, 'csv', 6);
    const L = o.lines; const ok = L.length >= 5 && L.every(l => l.tD > 0 && l.sD > 0 && l.tOn < (on.vmax - 0.01) / PH.ADC_LSB);
    res = { pass: ok, title: ok ? 'Firmware streaming.' : 'Check the deltas.', lines: L.slice(0, 4).map(l => `<code>${l.ms},${l.tOff},${l.tOn},${l.tD},${l.sOff},${l.sOn},${l.sD}</code>`).concat([ok ? `Line spacing ≈ ${((L[L.length - 1].ms - L[0].ms) / (L.length - 1) / 1000).toFixed(2)} s.` : 'A reading sits at the rail or a delta is zero. See Step 5 and the gain options.']) };
  } else res = { pass: true, title: 'Done.', lines: [] };
  lastCP = { step: i, res }; showCP(res);
}

/* ---------------- acceptance tests ---------------- */
function runAcceptance() {
  setUSB(true);
  const base = { ...S, sampleKey: 'cloudy', ntu: 60 };
  const on = compute({ ...base, ledOn: true }, 0), off = compute({ ...base, ledOn: false }, 0);
  const clearOn = compute({ ...base, sampleKey: 'di', ntu: 0.1, ledOn: true }, 0), clearOff = compute({ ...base, sampleKey: 'di', ntu: 0.1, ledOn: false }, 0);
  const st = runOffline(base, 'csv', 20);
  const tD = st.lines.map(l => l.tD), sD = st.lines.map(l => l.sD);
  const sT = stats(tD), sS = stats(sD);
  const rein = []; const C = { ...base }; for (let k = 0; k < 5; k++) { reseat(C); const a = compute({ ...C, ledOn: true }, 0), b = compute({ ...C, ledOn: false }, 0); rein.push((a.outA - b.outA) / PH.ADC_LSB); }
  const sR = stats(rein);
  const shieldRatio = PH.SHIELD[shieldKey(base)];
  const lo = 0.05, hi = 3.25;
  const inr = v => v !== null && v > lo && v < hi;
  const res = [
    [on.v33 > 3.25 && on.v33 < 3.35 && off.v33 > 3.25, `${off.v33.toFixed(3)} V off, ${on.v33.toFixed(3)} V on`],
    [on.vref > 1.6 && on.vref < 1.7, `${on.vref.toFixed(3)} V`],
    [on.adcFound, on.adcFound ? 'found at 0x48' : 'no ACK'],
    [on.led.I > 0.015 && on.led.I < 0.04, `${fmtI(on.led.I)} on`],
    [sT.mean > 500, `mean ${Math.round(sT.mean)} counts`],
    [((clearOn.outB - clearOff.outB) - (on.outB - off.outB)) / PH.ADC_LSB < -10, `clear ${((clearOn.outB - clearOff.outB) / PH.ADC_LSB).toFixed(0)} → cloudy ${((on.outB - off.outB) / PH.ADC_LSB).toFixed(0)} counts`],
    [inr(on.outA) && inr(off.outA) && inr(on.outB) && inr(off.outB), `A0 ${fmtV(off.outA)}→${fmtV(on.outA)}, A1 ${fmtV(off.outB)}→${fmtV(on.outB)}`],
    [!on.qHot && !on.opaHot && on.led.I < 0.1, `Q1 +${on.tQ.toFixed(0)} °C, LED ${fmtI(on.led.I)}`],
    [sR.cv < 0.03, `spread ${(sR.cv * 100).toFixed(1)} %`],
    [shieldRatio <= 0.02, `room light reduced to ${(shieldRatio * 100).toFixed(2)} % of open bench`],
    [sT.cv < 0.01 && sS.cv < 0.05, `CV ${(sT.cv * 100).toFixed(2)} % / ${(sS.cv * 100).toFixed(1)} %`],
    [null, 'check by hand']
  ];
  res.forEach(([ok, txt], i) => { const el = $('acc' + i); if (el) el.innerHTML = `<span class="pill ${ok === null ? 'warn' : ok ? 'pass' : 'fail'}">${ok === null ? 'YOU' : ok ? 'PASS' : 'FAIL'}</span><span class="muted mono" style="display:block;font-size:10.5px">${txt}</span>`; });
}

/* ---------------- measurements in bench tab ---------------- */
function faultNote() { return S.fault !== 'none' ? `<p class="pill fail" style="display:inline-block">Fault injected: ${FAULTS[S.fault].name}</p>` : ''; }
function measStab() {
  const o = runOffline({ ...S }, 'csv', 20); const a = stats(o.lines.map(l => l.tD)), b = stats(o.lines.map(l => l.sD));
  $('measOut').innerHTML = faultNote() + `<b>20 readings, ${SAMPLES.find(x => x[0] === S.sampleKey)[1].toLowerCase()}</b><ul><li>trans_delta ${Math.round(a.mean)} ± ${a.sd.toFixed(1)} (CV ${(a.cv * 100).toFixed(2)} %), range ${a.min}–${a.max}</li><li>scatter_delta ${a.n ? b.mean.toFixed(1) : '–'} ± ${b.sd.toFixed(1)} (CV ${(b.cv * 100).toFixed(1)} %)</li><li>The slow fall in trans_delta is LED warm-up (−0.5 %/°C).</li></ul>`;
}
function measReins() {
  const C = { ...S }; const T = [], Sx = [];
  for (let k = 0; k < 5; k++) { reseat(C); const a = compute({ ...C, ledOn: true }, 0), b = compute({ ...C, ledOn: false }, 0); T.push((a.outA - b.outA) / PH.ADC_LSB); Sx.push((a.outB - b.outB) / PH.ADC_LSB); }
  const a = stats(T), b = stats(Sx);
  $('measOut').innerHTML = faultNote() + `<b>5 reinsertions (${geomMode(S)})</b><ul><li>trans_delta ${T.map(Math.round).join(', ')}: spread ${(a.cv * 100).toFixed(1)} %</li><li>scatter_delta ${Sx.map(v => v.toFixed(0)).join(', ')}: spread ${(b.cv * 100).toFixed(0)} %</li></ul>`;
}
function measSweep() {
  const rows = SAMPLES.filter(x => x[0] !== 'empty').map(([k, n, ntu]) => { const a = compute({ ...S, sampleKey: k, ntu, ledOn: true }, 0), b = compute({ ...S, sampleKey: k, ntu, ledOn: false }, 0); const t = (a.outA - b.outA) / PH.ADC_LSB, s = (a.outB - b.outB) / PH.ADC_LSB; return `<tr><td>${n}</td><td class="num">${ntu}</td><td class="num">${Math.round(t)}${a.clipA ? ' clip' : ''}</td><td class="num">${s.toFixed(0)}${a.clipB ? ' clip' : ''}</td><td class="num">${t > 0 ? (s / t).toFixed(4) : '–'}</td></tr>`; });
  $('measOut').innerHTML = faultNote() + `<b>Sample sweep at the current gains</b><div class="tblwrap"><table><thead><tr><th>Sample</th><th>≈NTU</th><th>trans Δ</th><th>scatter Δ</th><th>ratio</th></tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="muted">Scatter rises then flattens as the sample darkens the beam before and after the viewed region. The ratio keeps rising, which is why ratio instruments exist.</p>`;
}

/* ---------------- event wiring for panel content ---------------- */
function wireUp() {
  body.querySelectorAll('[data-step]').forEach(el => el.addEventListener('click', () => goStep(+el.dataset.step)));
  body.querySelectorAll('[data-sel]').forEach(el => el.addEventListener('click', () => selectPart(el.dataset.sel, S.tab !== 'guide')));
  body.querySelectorAll('[data-sel-wires]').forEach(el => el.addEventListener('click', () => { const ids = el.dataset.selWires.split(','); flashWires(ids); frameRefs(ids, [0.1, 0.9, 1], S.step, 25); }));
  body.querySelectorAll('[data-wire]').forEach(el => el.addEventListener('click', () => selectWire(el.dataset.wire, S.tab !== 'guide')));
  body.querySelectorAll('[data-hole]').forEach(el => el.addEventListener('click', () => flashHole(el.dataset.hole)));
  body.querySelectorAll('[data-copy]').forEach(el => el.addEventListener('click', () => {
    const src = CODES[el.dataset.copy];
    const done = () => { el.textContent = 'Copied'; setTimeout(() => { el.textContent = 'Copy'; }, 1400); };
    try { navigator.clipboard.writeText(src).then(done).catch(() => selectCode(el.dataset.copy)); } catch (e) { selectCode(el.dataset.copy); }
  }));
  body.querySelectorAll('[data-run]').forEach(el => el.addEventListener('click', runCheckpoint));
  body.querySelectorAll('[data-tick]').forEach(el => el.addEventListener('click', () => { const t = S.ticks[S.step]; const k = +el.dataset.tick; t[k] = !t[k]; rerender(); }));
  body.querySelectorAll('[data-tabgo]').forEach(el => el.addEventListener('click', () => setTab(el.dataset.tabgo)));
  body.querySelectorAll('[data-act]').forEach(el => el.addEventListener('click', () => {
    const a = el.dataset.act;
    if (a === 'cycle') startCycle();
    if (a === 'shell') setShell(!PRD.shellOpen);
    if (a === 'resolder') startSolder(); if (a === 'print') startPrint(); if (a === 'accept') runAcceptance();
    if (a === 'reseat') { reseat(S); const ri = $('reseatInfo'); if (ri) ri.textContent = `seat factor T ${S.jit.t.toFixed(3)} · S ${S.jit.s.toFixed(3)}`; updateLive(true); toast('Cuvette pulled and reinserted'); }
    if (a === 'stab') measStab(); if (a === 'reins') measReins(); if (a === 'sweep') measSweep();
  }));
  body.querySelectorAll('[data-ot]').forEach(el => el.addEventListener('click', () => { S.ot.test = el.dataset.ot; S.ot.red = S.ot.test === 'q' ? 1 : 0; S.ot.blk = S.ot.test === 'q' ? 0 : 1; setMeter('ot'); rerender(); }));
  const otR = $('otRed'), otB = $('otBlk');
  if (otR) otR.addEventListener('change', e => { S.ot.red = +e.target.value; placeProbes(); rerender(); });
  if (otB) otB.addEventListener('change', e => { S.ot.blk = +e.target.value; placeProbes(); rerender(); });
  body.querySelectorAll('[data-target]').forEach(el => el.addEventListener('click', () => { S.target = el.dataset.target; rerender(); }));
  body.querySelectorAll('[data-sample]').forEach(el => el.addEventListener('click', () => { const s = SAMPLES.find(x => x[0] === el.dataset.sample); S.sampleKey = s[0]; S.ntu = s[2]; applyStep(S.step, false); rerender(); }));
  body.querySelectorAll('[data-room]').forEach(el => el.addEventListener('click', () => { S.room = +el.dataset.room; rerender(); }));
  body.querySelectorAll('[data-rfa]').forEach(el => el.addEventListener('click', () => { S.rfA = +el.dataset.rfa; rebuildResistor('R6'); rebuildC6(); applyStep(S.step, false); rerender(); }));
  body.querySelectorAll('[data-rfb]').forEach(el => el.addEventListener('click', () => { S.rfB = +el.dataset.rfb; rebuildResistor('R7'); rerender(); }));
  body.querySelectorAll('[data-rled]').forEach(el => el.addEventListener('click', () => { S.rLed = +el.dataset.rled; rebuildResistor('R1'); rerender(); }));
  body.querySelectorAll('[data-ie]').forEach(el => el.addEventListener('click', () => { S.ieBin = +el.dataset.ie; rerender(); }));
  body.querySelectorAll('[data-usb]').forEach(el => el.addEventListener('click', () => setUSB(el.dataset.usb === '1')));
  body.querySelectorAll('[data-led]').forEach(el => el.addEventListener('click', () => { S.ledOn = el.dataset.led === '1'; rerender(); }));
  body.querySelectorAll('[data-ina]').forEach(el => el.addEventListener('click', () => { S.showINA = el.dataset.ina === '1'; applyStep(S.step, true); rerender(); }));
  body.querySelectorAll('[data-layer]').forEach(el => el.addEventListener('click', () => toggleLayer(el.dataset.layer)));
  body.querySelectorAll('[data-fault]').forEach(el => el.addEventListener('click', () => { const k = el.dataset.fault; const need = FAULTS[k].minStep; if (effStep(S) < need) goStep(Math.max(need, 12), { keepFault: true }); setFault(k); }));
  const fs = $('faultSel'); if (fs) fs.addEventListener('change', e => setFault(e.target.value));
  const ps = $('progSel'); if (ps) ps.addEventListener('change', e => { startProgram(e.target.value); rerender(); });
  const sh = $('shieldSel'); if (sh) sh.addEventListener('change', e => { S.shieldOverride = e.target.value; rerender(); });
  const bd = $('bDist'); if (bd) bd.addEventListener('input', e => { S.benchDist = +e.target.value; $('bDistV').textContent = S.benchDist + ' mm'; applyStep(S.step, false); updateLive(true); });
  const ba = $('bAng'); if (ba) ba.addEventListener('input', e => { S.benchAngle = +e.target.value; $('bAngV').textContent = S.benchAngle + '°'; applyStep(S.step, false); updateLive(true); });
  dashWire();
  const cs = $('cuvSide'); if (cs) cs.addEventListener('input', e => { S.cuvSide = +e.target.value; const lab = cs.previousElementSibling.querySelector('span'); if (lab) lab.textContent = `${S.cuvSide.toFixed(2)} mm → slot ${(S.cuvSide + 0.4).toFixed(2)} mm`; });
}
function selectCode(id) { const pre = $('code-' + id); if (!pre) return; const rg = document.createRange(); rg.selectNodeContents(pre); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(rg); toast('Selected. Press Ctrl+C to copy.'); }
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 2200); }

/* ---------------- selection + highlight ---------------- */
let hiMeshes = [];
function clearHi() { hiMeshes.forEach(m => { if (m.material.emissive && !m.userData.powerLed) { m.material.emissive.set('#000000'); m.material.emissiveIntensity = 1; } }); hiMeshes = []; }
function hiObj(obj) { const acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#a9520c'; obj.traverse(m => { if (m.isMesh && m.material && m.material.emissive && !m.userData.glow && !m.userData.powerLed) { m.material.emissive.set(acc); m.material.emissiveIntensity = 0.38; hiMeshes.push(m); } }); }
function selectPart(ref, toTab = true) {
  clearHi(); S.sel = { kind: 'part', ref };
  const rec = PARTS[ref]; if (rec) { hiObj(rec.group); if (rec.leads) hiObj(rec.leads); }
  if (rec && rec.shown) frameRefs([ref], [0.25, 0.85, 1], S.step, ['BB', 'H1', 'JIG'].includes(ref) ? 40 : 14);
  else if (rec) toast(`${ref} is installed in Step ${STEPS[Math.min(rec.step, NSTEP - 1)].n}`);
  if (toTab) setTab('part');
}
function selectWire(id, toTab = true) { clearHi(); S.sel = { kind: 'wire', id }; const w = WIREREC[id]; if (w) { hiObj(w.group); if (w.shown) frameRefs([id], [0.1, 0.9, 1], S.step, 18); else toast(`${id} is added in Step ${STEPS[w.step].n}`); } if (toTab) setTab('part'); }
function flashWires(ids) { clearHi(); ids.forEach(id => WIREREC[id] && hiObj(WIREREC[id].group)); setTimeout(clearHi, 2500); }
const holeMark = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.28, 10, 30), new THREE.MeshBasicMaterial({ color: '#ff8a1f' }));
holeMark.rotation.x = Math.PI / 2; holeMark.visible = false; holeMark.userData.noPick = true; scene.add(holeMark);
let holeMarkT = 0;
function flashHole(id) {
  holeMark.position.copy(V(...holeXYZ(id))).add(V(0, 0.15, 0)); holeMark.visible = true; holeMarkT = performance.now();
  const p = holeMark.position.clone(); flyTo(p.clone().add(V(8, 55, 50)), p);
  toast(`${holeLabel(id)}${/^[a-j]/.test(id) ? `: column ${id.slice(1)}, row ${id[0]} (${'abcde'.includes(id[0]) ? 'front' : 'back'} half)` : ''}`);
}

/* ---------------- picking ---------------- */
const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2(); const tip = $('tip');
function shownChain(o) { while (o) { if (o.visible === false) return false; o = o.parent; } return true; }
function pick(ev) {
  const rc = renderer.domElement.getBoundingClientRect();
  mouse.set(((ev.clientX - rc.left) / rc.width) * 2 - 1, -((ev.clientY - rc.top) / rc.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const tg = PICK.filter(m => !m.userData.noPick && shownChain(m) && m.material && m.material.opacity > 0.15 && !(xray && m.userData.ref === 'H1') && !(m.userData.ref === 'BB'));
  const hit = ray.intersectObjects(tg, false)[0];
  return hit ? hit.object : null;
}
let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; controls.autoRotate = false; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) { down = null; return; }
  down = null; const o = pick(e); if (!o) { clearHi(); S.sel = null; return; }
  if (o.userData.wire && WIREREC[o.userData.wire]) selectWire(o.userData.wire); else if (o.userData.ref) selectPart(o.userData.ref);
});
renderer.domElement.addEventListener('dblclick', e => { const o = pick(e); if (o && o.userData.ref && PARTS[o.userData.ref]) frameRefs([o.userData.ref], [0.3, 0.8, 1], S.step, 8); });
let hoverRaf = 0;
renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || hoverRaf || e.buttons) return;
  hoverRaf = requestAnimationFrame(() => {
    hoverRaf = 0; const o = pick(e);
    if (!o) { tip.hidden = true; renderer.domElement.style.cursor = ''; return; }
    const rc = vp.getBoundingClientRect();
    if (o.userData.wire && WIREREC[o.userData.wire]) { const w = WIREREC[o.userData.wire]; tip.innerHTML = `<b>${w.id}</b>${holeLabel(w.from)} → ${holeLabel(w.to)}`; }
    else { const i = INFO[o.userData.ref]; tip.innerHTML = `<b>${o.userData.ref}</b>${i ? i.name : (PARTS[o.userData.ref] && PARTS[o.userData.ref].info ? PARTS[o.userData.ref].info.name : '')}`; }
    tip.style.left = Math.min(e.clientX - rc.left + 14, rc.width - 300) + 'px'; tip.style.top = (e.clientY - rc.top + 14) + 'px';
    tip.hidden = false; renderer.domElement.style.cursor = 'pointer';
  });
});
renderer.domElement.addEventListener('pointerleave', () => { tip.hidden = true; });

/* ---------------- step 4A soldering + step 8 printing ---------------- */
let solder = null, printJob = null;
function startSolder() { solder = { t0: performance.now() + (reduceMotion ? -1e5 : 900) }; U3joints.forEach(j => { j.visible = false; }); }
function finishSolder() { solder = null; U3chip.position.y = 0; U3joints.forEach(j => { j.visible = true; }); }
function tickSolder(now) {
  if (!solder) return;
  const t = (now - solder.t0) / 1000;
  U3chip.position.y = t < 0 ? 10 : t < 0.8 ? 10 * (1 - easeOut(t / 0.8)) : 0;
  U3joints.forEach((j, i) => { const at = 1.2 + i * (i < 2 ? 0.8 : 0.32); j.visible = t > at; if (t > at && t < at + 0.3) j.scale.setScalar(0.5 + (t - at) * 1.6); });
  if (t > 9) { U3joints.forEach(j => j.scale.set(j.scale.x > 1.1 ? 1 : j.scale.x, j.scale.y, j.scale.z)); solder = null; }
}
function startPrint() { printJob = { t0: performance.now() + 700, dur: reduceMotion ? 1 : 9000 }; printPlane.constant = HOLDER_PRINT[1] - 0.01; }
function stopPrint() { printJob = null; printPlane.constant = 1e4; }
function tickPrint(now) {
  if (!printJob) return;
  const t = Math.max(0, Math.min(1, (now - printJob.t0) / printJob.dur)); const h = 30 * t;
  printPlane.constant = HOLDER_PRINT[1] + h + 0.01;
  const k = (now - printJob.t0) / 1000;
  printer.head.position.set(Math.sin(k * 5.3) * 26, HOLDER_PRINT[1] + h - 5 + 0.2, Math.cos(k * 3.7) * 26);
  printer.rail.position.y = printer.head.position.y + 20; printer.rail.position.z = printer.head.position.z;
  const ps = $('printStat'); if (ps) ps.textContent = t < 1 ? `layer ${Math.max(1, Math.ceil(t * 150))} / 150 · ${h.toFixed(1)} mm` : 'done · 150 layers';
  if (t >= 1) { printJob = null; printPlane.constant = 1e4; printer.head.position.y = HOLDER_PRINT[1] + 45; printer.rail.position.y = HOLDER_PRINT[1] + 65; }
}

/* ---------------- per-frame visuals ---------------- */
const _q = new THREE.Quaternion(), _v = V(), _d = V();
function tickVisuals(now) {
  const r = compute(S, now / 1000);
  // Nano power LED
  const pl = PARTS.U1.powerLed; pl.material.emissive.set(S.usb ? '#38ff7a' : '#000000'); pl.material.emissiveIntensity = S.usb ? 2.2 : 0;
  // LED glow
  const d1 = PARTS.D1, on = r.led.I > 0 && d1.group.visible;
  d1.glow.material.opacity = on ? 0.18 + 0.55 * Math.min(1, r.led.I / 0.03) : 0;
  // heat glow on faults
  if (PARTS.Q1.group.visible) PARTS.Q1.group.children.forEach(c => { if (c.isMesh && c.material.emissive && !hiMeshes.includes(c)) { c.material.emissive.set(r.qHot ? '#ff3b10' : '#000000'); c.material.emissiveIntensity = r.qHot ? 0.6 + 0.3 * Math.sin(now / 200) : 1; } });
  if (PARTS.U3.group.visible) U3chip.children.forEach(c => { if (c.isMesh && c.material.emissive && !hiMeshes.includes(c)) { c.material.emissive.set(r.opaHot ? '#ff3b10' : '#000000'); c.material.emissiveIntensity = r.opaHot ? 0.5 + 0.3 * Math.sin(now / 180) : 1; } });
  // beam
  const mode = r.mode;
  if (S.beam && on) {
    d1.group.updateMatrixWorld(true);
    const tipP = V(8.6, 0, 0).applyMatrix4(d1.group.matrixWorld); const dir = V(1, 0, 0).transformDirection(d1.group.matrixWorld);
    let L = 120, prof = () => 1;
    const c = r.atten, cuv = S.sampleKey !== 'empty';
    if (mode === 'benchT') { L = Math.min(320, S.benchDist / Math.max(0.3, Math.cos(S.benchAngle * Math.PI / 180))); }
    else if (mode === 'benchS') { const tf = S.target === 'card' ? 0 : S.target === 'milky' ? 0.55 : S.target === 'clear' ? 0.9 : 1; L = S.target === 'card' ? 17.4 : 140; prof = s => s < 11.4 ? 1 : s < 23.4 ? 1 - (1 - tf) * (s - 11.4) / 12 : tf; }
    else if (mode === 'jig' || mode === 'holder') { L = (mode === 'jig' ? 134.25 : 146.3) - 107.6; prof = s => !cuv ? 1 : s < 12.45 ? 1 : s < 22.35 ? Math.exp(-c * (s - 12.45) / 10) : r.T; }
    const bright = Math.min(1, r.led.I / 0.027) * 0.55;
    const key = [mode, L.toFixed(1), c.toFixed(4), S.target, cuv, bright.toFixed(2)].join('|');
    if (key !== beamKey) { buildBeam(L, prof, bright); beamKey = key; }
    beam.position.copy(tipP).addScaledVector(dir, L / 2);
    beam.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
    beam.visible = true;
    // scatter glow
    const showS = (mode === 'jig' || mode === 'holder') && cuv || (mode === 'benchS' && S.target !== 'none');
    if (showS) {
      const ntu = mode === 'benchS' ? (S.target === 'milky' ? 300 : S.target === 'card' ? 3000 : 1) : r.ntu;
      const k = 1 - Math.exp(-ntu / 120);
      scatterSprite.position.set(125, 15, 0); scatterSprite.scale.setScalar(5 + 9 * k); scatterSprite.material.opacity = Math.min(0.9, 0.05 + 0.75 * k) * bright * 1.6; scatterSprite.visible = true;
      const pd2 = PARTS.PD2; if (pd2.group.visible) { const target = pd2.group.position; const from = V(125, 15, 0); const len = from.distanceTo(target); scatterRay.scale.set(1, len, 1); scatterRay.position.copy(from).lerp(target, 0.5); scatterRay.quaternion.setFromUnitVectors(V(0, 1, 0), target.clone().sub(from).normalize()); scatterRay.material.opacity = 0.05 + 0.4 * k * bright; scatterRay.visible = true; } else scatterRay.visible = false;
    } else { scatterSprite.visible = false; scatterRay.visible = false; }
  } else { beam.visible = false; scatterSprite.visible = false; scatterRay.visible = false; }
  // photodiode glows
  const pdGlow = (rec, ip, ref0) => { if (!rec.group.visible) return; rec.glow.material.opacity = ip > ref0 ? Math.min(0.9, Math.log10(ip / ref0) / 4) : 0; };
  pdGlow(PARTS.PD1, r.ipA, 1e-7); pdGlow(PARTS.PD2, r.ipB, 1e-9);
  // scatter target visuals
  if (PARTS.TARGET.group.visible) { TARGET_VIS.vial.visible = S.target === 'clear' || S.target === 'milky'; TARGET_VIS.card.visible = S.target === 'card'; TARGET_VIS.liq.material.color.set(S.target === 'milky' ? '#f1efe6' : '#d8e9ef'); TARGET_VIS.liq.material.opacity = (S.target === 'milky' ? 0.85 : 0.3) * PARTS.TARGET.opacity; }
  // cuvette water
  if (PARTS.CUV.group.visible) { const k = 1 - Math.exp(-r.ntu / 150); cuvWater.material.color.set(new THREE.Color('#cfe4ec').lerp(new THREE.Color('#f2efe6'), k)); cuvWater.material.userData.base = 0.28 + 0.6 * k; cuvWater.material.opacity = cuvWater.material.userData.base * PARTS.CUV.opacity; cuvWater.material.transparent = true; }
  // labels
  Object.values(PARTS).forEach(rec => { if (!rec.labelObj) return; const own = STEPS[S.step].parts.includes(rec.ref); const sel = S.sel && S.sel.kind === 'part' && S.sel.ref === rec.ref; rec.labelObj.visible = rec.group.visible && rec.opacity > 0.3 && (S.labels || sel || (own && S.step > 1)); rec.labelObj.element.classList.toggle('focus', !!(own || sel)); });
  trayCallouts.forEach(o => { o.visible = TRAY.visible; });
  // hole marker
  if (holeMark.visible) { const t = (now - holeMarkT) / 1000; holeMark.scale.setScalar(1 + 0.35 * Math.sin(t * 8)); if (t > 4) holeMark.visible = false; }
  // current flow
  let n = 0;
  if (S.flow && S.usb) {
    const speedOf = net => {
      switch (net) {
        case '3V3': case 'GND': return 7;
        case 'SDA': case 'SCL': return now - S.lastI2C < 300 ? 65 : 0;
        case 'D6': case 'BASE': case 'LEDA': case 'COLL': return r.led.I > 0 ? 40 : 0;
        case 'VREF': return r.built.opa ? 4 : 0;
        case 'OUTA': case 'INA': return r.built.chA && r.led.I > 0 ? 22 : 0;
        case 'OUTB': case 'INB': return r.built.chB && r.led.I > 0 ? 14 : 0;
        case 'PDG': return r.led.I > 0 ? 12 : 0;
      }
      return 0;
    };
    const addDots = (curve, len, net, op) => {
      const sp = speedOf(net); if (!sp || op < 0.3) return;
      const k = Math.max(2, Math.min(36, Math.round(len / 8)));
      _c.set(NETS[net].color).lerp(new THREE.Color('#ffffff'), 0.55);
      for (let i = 0; i < k && n < MAXDOTS; i++) {
        const u = ((now / 1000) * sp / len + i / k) % 1; const p = curve.getPointAt(u);
        _m.makeTranslation(p.x, p.y, p.z); dots.setMatrixAt(n, _m); dots.setColorAt(n, _c); n++;
      }
    };
    Object.values(WIREREC).forEach(w => { if (w.shown && w.group.visible && !w.anim) addDots(w.curve, w.len, w.net, w.opacity); });
    ['D1', 'PD1', 'PD2'].forEach(k => { const rec = PARTS[k]; if (rec.shown && rec.ports && !rec.anim) rec.ports.forEach(pt => { if (pt._curve) { if (!pt._len || pt._lc !== pt._curve) { pt._len = pt._curve.getLength(); pt._lc = pt._curve; } addDots(pt._curve, pt._len, pt._net, rec.opacity); } }); });
  }
  n = stage2Dots(now, n);
  dots.count = n; dots.instanceMatrix.needsUpdate = true; if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
}

/* ---------------- main loop ---------------- */
let lastT = performance.now(), meterT = 0, plotT = 0;
function loop(now) {
  const dt = Math.min(250, now - lastT); lastT = now;
  if (S.usb && runner && runner.gen) runner.advance(dt * S.speed);
  if (!S.usb && S.program !== 'none' && !S2.cycle) S.ledOn = false;
  if (!S.usb || !runner || !runner.gen) S.ledHeat = (S.ledHeat || 0) * Math.exp(-dt / 6000);
  tickAnims(now); tickSolder(now); tickPrint(now); tickStage2(now);
  if (camTween) {
    const t = Math.min(1, (now - camTween.s) / camTween.d); const e = easeIO(t);
    camera.position.lerpVectors(camTween.p0, camTween.p1, e); controls.target.lerpVectors(camTween.t0c, camTween.t1, e);
    if (t >= 1) camTween = null;
  }
  tickVisuals(now);
  if (now - meterT > 250) { meterT = now; updateMeter(); }
  if (now - plotT > 300) { plotT = now; drawPlot(); }
  updateLive(false);
  controls.update();
  renderer.render(scene, camera); labelRenderer.render(scene, camera);
  requestAnimationFrame(loop);
}

/* ---------------- boot ---------------- */
renderLegend();
$('loading').remove();
goStep(0);
camera.position.set(260, 230, 420);
requestAnimationFrame(loop);
