/* =====================================================================
   RESULTS: filter decay dashboard + experiment plan
   ===================================================================== */
const MODS = [
  ['part', 'Particles', 'Stage 1 IR scatter', 'var(--c-part)', 0.5],
  ['cl', 'Chlorine', 'DPD total chlorine', 'var(--c-cl)', 0.5],
  ['mp', 'Microplastics', 'Nile Red count ≥100 µm', 'var(--c-mp)', 0]
];
const CARTS = {
  carbon: { name: 'Carbon + ion exchange', eg: 'e.g. Brita Standard', rated: 151,
    part: { R0: 0.72, L50: 230, w: 40 }, cl: { R0: 0.96, L50: 178, w: 16 }, mp: { R0: 0.6, zero: 113 } },
  membrane: { name: 'Membrane + carbon', eg: 'e.g. LifeStraw Home', rated: 151,
    part: { R0: 0.98, L50: 420, w: 60 }, cl: { R0: 0.95, L50: 170, w: 15 }, mp: { R0: 0.96, L50: 430, w: 60 } }
};
const DASH = { cart: 'carbon', L: 82, data: null, file: '' };
function modelR(cart, k, L) { const m = CARTS[cart][k]; return m.zero ? Math.max(-0.4, m.R0 * (1 - L / m.zero)) : m.R0 / (1 + Math.exp((L - m.L50) / m.w)); }
function healthOf(k, R, R0) { const thr = MODS.find(m => m[0] === k)[4]; return Math.max(0, Math.min(1, (R - thr) / (R0 - thr))); }
function failL(cart) { const out = {}; MODS.forEach(([k, , , , thr]) => { out[k] = null; for (let L = 0; L <= 400; L += 0.5) if (modelR(cart, k, L) < thr) { out[k] = L; break; } }); return out; }
function noise(i, k) { const x = Math.sin(i * 12.9898 + k.length * 78.233) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }
function simPoints(cart, Lmax) { const pts = []; for (let L = 0; L <= Lmax + 0.01; L += 10) { const p = { L }; MODS.forEach(([k]) => { const sd = k === 'mp' ? 0.07 : k === 'cl' ? 0.02 : 0.03; p[k] = modelR(cart, k, L) + noise(L / 10 + 1, k) * sd; }); pts.push(p); } return pts; }
function dashNow() {
  const c = DASH.cart, L = DASH.L, r = {}; MODS.forEach(([k]) => { r[k] = modelR(c, k, L); });
  const health = Math.min(...MODS.map(([k]) => healthOf(k, r[k], CARTS[c][k].R0))) * 100;
  return { L, part: r.part, cl: r.cl, mp: r.mp, health, clB: 1.8, clA: Math.max(0.02, 1.8 * (1 - r.cl)) };
}
function fitCross(pts, k, thr) {
  const p = pts.filter(x => x[k] !== null && x[k] !== undefined && isFinite(x[k])).slice(-4); if (p.length < 2) return null;
  const n = p.length, mx = p.reduce((a, b) => a + b.L, 0) / n, my = p.reduce((a, b) => a + b[k], 0) / n;
  const sxx = p.reduce((a, b) => a + (b.L - mx) ** 2, 0), sxy = p.reduce((a, b) => a + (b.L - mx) * (b[k] - my), 0);
  if (!sxx) return null; const slope = sxy / sxx; if (slope >= 0) return null;
  return mx + (thr - my) / slope;
}
function dashState() {
  const c = DASH.cart, cart = CARTS[c];
  if (DASH.data) {
    const pts = DASH.data, last = pts[pts.length - 1], first = pts[0];
    const mods = MODS.map(([k, name, , col, thr]) => {
      const vals = pts.filter(p => p[k] !== null); if (!vals.length) return { k, name, col, thr, R: null, h: null, fail: null, cross: null };
      const R = vals[vals.length - 1][k], R0 = Math.max(...vals.slice(0, 3).map(p => p[k]));
      const failed = vals.find(p => p[k] < thr);
      return { k, name, col, thr, R, h: healthOf(k, R, Math.max(R0, thr + 0.01)), fail: failed ? failed.L : null, cross: failed ? failed.L : fitCross(vals, k, thr) };
    });
    return { L: last.L, pts, mods, xmax: Math.max(cart.rated * 1.25, last.L * 1.1), model: false, Lstart: first.L };
  }
  const F = failL(c);
  const mods = MODS.map(([k, name, , col, thr]) => { const R = modelR(c, k, DASH.L); return { k, name, col, thr, R, h: healthOf(k, R, cart[k].R0), fail: F[k] !== null && F[k] <= DASH.L ? F[k] : null, cross: F[k] }; });
  return { L: DASH.L, pts: simPoints(c, DASH.L), mods, xmax: cart.rated * 1.25, model: true };
}
function dashChart(st) {
  const W = 440, Hh = 260, l = 38, r = 118, t = 14, b = 34, pw = W - l - r, ph = Hh - t - b;
  const ymin = -0.4, ymax = 1.0, X = L => l + (L / st.xmax) * pw, Y = v => t + (1 - (Math.max(ymin, Math.min(ymax, v)) - ymin) / (ymax - ymin)) * ph;
  const o = [];
  [1, 0.75, 0.5, 0.25, 0, -0.25].forEach(v => { o.push(`<line class="gl" x1="${l}" x2="${l + pw}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v * 100)}%</text>`); });
  const step = st.xmax > 300 ? 100 : 50; for (let L = 0; L <= st.xmax; L += step) o.push(`<text x="${X(L)}" y="${t + ph + 16}" text-anchor="middle">${L}</text>`);
  o.push(`<text x="${l + pw / 2}" y="${Hh - 4}" text-anchor="middle">liters filtered</text>`);
  const rated = CARTS[DASH.cart].rated;
  if (rated <= st.xmax) o.push(`<line class="cur" x1="${X(rated)}" x2="${X(rated)}" y1="${t}" y2="${t + ph}" style="stroke:var(--muted)"/><text x="${X(rated) + 4}" y="${t + 10}">rated ${rated} L</text>`);
  o.push(`<line class="th" x1="${l}" x2="${l + pw}" y1="${Y(0.5)}" y2="${Y(0.5)}" style="stroke:var(--muted)"/><text x="${l + pw - 4}" y="${Y(0.5) + 13}" text-anchor="end" style="font-size:10px">50% line: particles, chlorine</text>`);
  o.push(`<line class="th" x1="${l}" x2="${l + pw}" y1="${Y(0)}" y2="${Y(0)}" style="stroke:var(--c-mp)"/><text x="${l + pw - 4}" y="${Y(0) + 13}" text-anchor="end" style="font-size:10px;fill:var(--c-mp)">below 0%: filter adds plastic</text>`);
  if (st.model) MODS.forEach(([k, , , col]) => { const d = []; for (let L = 0; L <= st.xmax; L += 2) d.push(`${X(L).toFixed(1)},${Y(modelR(DASH.cart, k, L)).toFixed(1)}`); o.push(`<polyline points="${d.join(' ')}" fill="none" stroke="${col}" stroke-width="1.5" stroke-opacity="0.28"/>`); });
  const labels = [];
  st.mods.forEach(m => {
    const p = st.pts.filter(x => x[m.k] !== null && x[m.k] !== undefined);
    if (!p.length) return;
    o.push(`<polyline points="${p.map(x => `${X(x.L).toFixed(1)},${Y(x[m.k]).toFixed(1)}`).join(' ')}" fill="none" stroke="${m.col}" stroke-width="2.2" stroke-linejoin="round"/>`);
    p.forEach(x => o.push(`<circle cx="${X(x.L).toFixed(1)}" cy="${Y(x[m.k]).toFixed(1)}" r="2.6" fill="${m.col}"><title>${m.name}: ${Math.round(x[m.k] * 100)}% at ${x.L} L</title></circle>`));
    const lp = p[p.length - 1]; labels.push({ y: Y(lp[m.k]), x: X(lp.L), text: `${m.name} ${Math.round((st.model ? m.R : lp[m.k]) * 100)}%`, col: m.col });
    if (m.fail !== null) { const fy = Y(m.thr); o.push(`<circle cx="${X(m.fail)}" cy="${fy}" r="6" fill="none" stroke="var(--bad)" stroke-width="2"/>`); }
  });
  labels.sort((a, c) => a.y - c.y); for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
  labels.forEach(lb => o.push(`<text x="${l + pw + 6}" y="${lb.y + 4}" style="fill:${lb.col};font-weight:700;font-size:11px">${lb.text}</text>`));
  o.push(`<line class="cur" x1="${X(st.L)}" x2="${X(st.L)}" y1="${t}" y2="${t + ph}"/>`);
  return `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Removal percent of each module against liters filtered">${o.join('')}</svg>`;
}
function dashView() {
  const st = dashState(); const cart = CARTS[DASH.cart];
  const scored = st.mods.filter(m => m.h !== null); const weakest = scored.reduce((a, b) => (b.h < a.h ? b : a), scored[0]);
  const health = weakest ? Math.round(weakest.h * 100) : 0;
  const failed = st.mods.filter(m => m.fail !== null).sort((a, b) => a.fail - b.fail)[0];
  const next = st.mods.filter(m => m.cross !== null && m.fail === null).sort((a, b) => a.cross - b.cross)[0];
  const left = next ? Math.max(0, Math.round(next.cross - st.L)) : null;
  const call = failed ? `<b>Filter failed at ${Math.round(failed.fail)} L</b><span>${failed.name} fell below ${Math.round(failed.thr * 100)}% removal${failed.k === 'mp' ? ', so the filter now adds microplastics to the water' : ''}.</span>`
    : `<b>Filter OK</b><span>Weakest: ${weakest.name.toLowerCase()} at ${Math.round(weakest.R * 100)}% removal.${left !== null ? ` About ${left} L left before ${next.name.toLowerCase()} crosses its line.` : ''}</span>`;
  return `<div class="health ${failed ? 'bad' : ''}"><div class="score">${health}</div><div>${call}</div></div>
    <div class="dashchart">${dashChart(st)}<div class="dashlegend">${MODS.map(([k, n, , col]) => `<span><i style="background:${col}"></i>${n}</span>`).join('')}<span class="muted" style="font-weight:500">${st.model ? 'faint line = model, dots = simulated runs' : 'your data'}</span></div></div>
    <div class="tblwrap"><table><thead><tr><th>Module</th><th>Measures</th><th>Removal now</th><th>Fails below</th><th>Health</th></tr></thead><tbody>
    ${st.mods.map(m => `<tr><td><span class="swatch" style="background:${m.col}"></span><b>${m.name}</b></td><td class="muted">${MODS.find(x => x[0] === m.k)[2]}</td><td class="num">${m.R === null ? '–' : Math.round(m.R * 100) + '%'}</td><td class="num">${Math.round(m.thr * 100)}%</td><td class="num">${m.h === null ? '–' : Math.round(m.h * 100)}</td></tr>`).join('')}</tbody></table></div>`;
}
function parseCSV(txt) {
  const rows = txt.trim().split(/\r?\n/).map(r => r.split(',').map(x => x.trim()));
  const h = rows.shift().map(x => x.toLowerCase()); const ix = n => h.indexOf(n);
  const need = ['liters']; if (need.some(n => ix(n) < 0)) throw new Error('Missing a "liters" column.');
  const rem = (r, a, b) => { const i = ix(a), j = ix(b); if (i < 0 || j < 0 || r[i] === '' || r[j] === '') return null; const B = +r[i], A = +r[j]; return B > 0 && isFinite(A) ? 1 - A / B : null; };
  const pts = rows.filter(r => r.length > 1).map(r => ({ L: +r[ix('liters')], part: rem(r, 'scatter_before', 'scatter_after'), cl: rem(r, 'cl_before', 'cl_after'), mp: rem(r, 'mp_before', 'mp_after') })).filter(p => isFinite(p.L)).sort((a, b) => a.L - b.L);
  if (!pts.length) throw new Error('No rows with numbers.');
  return pts;
}
function dashWire() {
  body.querySelectorAll('[data-cart]').forEach(el => el.addEventListener('click', () => { DASH.cart = el.dataset.cart; rerender(); }));
  const sl = $('dashL'); if (sl) sl.addEventListener('input', e => { DASH.L = +e.target.value; $('dashLv').textContent = DASH.L + ' L'; $('dashview').innerHTML = dashView(); });
  const fi = $('dashFile'); if (fi) fi.addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return; const rd = new FileReader();
    rd.onload = () => { try { DASH.data = parseCSV(String(rd.result)); DASH.file = f.name; rerender(); toast(`Loaded ${DASH.data.length} rows from ${f.name}`); } catch (err) { toast(err.message); } };
    rd.readAsText(f);
  });
  const rs = body.querySelector('[data-act="dashreset"]'); if (rs) rs.addEventListener('click', () => { DASH.data = null; DASH.file = ''; rerender(); });
}
const DASHSTEPS = [
  { n: 'R', label: 'Results', pdf: 'Results', title: 'Filter decay over time', sub: 'Removal % of each module vs liters',
    cam: { refs: ['SHELL', 'FILT', 'JUG'], dir: [0.6, 0.55, 1] }, prog: 'none', parts: [],
    goal: 'Each module turns before and after readings into a removal %. The filter’s health is its weakest module, and it fails when any module drops below its line.',
    custom: () => `<div class="ctl"><label>Cartridge</label><div class="seg">${Object.entries(CARTS).map(([k, c]) => `<button type="button" data-cart="${k}" aria-pressed="${DASH.cart === k}">${c.name}</button>`).join('')}</div><span class="muted" style="font-size:12.5px">${CARTS[DASH.cart].eg}</span></div>
      ${DASH.data ? `<p class="muted">Showing <b>${esc(DASH.file)}</b>, ${DASH.data.length} runs. <button type="button" class="show" data-act="dashreset">Back to the model</button></p>` : `<div class="ctl"><label for="dashL">Liters filtered so far <span id="dashLv">${DASH.L} L</span></label><input type="range" id="dashL" min="0" max="${Math.round(CARTS[DASH.cart].rated * 1.25)}" step="1" value="${DASH.L}"></div>`}
      <div class="dash" id="dashview">${dashView()}</div>
      <div class="tipbox"><b>${DASH.data ? 'Your data' : 'Illustrative model, not data'}</b>${DASH.data ? 'Health uses the first three runs as each module’s starting removal. Liters left come from a straight-line fit through the last four runs.' : 'The shapes follow published trends: carbon chlorine removal drops near rated life, and a 2023 <i>Polymers</i> study saw a carbon + ion-exchange pitcher release PET at about 75% of its capacity. Your runs replace this.'}</div>`,
    more: [['How the numbers work', () => `${pre(`removal  = 1 − after ÷ before          (per module, per run)
health_k = (removal − line) ÷ (start − line), 0 to 1
health   = lowest health_k × 100
fails    = first run where any removal < its line`)}${ul(['<b>Particles:</b> scatter_delta from Stage 1. 50% line.', '<b>Chlorine:</b> total chlorine from DPD. 50% line, the reduction NSF/ANSI 42 uses for chlorine claims.', '<b>Microplastics:</b> plastic particles per liter ≥100 µm. 0% line: below it the filter releases more plastic than it catches.'])}`],
      ['Load your own runs (CSV)', () => `<p>One row per run. Columns: ${pre('liters,scatter_before,scatter_after,cl_before,cl_after,mp_before,mp_after')}Leave a cell empty when that test did not run.</p><p class="upload"><input type="file" id="dashFile" accept=".csv,text/csv"></p>`]] },
  { n: 'Plan', label: 'Plan', pdf: 'Plan', title: 'Experiment plan and key dates', sub: 'SEFH 2027, then ISEF',
    cam: { refs: ['SHELL', 'FILT', 'JUG'], dir: [0.6, 0.55, 1] }, prog: 'none', parts: [],
    goal: 'A low-cost device that measures how a home water filter decays with use, module by module, and calls the point where it fails.',
    custom: () => `<h3>Research question</h3><p>Can one low-cost, automated before/after monitor track how a point-of-use filter’s removal of particles, chlorine and microplastics changes with liters filtered, and detect when it fails?</p>
      <h3>Engineering goals</h3>${nums(['<b>Particles:</b> reinsertion repeat within 3%; readings track a turbidity reference.', '<b>Chlorine:</b> within ±0.1 mg/L of a reference test from 0 to 4 mg/L.', '<b>Microplastics:</b> recovery ≥ 85%, plastic vs natural ≥ 90%, blanks ≤ 2 particles.', '<b>System:</b> full before/after cycle with no hands; its failure call matches reference tests.'])}
      <h3>Experiments</h3>${tbl([['Validate each module', 'Standards, spikes, blanks, FTIR subset'], ['Age the filters', '3 carbon + ion exchange, 3 membrane cartridges to 125% of rated life'], ['Variables', 'Change: liters, cartridge type. Measure: removal % per module. Keep fixed: batch recipe, kaolin dose, spike level, temperature, flow']])}
      <h3>Key dates</h3>${tbl([['Nov 2026', 'Finish the base unit and pass the final check. Order device parts. Bench-test dye staining and DPD reagent life.'], ['Dec 2026', 'Build the device (D1 to D5). Calibrate chlorine. Train the classifier.'], ['Early Jan 2027', 'Validation runs, then start aging runs.'], ['Jan 20, 5 PM', 'SEFH project finalization and SRC submission'], ['Feb 2', 'SRC clearance'], ['Feb 12', 'Check-in'], ['Feb 13', 'Judging']], ['When', 'What'])}
      <div class="tipbox"><b>Paperwork</b>Nile Red, DMSO and DPD count as hazardous chemicals under ISEF rules. Fill out the Risk Assessment form (Form 3) with your designated supervisor before you first use them.</div>
      <h3>How it is judged (engineering)</h3>${tbl([['Research problem', '10'], ['Design and method', '15'], ['Execution: build, test, redesign', '20'], ['Creativity', '20'], ['Poster', '10'], ['Interview', '25']], ['Part', 'Points'])}`,
    more: [['What makes it new', () => ul(['Before and after on the same water, drawn automatically, so removal % comes straight from the device.', 'Three different measures of filter health on one small box: particles, chlorine, microplastics.', 'A failure call from the weakest module, which can catch a filter that still removes chlorine but has started releasing plastic.', 'About $325 in parts per home unit with the low-cost list.'])],
      ['Risks and backups', () => tbl([['Dye stains weakly on the membrane', 'Stain in the cell before filtering, or use the acetone comparison to set the dose'], ['DPD reagent goes bad fast', 'Make it every 2 to 3 days, or switch to two-bottle liquid reagents'], ['Pinch valves too expensive', 'Budget 2-way pairs'], ['Camera focus at 1 cm', 'Test the M12 lens before printing the tower'], ['Membrane background builds up', 'Swap membranes weekly; blank-subtract every run']], ['Risk', 'Backup'])]] }
];
STEPS.splice(STEPS.length - 1, 0, ...DASHSTEPS);
DEV.forEach(k => makeLabel(PARTS[k]));
