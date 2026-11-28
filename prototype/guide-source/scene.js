/* =====================================================================
   3D SCENE  (three.js r160, millimetre units, y up, bench top at y = 0)
   ===================================================================== */
const vp = document.getElementById('vp');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.localClippingEnabled = true;
vp.prepend(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.className = 'labels-layer';
vp.insertBefore(labelRenderer.domElement, renderer.domElement.nextSibling);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const camera = new THREE.PerspectiveCamera(34, 1, 1, 20000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.09;
controls.minDistance = 10; controls.maxDistance = 1100;
controls.zoomToCursor = true; controls.autoRotateSpeed = 0.55;
controls.maxPolarAngle = Math.PI * 0.495;
const keyLight = new THREE.DirectionalLight(0xffffff, 1.25); keyLight.position.set(120, 380, 260); scene.add(keyLight);
const hemi = new THREE.HemisphereLight(0xffffff, 0x7d8a96, 0.55); scene.add(hemi);

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const isDark = () => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toLowerCase() === '#0d1115';
let benchMesh = null, benchGrid = null;
function applyTheme() {
  const css = getComputedStyle(document.documentElement);
  scene.background = new THREE.Color(css.getPropertyValue('--vp').trim() || '#dfe4e8');
  scene.fog = new THREE.Fog(scene.background, 1100, 3200);
  const dark = isDark();
  if (benchMesh) benchMesh.material.color.set(dark ? '#1f2a32' : '#93a8b3');
  if (benchGrid) { scene.remove(benchGrid); }
  benchGrid = new THREE.GridHelper(700, 70, dark ? '#33424d' : '#8fa5b0', dark ? '#33424d' : '#8fa5b0');
  benchGrid.position.y = 0.04; benchGrid.material.toneMapped = false; benchGrid.material.transparent = true; benchGrid.material.opacity = 0.35; scene.add(benchGrid);
}
benchMesh = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: '#7b929e', roughness: 0.95 }));
benchMesh.material.toneMapped = false; benchMesh.rotation.x = -Math.PI / 2; scene.add(benchMesh);
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

/* ---------- material + geometry helpers */
function M(color, o = {}) {
  const op = o.op ?? 1;
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.6, metalness: o.m ?? 0, side: o.side ?? THREE.FrontSide, transparent: op < 1, opacity: op, depthWrite: op >= 1 });
  if (o.map) m.map = o.map;
  if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
  m.userData.base = op;
  return m;
}
const GOLD = () => M('#c9a64b', { r: 0.3, m: 0.9 });
const SILVER = () => M('#c3c8cc', { r: 0.3, m: 0.9 });
const SOLDER = () => M('#d9dde0', { r: 0.18, m: 1 });
function add(parent, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r1, r2, h, s = 20) => new THREE.CylinderGeometry(r1, r2, h, s);
function tex(wpx, hpx, draw) {
  const c = document.createElement('canvas'); c.width = wpx; c.height = hpx;
  const g = c.getContext('2d'); draw(g, wpx, hpx);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function topPlane(parent, w, d, map, y, x = 0, z = 0) {
  const m = add(parent, new THREE.PlaneGeometry(w, d), M('#ffffff', { map, r: 0.7 }), x, y, z);
  m.rotation.x = -Math.PI / 2; return m;
}
function polyTube(points, r, mat, seg = 6) {
  const path = new THREE.CurvePath();
  for (let i = 0; i < points.length - 1; i++) path.add(new THREE.LineCurve3(points[i], points[i + 1]));
  return new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(8, points.length * 6), r, seg, false), mat);
}
function smoothTube(points, r, mat, seg = 8) {
  const cv = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const m = new THREE.Mesh(new THREE.TubeGeometry(cv, Math.max(30, points.length * 18), r, seg, false), mat);
  m.userData.curve = cv; return m;
}
const FONT = '"IBM Plex Sans", "Helvetica Neue", Arial, sans-serif';
const MONO = '"JetBrains Mono", Menlo, Consolas, monospace';

/* ---------- registry */
const PARTS = {};      // ref → record
const PICK = [];       // pickable meshes
function addPart(ref, group, o = {}) {
  group.userData.ref = ref;
  scene.add(group);
  const rec = { ref, group, step: o.step ?? (INFO[ref] ? INFO[ref].step : 99), until: o.until ?? 99, pose: o.pose || null,
    cond: o.cond || null, label: o.label !== false, ports: o.ports || null, leads: null, opacity: 1, anim: null, shown: false };
  const sp = group.position.clone(), sq = group.quaternion.clone();
  group.position.set(0, 0, 0); group.quaternion.identity(); group.updateMatrixWorld(true);
  rec.localBox = rec.pose ? new THREE.Box3().setFromObject(group) : new THREE.Box3().setFromObject(group);
  group.position.copy(sp); group.quaternion.copy(sq); group.updateMatrixWorld(true);
  group.traverse(m => { if (m.isMesh) { m.userData.ref = ref; if (!m.userData.noPick) PICK.push(m); if (m.material && m.material.userData.base === undefined) m.material.userData.base = m.material.opacity ?? 1; } });
  group.visible = false;
  PARTS[ref] = rec;
  return rec;
}
function poseOf(rec, s) {
  if (!rec.pose) return { p: V(), q: new THREE.Quaternion() };
  const o = rec.pose(s);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.r ? o.r[0] : 0, o.r ? o.r[1] : 0, o.r ? o.r[2] : 0));
  return { p: V(...o.p), q };
}

/* =========================== BREADBOARD =========================== */
const BBW = 165.1, BBD = 54.6;
{
  const g = new THREE.Group();
  add(g, box(BBW, BB_TOP, BBD), M('#e7e4dc', { r: 0.75 }), 0, BB_TOP / 2, 0);
  const s = 4096 / BBW, H = Math.round(BBD * s);
  const map = tex(4096, H, (c, W) => {
    const px = x => (x + BBW / 2) * s, py = z => (z + BBD / 2) * s;
    c.fillStyle = '#f3f1ea'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#dcd8cd'; c.fillRect(0, py(-1.7), W, 3.4 * s);
    c.fillStyle = '#c9c4b8'; c.fillRect(0, py(-0.4), W, 0.8 * s);
    c.strokeStyle = '#e1ddd2'; c.lineWidth = 6;
    [-17.2, 17.2].forEach(z => { c.beginPath(); c.moveTo(0, py(z)); c.lineTo(W, py(z)); c.stroke(); });
    const stripe = (z, col) => { c.fillStyle = col; c.fillRect(px(colX(1) - 2), py(z) - 0.22 * s, px(colX(63) + 2) - px(colX(1) - 2), 0.44 * s); };
    stripe(18.6, '#d23b2f'); stripe(24.75, '#2c5fc4'); stripe(-18.6, '#2c5fc4'); stripe(-24.75, '#d23b2f');
    const hole = (x, z) => { const hs = 1.05 * s; c.fillStyle = '#c8c3b6'; c.fillRect(px(x) - hs / 2 - 2, py(z) - hs / 2 - 2, hs + 4, hs + 4); c.fillStyle = '#2d2b27'; c.fillRect(px(x) - hs / 2, py(z) - hs / 2, hs, hs); };
    for (let col = 1; col <= 63; col++) for (const r of 'abcdefghij') hole(colX(col), ROWZ[r]);
    for (const k of Object.keys(RAILZ)) for (let col = 1; col <= 63; col++) if (col % 6 !== 0) hole(colX(col), RAILZ[k]);
    c.fillStyle = '#6b665c'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `600 ${1.7 * s}px ${MONO}`;
    for (const r of 'abcdefghij') { c.fillText(r, px(colX(0) + 0.3), py(ROWZ[r])); c.fillText(r, px(colX(64) - 0.3), py(ROWZ[r])); }
    c.font = `500 ${1.45 * s}px ${MONO}`;
    for (let col = 1; col <= 63; col++) if (col === 1 || col % 5 === 0) { c.fillText(String(col), px(colX(col)), py(16.05)); c.fillText(String(col), px(colX(col)), py(-16.05)); }
    c.font = `700 ${2.2 * s}px ${MONO}`;
    c.fillStyle = '#d23b2f'; c.fillText('+', px(-81), py(20.32)); c.fillText('+', px(81), py(20.32)); c.fillText('+', px(-81), py(-22.86)); c.fillText('+', px(81), py(-22.86));
    c.fillStyle = '#2c5fc4'; c.fillText('−', px(-81), py(22.86)); c.fillText('−', px(81), py(22.86)); c.fillText('−', px(-81), py(-20.32)); c.fillText('−', px(81), py(-20.32));
  });
  topPlane(g, BBW, BBD, map, BB_TOP + 0.01);
  const rec = addPart('BB', g, { step: 1, label: false });
  rec.alwaysFull = true;
}

/* =========================== NANO ESP32 =========================== */
{
  const g = new THREE.Group();
  const ax = colX(10), az = -1.27, pcbY = BB_TOP + 2.5;
  [7.62, -7.62].forEach(z => add(g, box(38.1, 2.5, 2.5), M('#1b1b1d', { r: 0.8 }), 0, BB_TOP + 1.25, z));
  add(g, box(45, 1.6, 18), M('#0e6c72', { r: 0.55 }), 0, pcbY + 0.8, 0);
  const s = 40;
  const map = tex(45 * s, 18 * s, (c, W, H) => {
    const px = x => (x + 22.5) * s, py = z => (z + 9) * s;
    c.fillStyle = '#0e6c72'; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#11868d'; c.lineWidth = 6;
    for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(px(-15 + i * 3), py(-5)); c.lineTo(px(-12 + i * 3), py(3)); c.stroke(); }
    for (let i = 0; i < 15; i++) {
      const x = (i - 7) * 2.54;
      [7.62, -7.62].forEach(z => { c.fillStyle = '#d6b45a'; c.beginPath(); c.arc(px(x), py(z), 0.85 * s, 0, 7); c.fill(); c.fillStyle = '#20262a'; c.beginPath(); c.arc(px(x), py(z), 0.42 * s, 0, 7); c.fill(); });
      c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${0.95 * s}px ${MONO}`;
      c.fillText(NANO_FRONT[i], px(x), py(5.6)); c.fillText(NANO_BACK[i], px(x), py(-5.6));
    }
    c.font = `700 ${1.5 * s}px ${FONT}`; c.textAlign = 'left'; c.fillStyle = '#ffffff';
    c.fillText('NANO ESP32', px(-16), py(-0.6));
    c.font = `500 ${0.9 * s}px ${FONT}`; c.fillText('3.3 V logic', px(-16), py(1.6));
  });
  topPlane(g, 45, 18, map, pcbY + 1.61);
  const top = pcbY + 1.6;
  for (let i = 0; i < 15; i++) {
    const x = (i - 7) * 2.54;
    [7.62, -7.62].forEach(z => { add(g, box(0.64, 1.6, 0.64), GOLD(), x, top + 0.8, z); add(g, cyl(0.25, 0.9, 0.6, 12), SOLDER(), x, top + 0.3, z); });
  }
  const nora = add(g, box(14.3, 1.9, 10.4), M('#c4c9cd', { r: 0.35, m: 0.85 }), 10.2, top + 0.95, -0.4);
  const ntex = tex(512, 372, (c, W, H) => { c.fillStyle = '#c4c9cd'; c.fillRect(0, 0, W, H); c.fillStyle = '#4b5258'; c.font = `600 54px ${MONO}`; c.fillText('NORA-W106', 40, 150); c.font = `500 34px ${MONO}`; c.fillText('ESP32-S3', 40, 210); c.strokeStyle = '#9aa1a7'; c.lineWidth = 6; c.strokeRect(10, 10, W - 20, H - 20); });
  topPlane(g, 14.3, 10.4, ntex, top + 1.91, 10.2, -0.4);
  add(g, box(7.4, 3.2, 8.9), M('#b6bcc2', { r: 0.25, m: 0.9 }), -19.6, top + 1.6, 0);
  add(g, box(1.2, 2.4, 7.2), M('#1a1a1a'), -23.3, top + 1.6, 0);
  add(g, box(3, 1.0, 3), M('#e8e8e2'), -9, top + 0.5, -4.3); add(g, cyl(0.9, 0.9, 0.6, 16), M('#222'), -9, top + 1.2, -4.3);
  add(g, box(1.6, 0.6, 1.6), M('#f4f4f4', { op: 0.9 }), -13, top + 0.3, 4.2);
  const pwr = add(g, box(1.2, 0.5, 0.7), M('#2f8f4e', { emissive: '#000000' }), -5.5, top + 0.25, -6.0);
  pwr.userData.powerLed = true;
  for (let i = 0; i < 10; i++) add(g, box(1.0, 0.5, 0.5), M(i % 3 ? '#8c7a5b' : '#222'), -3 + (i % 5) * 1.6, top + 0.25, 3 + Math.floor(i / 5) * 1.4);
  g.position.set(ax, 0, az);
  const rec = addPart('U1', g, { pose: () => ({ p: [ax, 0, az] }) });
  rec.powerLed = pwr;
}

/* =========================== ADS1115 =========================== */
{
  const g = new THREE.Group(); const ax = colX(26.5), az = 1.29, pcbY = BB_TOP + 2.5, top = pcbY + 1.6;
  add(g, box(25.4, 2.5, 2.5), M('#1b1b1d', { r: 0.8 }), 0, BB_TOP + 1.25, 7.6);
  add(g, box(28, 1.6, 17.8), M('#1c3e8a', { r: 0.55 }), 0, pcbY + 0.8, 0);
  const s = 40;
  const map = tex(28 * s, Math.round(17.8 * s), (c, W, H) => {
    const px = x => (x + 14) * s, py = z => (z + 8.9) * s;
    c.fillStyle = '#1c3e8a'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#c9a64b'; [[-11.4, -6.4], [11.4, -6.4]].forEach(([x, z]) => { c.beginPath(); c.arc(px(x), py(z), 1.6 * s, 0, 7); c.fill(); c.fillStyle = '#0a0a0a'; c.beginPath(); c.arc(px(x), py(z), 1.25 * s, 0, 7); c.fill(); c.fillStyle = '#c9a64b'; });
    for (let i = 0; i < 10; i++) {
      const x = (i - 4.5) * 2.54;
      c.fillStyle = '#d6b45a'; c.beginPath(); c.arc(px(x), py(7.6), 0.85 * s, 0, 7); c.fill();
      c.fillStyle = '#ffffff'; c.font = `600 ${0.78 * s}px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.save(); c.translate(px(x), py(5.0)); c.fillText(ADS_PINS[i], 0, 0); c.restore();
    }
    c.font = `700 ${1.3 * s}px ${FONT}`; c.fillStyle = '#fff'; c.textAlign = 'center';
    c.fillText('ADS1115 16-BIT ADC', px(0), py(-6.2)); c.font = `500 ${0.85 * s}px ${FONT}`; c.fillText('4 channel · I²C 0x48', px(0), py(-4.4));
  });
  topPlane(g, 28, 17.8, map, top + 0.01);
  for (let i = 0; i < 10; i++) { const x = (i - 4.5) * 2.54; add(g, box(0.64, 1.6, 0.64), GOLD(), x, top + 0.8, 7.6); add(g, cyl(0.25, 0.9, 0.6, 12), SOLDER(), x, top + 0.3, 7.6); }
  add(g, box(3, 1.1, 3), M('#141414', { r: 0.4 }), 0, top + 0.55, 0.4);
  [[-3, 2], [3, 2], [-3, -1.5], [3.5, -1.5]].forEach(([x, z]) => add(g, box(1.0, 0.5, 0.5), M('#8c7a5b'), x, top + 0.25, z));
  g.position.set(ax, 0, az);
  addPart('U2', g, { pose: () => ({ p: [ax, 0, az] }) });
}

/* =========================== MCP6072 ON ADAPTER =========================== */
const U3_INSTALLED = [colX(41.5), 0, 0];
const U3_STAGE = [24, -2.0, -66];
let U3chip = null, U3joints = [];
{
  const g = new THREE.Group(); const pcbY = BB_TOP + 2.5, top = pcbY + 1.6;
  [3.81, -3.81].forEach(z => add(g, box(10.16, 2.5, 2.5), M('#1b1b1d', { r: 0.8 }), 0, BB_TOP + 1.25, z));
  add(g, box(10.8, 1.6, 12.2), M('#1c4f35', { r: 0.55 }), 0, pcbY + 0.8, 0);
  const s = 60;
  const map = tex(Math.round(10.8 * s), Math.round(12.2 * s), (c, W, H) => {
    const px = x => (x + 5.4) * s, py = z => (z + 6.1) * s;
    c.fillStyle = '#1c4f35'; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#c9a64b'; c.lineWidth = 0.35 * s;
    for (let k = 0; k < 4; k++) {
      const xd = (k - 1.5) * 2.54, xs = -1.905 + k * 1.27;
      c.beginPath(); c.moveTo(px(xs), py(2.6)); c.lineTo(px(xd), py(3.81)); c.stroke();
      c.beginPath(); c.moveTo(px(-xs), py(-2.6)); c.lineTo(px(-xd), py(-3.81)); c.stroke();
      c.fillStyle = '#d6b45a'; c.fillRect(px(xs) - 0.3 * s, py(2.2), 0.6 * s, 1.4 * s); c.fillRect(px(-xs) - 0.3 * s, py(-3.6), 0.6 * s, 1.4 * s);
      [3.81, -3.81].forEach(z => { c.beginPath(); c.arc(px(xd), py(z), 0.8 * s, 0, 7); c.fill(); });
    }
    c.fillStyle = '#ffffff'; c.font = `700 ${1.2 * s}px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('1', px(-4.5), py(5.2)); c.fillText('8', px(-4.5), py(-5.2)); c.fillText('4', px(4.5), py(5.2)); c.fillText('5', px(4.5), py(-5.2));
  });
  topPlane(g, 10.8, 12.2, map, top + 0.01);
  for (let k = 0; k < 4; k++) [3.81, -3.81].forEach(z => add(g, box(0.64, 1.4, 0.64), GOLD(), (k - 1.5) * 2.54, top + 0.7, z));
  const chip = new THREE.Group(); g.add(chip); U3chip = chip;
  add(chip, box(4.9, 1.45, 3.9), M('#161616', { r: 0.45 }), 0, top + 0.72 + 0.12, 0);
  const ctex = tex(490, 390, (c, W, H) => { c.fillStyle = '#161616'; c.fillRect(0, 0, W, H); c.fillStyle = '#bdbdbd'; c.font = `600 70px ${MONO}`; c.textAlign = 'center'; c.fillText('6072E', W / 2, 170); c.font = `500 50px ${MONO}`; c.fillText('2614', W / 2, 250); c.fillStyle = '#4a4a4a'; c.beginPath(); c.arc(70, 300, 34, 0, 7); c.fill(); });
  topPlane(chip, 4.9, 3.9, ctex, top + 1.57);
  for (let k = 0; k < 4; k++) {
    const xs = -1.905 + k * 1.27;
    [[xs, 1], [-xs, -1]].forEach(([x, sg]) => {
      add(chip, box(0.42, 0.2, 1.0), M('#cfd3d6', { m: 0.9, r: 0.3 }), x, top + 0.75, sg * 2.4);
      add(chip, box(0.42, 0.6, 0.2), M('#cfd3d6', { m: 0.9, r: 0.3 }), x, top + 0.45, sg * 2.85);
      add(chip, box(0.42, 0.16, 0.6), M('#cfd3d6', { m: 0.9, r: 0.3 }), x, top + 0.1, sg * 3.1);
    });
  }
  // solder joints: SOIC leads (8) then DIP header (8). order follows the tack-then-opposite-corner method
  const order = [0, 4, 1, 2, 3, 5, 6, 7];
  order.forEach(i => {
    const k = i < 4 ? i : 7 - i; const xs = -1.905 + k * 1.27; const sg = i < 4 ? 1 : -1; const x = i < 4 ? xs : -xs;
    const j = add(g, new THREE.SphereGeometry(0.42, 12, 8), SOLDER(), x, top + 0.2, sg * 3.15); j.scale.set(0.9, 0.55, 1.2); j.visible = true; U3joints.push(j);
  });
  for (let k = 0; k < 4; k++) [3.81, -3.81].forEach(z => { const j = add(g, cyl(0.3, 0.95, 0.65, 12), SOLDER(), (k - 1.5) * 2.54, top + 0.32, z); U3joints.push(j); });
  g.position.set(...U3_INSTALLED);
  addPart('U3', g, { step: 5, pose: s => {
    if (s === 5) return { p: U3_STAGE };
    if (S.fault === 'oprev' && s >= 6) return { p: U3_INSTALLED, r: [0, Math.PI, 0] };
    return { p: U3_INSTALLED };
  } });
}

/* =========================== PN2222A =========================== */
function buildTO92(g, text = 'PN2222A') {
  const bodyY = BB_TOP + 3.6;
  const sh = new THREE.Shape(); const a = Math.asin(1.2 / 2.4); const xx = Math.cos(a) * 2.4;
  sh.moveTo(-xx, -1.2); sh.lineTo(xx, -1.2); sh.absarc(0, 0, 2.4, -a, Math.PI + a, false);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 4.8, bevelEnabled: false, curveSegments: 24 }); geo.rotateX(-Math.PI / 2);
  add(g, geo, M('#1a1a1a', { r: 0.55 }), 0, bodyY, 0);
  const t = tex(400, 400, (c, W, H) => { c.fillStyle = '#1a1a1a'; c.fillRect(0, 0, W, H); c.fillStyle = '#c9c9c9'; c.textAlign = 'center'; c.font = `600 62px ${MONO}`; c.fillText(text.slice(0, 4), W / 2, 150); c.fillText(text.slice(4), W / 2, 230); c.font = `500 44px ${MONO}`; c.fillText('E B C', W / 2, 330); });
  const face = add(g, new THREE.PlaneGeometry(4.0, 4.0), M('#ffffff', { map: t }), 0, bodyY + 2.4, 1.21);
  const legM = SILVER();
  [-1, 0, 1].forEach(k => g.add(polyTube([V(k * 2.54, BB_TOP - 4, 0), V(k * 2.54, BB_TOP + 1.6, 0), V(k * 1.27, BB_TOP + 3.0, 0), V(k * 1.27, bodyY + 0.2, 0)], 0.23, legM)));
  return face;
}
{
  const g = new THREE.Group(); buildTO92(g);
  const P = [colX(56), 0, ROWZ.e];
  g.position.set(...P);
  addPart('Q1', g, { pose: s => (S.fault === 'qflip' ? { p: P, r: [0, Math.PI, 0] } : { p: P }) });
}

/* =========================== PASSIVES =========================== */
const BAND = ['#111111', '#7a4a20', '#d62b1f', '#f07c12', '#f2d31b', '#2f9e44', '#2f62d6', '#8a4fd3', '#8d9297', '#f4f4f4'];
function bandsFor(v) {
  let e = Math.floor(Math.log10(v)) - 2; let d = Math.round(v / Math.pow(10, e));
  if (d >= 1000) { d = Math.round(d / 10); e += 1; }
  const s = String(d).padStart(3, '0');
  const mult = e === -1 ? '#c8a03c' : e === -2 ? '#c0c4c8' : BAND[e];
  return [BAND[+s[0]], BAND[+s[1]], BAND[+s[2]], mult, BAND[1]];
}
function resistorBody(value) {
  const b = new THREE.Group(); const body = M('#86b5d8', { r: 0.5 });
  const c1 = add(b, cyl(1.02, 1.02, 3.6, 18), body); c1.rotation.z = Math.PI / 2;
  [-2.35, 2.35].forEach(x => { const e = add(b, cyl(1.2, 1.2, 1.4, 18), body, x, 0, 0); e.rotation.z = Math.PI / 2; const sp = add(b, new THREE.SphereGeometry(1.2, 18, 10), body, x + Math.sign(x) * 0.7, 0, 0); sp.scale.set(0.42, 1, 1); });
  const cols = bandsFor(value);
  [-2.35, -1.25, -0.5, 0.25, 2.45].forEach((x, i) => { const r = i === 0 || i === 4 ? 1.23 : 1.05; const bb = add(b, cyl(r, r, i === 4 ? 0.7 : 0.48, 18), M(cols[i], { r: 0.45, m: cols[i] === '#c8a03c' ? 0.6 : 0 }), x, 0, 0); bb.rotation.z = Math.PI / 2; });
  return b;
}
function buildResistor(g, value, hA, hB) {
  while (g.children.length) g.remove(g.children[0]);
  const A = V(...holeXYZ(hA)), B = V(...holeXYZ(hB)); const lead = SILVER();
  const d = A.distanceTo(B);
  const body = resistorBody(value);
  if (d >= 7.4) {
    const h = BB_TOP + 1.9; const dir = B.clone().sub(A).normalize();
    body.position.copy(A.clone().add(B).multiplyScalar(0.5)).setY(h);
    body.quaternion.setFromUnitVectors(V(1, 0, 0), dir);
    const e1 = body.position.clone().addScaledVector(dir, -3.0), e2 = body.position.clone().addScaledVector(dir, 3.0);
    g.add(polyTube([V(A.x, BB_TOP - 4, A.z), V(A.x, h - 0.6, A.z), V(A.x, h, A.z).addScaledVector(dir, 0.6), e1], 0.25, lead));
    g.add(polyTube([V(B.x, BB_TOP - 4, B.z), V(B.x, h - 0.6, B.z), V(B.x, h, B.z).addScaledVector(dir, -0.6), e2], 0.25, lead));
  } else {
    const cy = BB_TOP + 2.2 + 3.1;
    body.position.set(A.x, cy, A.z); body.rotation.z = Math.PI / 2;
    const topY = cy + 3.1;
    g.add(polyTube([V(A.x, BB_TOP - 4, A.z), V(A.x, cy - 3.0, A.z)], 0.25, lead));
    const mid = A.clone().lerp(B, 0.5);
    g.add(smoothTube([V(A.x, topY - 0.1, A.z), V(A.x, topY + 1.4, A.z), V(mid.x, topY + 2.4, mid.z), V(B.x, topY + 0.6, B.z), V(B.x, BB_TOP + 3, B.z), V(B.x, BB_TOP - 4, B.z)], 0.25, lead, 6));
  }
  g.add(body);
}
function buildDisc(g, hA, hB, color, text, r = 2.1) {
  const A = V(...holeXYZ(hA)), B = V(...holeXYZ(hB)); const lead = SILVER();
  const mid = A.clone().lerp(B, 0.5); const cy = BB_TOP + 3.4 + r;
  const ab = B.clone().sub(A).setY(0).normalize();
  const disc = new THREE.Group(); disc.position.set(mid.x, cy, mid.z);
  const dm = M(color, { r: 0.55 });
  const d = add(disc, cyl(r, r, 1.6, 26), dm); d.rotation.x = Math.PI / 2;
  const t = tex(256, 256, (c, W, H) => { c.fillStyle = color; c.beginPath(); c.arc(128, 128, 128, 0, 7); c.fill(); c.fillStyle = '#1b1b1b'; c.font = `700 90px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 128, 132); });
  const f = add(disc, new THREE.CircleGeometry(r * 0.96, 26), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.55 }), 0, 0, 0.81);
  f.material.userData.base = 1;
  disc.quaternion.setFromUnitVectors(V(1, 0, 0), ab);
  g.add(disc);
  const off = ab.clone().multiplyScalar(r * 0.45);
  g.add(polyTube([V(A.x, BB_TOP - 4, A.z), V(A.x, BB_TOP + 1.2, A.z), mid.clone().sub(off).setY(cy - r * 0.6)], 0.22, lead));
  g.add(polyTube([V(B.x, BB_TOP - 4, B.z), V(B.x, BB_TOP + 1.2, B.z), mid.clone().add(off).setY(cy - r * 0.6)], 0.22, lead));
}
function buildElectrolytic(g, hPlus, hMinus) {
  const A = V(...holeXYZ(hPlus)), B = V(...holeXYZ(hMinus)); const lead = SILVER();
  const mid = A.clone().lerp(B, 0.5); const by = BB_TOP + 2.2;
  add(g, cyl(2.5, 2.5, 11, 28), M('#1f2b47', { r: 0.4 }), mid.x, by + 5.5, mid.z);
  const ab = B.clone().sub(A).setY(0).normalize();
  const st = add(g, box(1.6, 10.6, 0.4), M('#b9c0c8', { r: 0.4 }), mid.x + ab.x * 2.35, by + 5.5, mid.z + ab.z * 2.35);
  st.lookAt(mid.x + ab.x * 10, by + 5.5, mid.z + ab.z * 10);
  add(g, cyl(2.3, 2.3, 0.3, 28), M('#c9ced3', { m: 0.8, r: 0.35 }), mid.x, by + 11.1, mid.z);
  const v1 = add(g, box(3.4, 0.08, 0.25), M('#333'), mid.x, by + 11.27, mid.z); const v2 = add(g, box(0.25, 0.08, 3.4), M('#333'), mid.x, by + 11.27, mid.z);
  g.add(polyTube([V(A.x, BB_TOP - 4, A.z), V(A.x, BB_TOP + 0.8, A.z), mid.clone().addScaledVector(ab, -1).setY(by)], 0.24, lead));
  g.add(polyTube([V(B.x, BB_TOP - 4, B.z), V(B.x, BB_TOP + 0.8, B.z), mid.clone().addScaledVector(ab, 1).setY(by)], 0.24, lead));
}
const RES_HOLES = { R1: ['a59', 'N+59'], R2: ['b52', 'b56'], R3: ['d56', 'd55'], R4: ['F+47', 'j47'], R5: ['i47', 'i48'], R6: ['c40', 'c41'], R7: ['g41', 'g42'] };
function resValue(ref) { return ref === 'R6' ? S.rfA : ref === 'R7' ? S.rfB : ref === 'R1' ? S.rLed : INFO[ref].val; }
for (const ref of Object.keys(RES_HOLES)) {
  const g = new THREE.Group(); buildResistor(g, resValue(ref), ...RES_HOLES[ref]);
  addPart(ref, g, { cond: ref === 'R1' ? () => S.fault !== 'nor1' : ref === 'R6' ? () => S.fault !== 'norf' : null });
}
function rebuildResistor(ref) {
  const rec = PARTS[ref]; const g = rec.group;
  for (let i = PICK.length - 1; i >= 0; i--) if (PICK[i].userData.ref === ref) PICK.splice(i, 1);
  const lbl = rec.labelObj; buildResistor(g, resValue(ref), ...RES_HOLES[ref]); if (lbl) g.add(lbl);
  g.traverse(m => { if (m.isMesh) { m.userData.ref = ref; PICK.push(m); } });
  setPartOpacity(rec, rec.opacity, true);
}
{ const g = new THREE.Group(); buildDisc(g, 'j40', 'F-40', '#3b77c4', '104', 2.4); addPart('C1', g); }
{ const g = new THREE.Group(); buildDisc(g, 'b40', 'b41', '#d9772b', '470', 1.9); addPart('C3', g); }
{ const g = new THREE.Group(); buildDisc(g, 'h41', 'h42', '#d9772b', '470', 1.9); addPart('C4', g); }
{ const g = new THREE.Group(); addPart('C6', g, { cond: () => S.rfA <= 2200 }); }
function rebuildC6() {
  const rec = PARTS.C6, g = rec.group;
  for (let i = PICK.length - 1; i >= 0; i--) if (PICK[i].userData.ref === 'C6') PICK.splice(i, 1);
  const lbl = rec.labelObj; while (g.children.length) g.remove(g.children[0]);
  if (S.rfA === 2200) buildDisc(g, 'd40', 'd41', '#c8b07a', '100', 1.7); else buildDisc(g, 'd40', 'd41', '#d9772b', '470', 1.9);
  if (lbl) g.add(lbl);
  g.traverse(m => { if (m.isMesh) { m.userData.ref = 'C6'; PICK.push(m); } });
  rec.localBox = new THREE.Box3().setFromObject(g);
}
rebuildC6();
{ const g = new THREE.Group(); buildElectrolytic(g, 'h47', 'h48'); addPart('C2', g); }
{ const g = new THREE.Group(); buildElectrolytic(g, 'F+37', 'F-37'); addPart('C5', g); }

/* =========================== IR LED =========================== */
const LED_POS = [99, 15, 0];
{
  const g = new THREE.Group();
  const ep = new THREE.MeshPhysicalMaterial({ color: '#d7e7f2', roughness: 0.08, transmission: 0, transparent: true, opacity: 0.62, depthWrite: false });
  ep.userData.base = 0.62; ep.emissive = new THREE.Color('#000000');
  const sh = new THREE.Shape(); const a = Math.asin(2.45 / 2.9);
  sh.moveTo(2.45, -Math.cos(a) * 2.9); sh.lineTo(2.45, Math.cos(a) * 2.9); sh.absarc(0, 0, 2.9, Math.PI / 2 - a, 2 * Math.PI - (Math.PI / 2 - a), false);
  const fl = new THREE.ExtrudeGeometry(sh, { depth: 1.0, bevelEnabled: false, curveSegments: 28 }); fl.rotateY(Math.PI / 2);
  add(g, fl, ep);  // flat on the −z side marks the cathode
  const b = add(g, cyl(2.5, 2.5, 5.1, 32), ep, 3.55, 0, 0); b.rotation.z = Math.PI / 2;
  const dome = add(g, new THREE.SphereGeometry(2.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), ep, 6.1, 0, 0); dome.rotation.z = -Math.PI / 2;
  add(g, box(3.2, 0.5, 1.4), M('#9aa1a7', { m: 0.9, r: 0.3 }), 1.8, 0, -1.0);
  add(g, box(2.2, 0.5, 0.7), M('#9aa1a7', { m: 0.9, r: 0.3 }), 1.4, 0, 1.2);
  add(g, box(0.4, 0.4, 0.4), M('#222'), 3.5, 0, -1.0);
  const glow = add(g, new THREE.SphereGeometry(1.6, 20, 12), new THREE.MeshBasicMaterial({ color: '#ff3cac', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), 4.2, 0, 0);
  glow.userData.noPick = true; glow.material.userData.base = 0; glow.userData.glow = true;
  const lead = SILVER();
  g.add(polyTube([V(0.2, 0, 1.27), V(-9, 0, 1.27)], 0.25, lead));
  g.add(polyTube([V(0.2, 0, -1.27), V(-7.5, 0, -1.27)], 0.25, lead));
  g.position.set(...LED_POS);
  const rec = addPart('D1', g, {
    pose: s => ({ p: LED_POS, r: [0, s === 7 ? -S.benchAngle * Math.PI / 180 : 0, 0] }),
    ports: [{ local: [-9, 0, 1.27], dir: [-1, 0, 0], hole: 'b59', net: 'LEDA', label: 'anode' }, { local: [-7.5, 0, -1.27], dir: [-1, 0, 0], hole: 'a57', net: 'COLL', label: 'cathode' }]
  });
  rec.glow = glow; rec.epoxy = ep;
}

/* =========================== BPW34 =========================== */
function buildBPW34(g) {
  const ep = new THREE.MeshPhysicalMaterial({ color: '#dfe6ea', roughness: 0.15, transparent: true, opacity: 0.7, depthWrite: false });
  ep.userData.base = 0.7;
  add(g, box(3.2, 4.3, 5.4), ep, -1.6, 0, 0);
  add(g, box(0.25, 2.75, 2.75), M('#3b3f8f', { r: 0.25, m: 0.4 }), -0.35, 0.35, 0);
  add(g, box(0.2, 0.6, 0.6), M('#c9a64b', { m: 0.9 }), -0.4, -1.4, 0.9);
  add(g, box(3.0, 0.6, 0.5), M('#a8afb5', { m: 0.8 }), -1.6, -1.8, 2.0);
  add(g, box(0.6, 0.8, 0.6), M('#1a1a1a'), -2.8, 1.6, 2.4);
  const glow = add(g, new THREE.PlaneGeometry(2.75, 2.75), new THREE.MeshBasicMaterial({ color: '#ffb36b', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), 0.02, 0.35, 0);
  glow.rotation.y = Math.PI / 2; glow.userData.noPick = true; glow.material.userData.base = 0;
  const lead = SILVER();
  [2.0, -2.0].forEach(z => g.add(polyTube([V(-1.6, -2.1, z), V(-1.6, -4.2, z), V(-7, -4.2, z)], 0.24, lead)));
  return glow;
}
const PD1_POSE = s => {
  if (s === 7 || s === 8) return { p: [107.6 + S.benchDist, 15, 0], r: [0, Math.PI, 0] };
  if (s === 9 || s === 10) return { p: [134.25, 15, 0], r: [0, Math.PI, 0] };
  return { p: [146.3, 15, 0], r: [0, Math.PI, 0] };
};
const PD2_POSE = s => {
  if (s === 8) return { p: [125, 15, 12], r: [0, Math.PI / 2, 0] };
  if (s === 9 || s === 10) return { p: [125, 15, 9.25], r: [0, Math.PI / 2, 0] };
  return { p: [125, 15, 21.3], r: [0, Math.PI / 2, 0] };
};
{
  const g = new THREE.Group(); const glow = buildBPW34(g);
  const rec = addPart('PD1', g, { pose: PD1_POSE, ports: [
    { local: [-7, -4.2, 2.0], dir: [-1, 0, 0], hole: 'a41', net: 'INA', label: 'cathode' },
    { local: [-7, -4.2, -2.0], dir: [-1, 0, 0], hole: 'N-45', net: 'PDG', label: 'anode' }] });
  rec.glow = glow;
}
{
  const g = new THREE.Group(); const glow = buildBPW34(g);
  const rec = addPart('PD2', g, { pose: PD2_POSE, ports: [
    { local: [-7, -4.2, 2.0], dir: [-1, 0, 0], hole: 'j42', net: 'INB', label: 'cathode' },
    { local: [-7, -4.2, -2.0], dir: [-1, 0, 0], hole: 'F-44', net: 'PDG', label: 'anode' }] });
  rec.glow = glow;
}

/* bench supports (steps 4–8) */
{
  const g = new THREE.Group(); const fm = M('#40464c', { r: 0.95 });
  add(g, box(10, 12.1, 9), fm, 102, 6.05, 0);
  addPart('STAND', g, { step: 4, until: 8, label: false });
  PARTS.STAND.info = { name: 'Foam block (temporary LED support)' };
}
{
  const g = new THREE.Group(); const fm = M('#40464c', { r: 0.95 });
  add(g, box(8, 10.7, 9), fm, 4, 5.35, 0);
  addPart('STAND1', g, { step: 7, until: 8, label: false, pose: () => ({ p: [107.6 + S.benchDist, 0, 0] }) });
}
{
  const g = new THREE.Group(); const fm = M('#40464c', { r: 0.95 });
  add(g, box(9, 10.7, 8), fm, 0, 5.35, 4);
  addPart('STAND2', g, { step: 8, until: 8, label: false, pose: () => ({ p: [125, 0, 12] }) });
}
/* step 6 scatter targets */
const TARGET_VIS = {};
{
  const g = new THREE.Group();
  const vial = new THREE.Group(); g.add(vial);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#e7f3f6', roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }); glass.userData.base = 0.25;
  add(vial, cyl(6, 6, 34, 32, true), glass, 0, 17, 0);
  const liq = add(vial, cyl(5.6, 5.6, 26, 32), M('#d8e9ef', { op: 0.35 }), 0, 13.5, 0); liq.userData.liquid = true;
  const card = add(g, box(0.6, 26, 22), M('#f6f6f2', { r: 0.9 }), 0, 13, 0); card.rotation.y = Math.PI / 4;
  TARGET_VIS.vial = vial; TARGET_VIS.liq = liq; TARGET_VIS.card = card;
  g.position.set(125, 0, 0);
  addPart('TARGET', g, { step: 8, until: 8, label: false, pose: () => ({ p: [125, 0, 0] }) });
  PARTS.TARGET.info = { name: 'Scatter test target' };
}

/* =========================== CUVETTE =========================== */
let cuvWater = null;
{
  const g = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({ color: '#e4f2f6', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
  glass.userData.base = 0.24;
  const o = 12.5, w = 1.25, h = 45;
  add(g, box(o, h, w), glass, 0, h / 2, (o - w) / 2); add(g, box(o, h, w), glass, 0, h / 2, -(o - w) / 2);
  add(g, box(w, h, o - 2 * w), glass, (o - w) / 2, h / 2, 0); add(g, box(w, h, o - 2 * w), glass, -(o - w) / 2, h / 2, 0);
  add(g, box(o, 1.5, o), glass, 0, 0.75, 0);
  cuvWater = add(g, box(9.9, 30, 9.9), M('#cfe4ec', { op: 0.3 }), 0, 1.5 + 15, 0);
  add(g, box(1.6, 0.3, 1.6), M('#2b2f34'), o / 2 - 1.2, h + 0.1, o / 2 - 1.2);
  addPart('CUV', g, { step: 9, cond: () => S.sampleKey !== 'empty', pose: s => ({ p: s >= 11 || s === 0 ? [125, 3, 0] : [125, 2, 0] }) });
}

/* =========================== CARDBOARD JIG =========================== */
const JIG_SHELL = [];
{
  const g = new THREE.Group(); const bm = () => M('#202326', { r: 0.95 });
  add(g, box(66, 2, 60), bm(), 125, 1, 4);
  const blk = (x0, x1, z0, z1, y0, y1) => add(g, box(x1 - x0, y1 - y0, z1 - z0), bm(), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  // west block between LED and cuvette, 3 mm hole on the beam
  blk(108.5, 118.6, -6.3, 6.3, 2, 13.5); blk(108.5, 118.6, -6.3, 6.3, 16.5, 30); blk(108.5, 118.6, -6.3, -1.5, 13.5, 16.5); blk(108.5, 118.6, 1.5, 6.3, 13.5, 16.5);
  // east card behind cuvette
  blk(131.4, 133.5, -6.3, 6.3, 2, 13.5); blk(131.4, 133.5, -6.3, 6.3, 16.5, 30); blk(131.4, 133.5, -6.3, -1.5, 13.5, 16.5); blk(131.4, 133.5, 1.5, 6.3, 13.5, 16.5);
  // south card in front of cuvette
  blk(118.6, 131.4, 6.3, 8.4, 2, 13.5); blk(118.6, 131.4, 6.3, 8.4, 16.5, 30); blk(118.6, 123.5, 6.3, 8.4, 13.5, 16.5); blk(126.5, 131.4, 6.3, 8.4, 13.5, 16.5);
  blk(118.6, 131.4, -8.4, -6.3, 2, 30);
  // outer shroud (shown translucent in X-ray)
  [[92, 158, -26, -24], [92, 158, 30, 32], [156, 158, -24, 30]].forEach(([x0, x1, z0, z1]) => { const m = blk(x0, x1, z0, z1, 2, 38); JIG_SHELL.push(m); });
  [[124, 46, 14, 20], [104, 46, 12, -18]].forEach(([x, y, w, z]) => add(g, box(w, 0.4, 3), M('#111', { r: 0.6 }), x, 30.3, z));
  addPart('JIG', g, { step: 9, until: 10 });
}

/* =========================== OPTICAL HOLDER V1 =========================== */
const HOLDER_FINAL = [125, 0, 0], HOLDER_PRINT = [125, 3, -110];
const holderMats = [];
const printPlane = new THREE.Plane(V(0, -1, 0), 1e4);
let printer = null;
{
  const g = new THREE.Group(); const s = 12.9, hs = s / 2;
  const hm = () => { const m = M('#26292d', { r: 0.7 }); m.clippingPlanes = [printPlane]; holderMats.push(m); return m; };
  function prism(w, h, depth, holes, axis, cx, cy, cz) {
    const sh = new THREE.Shape(); sh.moveTo(-w / 2, -h / 2); sh.lineTo(w / 2, -h / 2); sh.lineTo(w / 2, h / 2); sh.lineTo(-w / 2, h / 2); sh.lineTo(-w / 2, -h / 2);
    holes.forEach(o => {
      const p = new THREE.Path();
      if (o.r) p.absarc(o.u, o.v, o.r, 0, Math.PI * 2, true);
      else { p.moveTo(o.u - o.w / 2, o.v - o.h / 2); p.lineTo(o.u - o.w / 2, o.v + o.h / 2); p.lineTo(o.u + o.w / 2, o.v + o.h / 2); p.lineTo(o.u + o.w / 2, o.v - o.h / 2); p.lineTo(o.u - o.w / 2, o.v - o.h / 2); }
      sh.holes.push(p);
    });
    const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 28 }); geo.translate(0, 0, -depth / 2);
    const m = add(g, geo, hm(), cx, cy, cz);
    if (axis === 'x') m.rotation.y = Math.PI / 2;
    if (axis === 'y') m.rotation.x = -Math.PI / 2;
    return m;
  }
  const by = 15; // beam height
  // west wall: LED pocket (Ø5.5, 10 deep) then Ø3 aperture
  prism(s, 30, 10, [{ u: 0, v: by - 15, r: 2.75 }], 'x', -25 + 5, 15, 0);
  prism(s, 30, 25 - 10 - hs, [{ u: 0, v: by - 15, r: 1.5 }], 'x', -25 + 10 + (25 - 10 - hs) / 2, 15, 0);
  // east wall: Ø3 aperture then PD pocket 5.9 × 4.8 × 3.7 deep
  prism(s, 30, 25 - 3.7 - hs, [{ u: 0, v: by - 15, r: 1.5 }], 'x', hs + (25 - 3.7 - hs) / 2, 15, 0);
  prism(s, 30, 3.7, [{ u: 0, v: by - 15, w: 5.9, h: 4.8 }], 'x', 25 - 1.85, 15, 0);
  // south wall (+z): aperture then PD pocket
  prism(s, 30, 25 - 3.7 - hs, [{ u: 0, v: by - 15, r: 1.5 }], 'z', 0, 15, hs + (25 - 3.7 - hs) / 2);
  prism(s, 30, 3.7, [{ u: 0, v: by - 15, w: 5.9, h: 4.8 }], 'z', 0, 15, 25 - 1.85);
  // north wall plain
  add(g, box(s, 30, 25 - hs), hm(), 0, 15, -(hs + (25 - hs) / 2));
  // corners with two vertical M3 holes
  const cw = 25 - hs;
  [[-1, -1, true], [1, -1, false], [-1, 1, false], [1, 1, true]].forEach(([sx, sz, hole]) => {
    const cx = sx * (hs + cw / 2), cz = sz * (hs + cw / 2);
    prism(cw, cw, 30, hole ? [{ u: 0, v: 0, r: 1.6 }] : [], 'y', cx, 15, cz);
  });
  add(g, box(s, 3, s), hm(), 0, 1.5, 0);
  // mount tabs
  [[-30, -15], [30, 15]].forEach(([x, z]) => prism(10, 10, 4, [{ u: 0, v: 0, r: 1.6 }], 'y', x, 2, z));
  g.position.set(...HOLDER_FINAL);
  addPart('H1', g, { step: 10, pose: s => ({ p: s === 10 ? HOLDER_PRINT : HOLDER_FINAL }) });
}
{ // printer bed + nozzle for step 8
  const g = new THREE.Group();
  add(g, box(140, 3, 120), M('#3b4249', { r: 0.4, m: 0.3 }), 0, 1.5, 0);
  add(g, box(138, 0.2, 118), M('#9b6f3e', { r: 0.9 }), 0, 3.05, 0);
  const head = new THREE.Group(); g.add(head);
  add(head, box(18, 14, 14), M('#d4d8dc', { r: 0.4, m: 0.5 }), 0, 16, 0);
  add(head, cyl(1.6, 0.4, 4, 16), M('#c9a64b', { m: 0.9, r: 0.3 }), 0, 7, 0);
  const rail = add(g, box(170, 6, 6), M('#2a2f34', { m: 0.6, r: 0.4 }), 0, 60, 0);
  g.position.set(HOLDER_PRINT[0], 0, HOLDER_PRINT[2]);
  addPart('PRINTER', g, { step: 10, until: 10, label: false, pose: () => ({ p: [HOLDER_PRINT[0], 0, HOLDER_PRINT[2]] }) });
  printer = { head, rail };
}

/* =========================== INA219 (optional) =========================== */
{
  const g = new THREE.Group(); const ax = colX(56.5), az = -8.89 - 8.9, pcbY = BB_TOP + 2.5, top = pcbY + 1.6;
  add(g, box(15.24, 2.5, 2.5), M('#1b1b1d', { r: 0.8 }), 0, BB_TOP + 1.25, 8.9);
  add(g, box(25.4, 1.6, 22.8), M('#1c3e8a', { r: 0.55 }), 0, pcbY + 0.8, -1.0);
  const s = 36;
  const map = tex(Math.round(25.4 * s), Math.round(22.8 * s), (c, W, H) => {
    const px = x => (x + 12.7) * s, py = z => (z + 11.4 + 1.0) * s;
    c.fillStyle = '#1c3e8a'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 2.54; c.fillStyle = '#d6b45a'; c.beginPath(); c.arc(px(x), py(8.9), 0.85 * s, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = `600 ${0.75 * s}px ${MONO}`; c.textAlign = 'center'; c.fillText(INA_PINS[i], px(x), py(6.6)); }
    c.font = `700 ${1.4 * s}px ${FONT}`; c.fillText('INA219', px(0), py(-1)); c.font = `500 ${0.8 * s}px ${FONT}`; c.fillText('0.1 Ω shunt · 0x40', px(0), py(1));
  });
  topPlane(g, 25.4, 22.8, map, top + 0.01, 0, -1.0);
  for (let i = 0; i < 6; i++) add(g, box(0.64, 1.6, 0.64), GOLD(), (i - 2.5) * 2.54, top + 0.8, 8.9);
  add(g, box(10, 8, 7.5), M('#2a7bd1', { r: 0.5 }), 0, top + 4, -8);
  add(g, box(6, 0.6, 3), M('#111'), 0, top + 0.3, -2);
  g.position.set(ax, 0, az);
  addPart('U4', g, { cond: () => S.showINA, pose: () => ({ p: [ax, 0, az] }) });
}

/* =========================== WIRES =========================== */
const WIREREC = {};
function buildJumper(def) {
  const [id, from, to, net] = def;
  const g = new THREE.Group(); g.userData.wire = id;
  const A = V(...holeXYZ(from)), B = V(...holeXYZ(to)); const d = A.distanceTo(B);
  const col = NETS[net].color;
  const ins = new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }); ins.userData.base = 1;
  let curve;
  if (d < 13) {
    const h = BB_TOP + 1.6;
    curve = new THREE.CatmullRomCurve3([V(A.x, BB_TOP - 2, A.z), V(A.x, h, A.z), A.clone().lerp(B, 0.5).setY(h + 0.4), V(B.x, h, B.z), V(B.x, BB_TOP - 2, B.z)], false, 'catmullrom', 0.2);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.55, 8, false), ins); g.add(tube); g.userData.tube = tube;
  } else {
    const hz = BB_TOP + 14; const k = 9 + d * 0.32;
    [A, B].forEach(P => {
      add(g, box(2.5, 14, 2.5), M('#1c1c1e', { r: 0.7 }), P.x, BB_TOP + 7, P.z);
      add(g, box(0.64, 4, 0.64), GOLD(), P.x, BB_TOP - 1, P.z);
    });
    curve = new THREE.CubicBezierCurve3(V(A.x, hz, A.z), V(A.x, hz + k, A.z), V(B.x, hz + k, B.z), V(B.x, hz, B.z));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(40, Math.round(d)), 0.7, 8, false), ins); g.add(tube); g.userData.tube = tube;
  }
  g.traverse(m => { if (m.isMesh) { m.userData.wire = id; if (m.material.userData.base === undefined) m.material.userData.base = 1; PICK.push(m); } });
  scene.add(g); g.visible = false;
  const rec = { id, from, to, net, step: def[4], purpose: def[5], group: g, curve, len: curve.getLength(), opacity: 1, anim: null, shown: false };
  WIREREC[id] = rec; return rec;
}
WIRES.forEach(buildJumper); WIRES_FAULT.forEach(buildJumper);
function wireVisibleAt(rec, s) {
  if (s >= S2_FIRST && s <= S2_LAST) return false;
  const e = s === 0 ? 12 : s;
  if (!LAYERS[NETS[rec.net].layer].on) return false;
  if (rec.id === 'J7' || rec.id === 'J8') return e >= 3 && S.fault !== 'i2c';
  if (rec.id === 'J7x' || rec.id === 'J8x') return e >= 3 && S.fault === 'i2c';
  if (rec.id === 'JR1') return e >= 4 && S.fault === 'nor1';
  if (rec.step === 11) return e >= 11 && S.showINA;
  return e >= rec.step;
}

/* flying leads for LED and photodiodes */
function rebuildLeads(rec) {
  if (!rec.ports) return;
  if (!rec.leads) { rec.leads = new THREE.Group(); scene.add(rec.leads); }
  const L = rec.leads;
  while (L.children.length) { const c = L.children.pop(); if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }
  rec.group.updateMatrixWorld(true);
  const swap = rec.ref === 'PD1' && S.fault === 'pdrev';
  rec.ports.forEach((pt, i) => {
    const hole = swap ? rec.ports[1 - i].hole : pt.hole;
    const P0 = V(...pt.local).applyMatrix4(rec.group.matrixWorld);
    const dir = V(...pt.dir).transformDirection(rec.group.matrixWorld);
    const H = V(...holeXYZ(hole));
    const top = H.clone().setY(BB_TOP + 14);
    const P1 = P0.clone().addScaledVector(dir, 7);
    const mid = P1.clone().lerp(top, 0.5); mid.y = Math.max(3, Math.min(P1.y, top.y) - 6);
    const col = NETS[pt.net].color;
    const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, transparent: rec.opacity < 1, opacity: rec.opacity }); m.userData.base = 1;
    const tube = smoothTube([P0, P1, mid, top.clone().add(V(0, 9, 0)), top], 0.6, m, 8);
    tube.userData.wire = rec.ref + ':' + pt.label; tube.userData.ref = rec.ref; tube.userData.noPick = true; L.add(tube);
    const hs = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(P0.clone().addScaledVector(dir, -0.5), P0.clone().addScaledVector(dir, 4.5)), 4, 0.95, 10, false), M('#151515', { r: 0.6 })); L.add(hs);
    add(L, box(2.5, 14, 2.5), M('#1c1c1e', { r: 0.7 }), H.x, BB_TOP + 7, H.z);
    pt._curve = tube.userData.curve; pt._net = pt.net;
  });
  L.visible = rec.group.visible;
}

/* =========================== STEP 1 TRAY =========================== */
const TRAY = new THREE.Group(); scene.add(TRAY); TRAY.visible = false;
const TRAYPTS = {};
{
  add(TRAY, box(150, 2, 40), M('#2d3339', { r: 0.9 }), 0, 1, 62);
  // photodiode, face up
  const pd = new THREE.Group(); buildBPW34(pd); pd.position.set(-48, 6.5, 62); pd.rotation.z = Math.PI / 2; TRAY.add(pd);
  TRAYPTS.pdK = V(-48 - 4.2, 6.5 - 7 + 2, 62 + 2.0); TRAYPTS.pdA = V(-48 - 4.2, 6.5 - 7 + 2, 62 - 2.0);
  // IR LED lying down
  const led = new THREE.Group();
  const ep = new THREE.MeshPhysicalMaterial({ color: '#d7e7f2', roughness: 0.08, transparent: true, opacity: 0.65 });
  const b = add(led, cyl(2.5, 2.5, 5.1, 32), ep, 3.55, 0, 0); b.rotation.z = Math.PI / 2;
  const dome = add(led, new THREE.SphereGeometry(2.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), ep, 6.1, 0, 0); dome.rotation.z = -Math.PI / 2;
  const fl = add(led, cyl(2.9, 2.9, 1, 32), ep, 0.5, 0, 0); fl.rotation.z = Math.PI / 2;
  add(led, box(1, 2.2, 0.6), M('#2d3339'), 0.5, 0, -2.75);
  led.add(polyTube([V(0, 0, 1.27), V(-12, 0, 1.27)], 0.25, SILVER())); led.add(polyTube([V(0, 0, -1.27), V(-9.5, 0, -1.27)], 0.25, SILVER()));
  led.position.set(-12, 5, 60); TRAY.add(led);
  TRAYPTS.ledA = V(-12 - 11.5, 5, 61.27); TRAYPTS.ledK = V(-12 - 9, 5, 58.73);
  // transistor standing on foam
  const q = new THREE.Group(); buildTO92(q); q.position.set(22, -BB_TOP + 6, 60); TRAY.add(q);
  add(TRAY, box(12, 4, 8), M('#4a5056', { r: 0.95 }), 22, 4, 60);
  TRAYPTS.qE = V(22 - 2.54, 4.5, 60); TRAYPTS.qB = V(22, 4.5, 60); TRAYPTS.qC = V(22 + 2.54, 4.5, 60);
  // SOIC chip close-up
  const chipG = new THREE.Group(); TRAY.add(chipG); chipG.position.set(54, 2, 62); chipG.scale.setScalar(2.2);
  add(chipG, box(4.9, 1.45, 3.9), M('#161616', { r: 0.45 }), 0, 0.73, 0);
  const ctex = tex(490, 390, (c, W, H) => { c.fillStyle = '#161616'; c.fillRect(0, 0, W, H); c.fillStyle = '#bdbdbd'; c.font = `600 70px ${MONO}`; c.textAlign = 'center'; c.fillText('6072E', W / 2, 170); c.fillStyle = '#5a5a5a'; c.beginPath(); c.arc(70, 300, 40, 0, 7); c.fill(); });
  topPlane(chipG, 4.9, 3.9, ctex, 1.46);
  for (let k = 0; k < 4; k++) { const xs = -1.905 + k * 1.27; [[xs, 1], [-xs, -1]].forEach(([x, sg]) => add(chipG, box(0.42, 0.2, 1.2), M('#cfd3d6', { m: 0.9, r: 0.3 }), x, 0.3, sg * 2.5)); }
  TRAYPTS.chip1 = V(54 - 1.9 * 2.2, 6, 62 + 1.4 * 2.2);
}
const trayCallouts = [];
function trayCallout(text, p) { const el = document.createElement('div'); el.className = 'callout3d'; el.textContent = text; const o = new CSS2DObject(el); o.position.copy(p); TRAY.add(o); trayCallouts.push(o); }
trayCallout('BPW34: anode reads + in light', V(-48, 16, 62));
trayCallout('SFH 4550: flat rim = cathode', V(-8, 13, 60));
trayCallout('PN2222A: E  B  C', V(22, 17, 60));
trayCallout('MCP6072: dot = pin 1', V(54, 10, 62));

/* =========================== METER PROBES =========================== */
const PROBES = new THREE.Group(); scene.add(PROBES); PROBES.visible = false;
function makeProbe(color) {
  const g = new THREE.Group();
  add(g, cyl(0.25, 0.25, 9, 10), SILVER(), 0, 4.5, 0);
  add(g, cyl(1.3, 1.6, 34, 16), M(color, { r: 0.5 }), 0, 9 + 17, 0);
  add(g, cyl(2.4, 2.4, 1.6, 16), M(color, { r: 0.5 }), 0, 12, 0);
  g.traverse(m => { if (m.isMesh) m.userData.noPick = true; });
  PROBES.add(g); return g;
}
const probeRed = makeProbe('#c8281e'), probeBlk = makeProbe('#1a1a1a');
function placeProbe(pr, tip, lean) {
  pr.position.copy(tip);
  const d = V(lean[0], 1, lean[1]).normalize();
  pr.quaternion.setFromUnitVectors(V(0, 1, 0), d);
}

/* =========================== BEAM + SCATTER =========================== */
const beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const beam = new THREE.Mesh(new THREE.BufferGeometry(), beamMat); beam.visible = false; beam.userData.noPick = true; scene.add(beam);
let beamKey = '';
function buildBeam(L, profile, bright) {
  const r0 = 1.4, r1 = r0 + L * Math.tan(3 * Math.PI / 180) * 1.3;
  const geo = new THREE.CylinderGeometry(r1, r0, L, 28, 60, true);
  const pos = geo.attributes.position; const n = pos.count; const col = new Float32Array(n * 4);
  const c = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--ir').trim() || '#c8127f');
  for (let i = 0; i < n; i++) { const t = (pos.getY(i) + L / 2) / L; const a = Math.min(1, profile(t * L)) * bright * (1 - 0.35 * t); col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = a; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  beam.geometry.dispose(); beam.geometry = geo; beam.userData.L = L;
}
const glowTex = tex(128, 128, (c) => { const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 128, 128); });
const scatterSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ff8fd0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
scatterSprite.visible = false; scene.add(scatterSprite);
const scatterRay = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.6, 1, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#ff8fd0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
scatterRay.visible = false; scatterRay.userData.noPick = true; scene.add(scatterRay);

/* =========================== CURRENT FLOW DOTS =========================== */
const MAXDOTS = 700;
const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), MAXDOTS);
dots.instanceMatrix.setUsage(THREE.DynamicDrawUsage); dots.count = 0; dots.frustumCulled = false; dots.userData.noPick = true; scene.add(dots);
const _m = new THREE.Matrix4(), _c = new THREE.Color();

/* =========================== LABELS =========================== */
function makeLabel(rec) {
  const info = INFO[rec.ref]; if (!info || rec.label === false) return;
  const el = document.createElement('div'); el.className = 'tag';
  el.innerHTML = /^[A-Z]{3,}$/.test(rec.ref) ? info.short : `${rec.ref}<span>${info.short}</span>`;
  el.addEventListener('click', e => { e.stopPropagation(); selectPart(rec.ref); });
  const o = new CSS2DObject(el); o.visible = false;
  const b = rec.localBox.clone();
  const c = b.getCenter(V()); c.y = b.max.y;
  o.position.copy(c); rec.group.add(o); rec.labelObj = o;
}
Object.values(PARTS).forEach(makeLabel);

/* =========================== VISIBILITY, OPACITY, ANIMATION =========================== */
function partVisibleAt(rec, s) {
  const s2 = s >= S2_FIRST && s <= S2_LAST;
  if (rec.device) return s2 && s >= rec.step && (!rec.devCond || rec.devCond(s));
  if (s2) return false;
  if (rec.ref === 'BB') return true;
  const e = s === 0 ? 12 : s;
  if (e < rec.step || e > rec.until) return false;
  if (rec.cond && !rec.cond()) return false;
  return true;
}
function setPartOpacity(rec, f, force) {
  if (!force && Math.abs(rec.opacity - f) < 0.002) return;
  rec.opacity = f;
  const set = obj => obj.traverse(m => {
    if (!m.isMesh || !m.material) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach(mt => {
      if (m.userData.glow) return;
      let base = mt.userData.base ?? 1;
      if (rec.ref === 'H1' && xray) base = 0.32;
      if (rec.ref === 'SHELL' && window.__prdShell && window.__prdShell() && m.geometry.type === 'ExtrudeGeometry') base = 0.18;
      if (rec.ref === 'JIG' && xray && JIG_SHELL.includes(m)) base = 0.18;
      const o = base * f; const tr = o < 0.995;
      if (mt.transparent !== tr) { mt.transparent = tr; mt.needsUpdate = true; }
      mt.opacity = o; mt.depthWrite = !tr;
    });
  });
  set(rec.group); if (rec.leads) set(rec.leads);
}
let xray = true;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeIO = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let sceneStep = -1;
function focusOpacity(rec, s) {
  if (s >= 14 && s <= 19) { const fp = STEPS[s] && STEPS[s].parts; return rec.alwaysFull || rec.step === s || (fp && fp.includes(rec.ref)) ? 1 : rec.step >= 14 ? 0.75 : 0.4; }
  if (rec.alwaysFull || s <= 1 || s >= 12) return 1;
  const own = (rec.step === s) || (s === 11 && ['D1', 'PD1', 'PD2', 'CUV', 'U4'].includes(rec.ref)) || (s === 9 && ['D1', 'PD1', 'PD2'].includes(rec.ref)) || (s === 8 && rec.ref === 'D1') || (s === 7 && rec.ref === 'D1') || (s === 10 && rec.ref === 'PRINTER');
  return own ? 1 : 0.42;
}
function applyStep(s, animate = true) {
  const prev = sceneStep; sceneStep = s;
  const now = performance.now(); let order = 0;
  Object.values(PARTS).forEach(rec => {
    const vis = partVisibleAt(rec, s);
    const tgt = poseOf(rec, s);
    const fo = focusOpacity(rec, s);
    if (vis && rec.shown && rec.anim && rec.anim.kind === 'in') { rec.anim.to = tgt; rec.anim.o1 = fo; return; }
    if (vis && !rec.shown) {
      rec.shown = true; rec.group.visible = true;
      const isNew = (rec.step === s || (s === 0)) && animate && !reduceMotion;
      const delay = isNew ? Math.min(order++, 22) * (s === 0 ? 60 : 110) : 0;
      rec.anim = { t0: now + delay, dur: isNew ? 750 : 260, from: { p: tgt.p.clone().add(V(0, isNew ? 60 : 20, 0)), q: tgt.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, isNew ? 0.5 : 0, 0))) }, to: tgt, o0: 0, o1: fo, kind: 'in' };
      rec.group.position.copy(rec.anim.from.p); rec.group.quaternion.copy(rec.anim.from.q); setPartOpacity(rec, 0, true);
      if (rec.ports) rebuildLeads(rec);
    } else if (!vis && rec.shown) {
      rec.shown = false;
      rec.anim = { t0: now, dur: animate && !reduceMotion ? 300 : 0, from: { p: rec.group.position.clone(), q: rec.group.quaternion.clone() }, to: { p: rec.group.position.clone().add(V(0, 35, 0)), q: rec.group.quaternion.clone() }, o0: rec.opacity, o1: 0, kind: 'out' };
    } else if (vis) {
      const moved = rec.group.position.distanceTo(tgt.p) > 0.01 || rec.group.quaternion.angleTo(tgt.q) > 0.001;
      rec.anim = { t0: now, dur: moved && animate && !reduceMotion ? 1100 : 250, from: { p: rec.group.position.clone(), q: rec.group.quaternion.clone() }, to: tgt, o0: rec.opacity, o1: fo, kind: 'move' };
    }
  });
  Object.values(WIREREC).forEach(w => {
    const vis = wireVisibleAt(w, s);
    if (vis && !w.shown) {
      w.shown = true; w.group.visible = true;
      const isNew = w.step === s && animate && !reduceMotion;
      w.anim = { t0: now + (isNew ? 250 + Math.min(order++, 22) * 90 : 0), dur: isNew ? 650 : 1, kind: 'grow' };
      const t = w.group.userData.tube; t.geometry.setDrawRange(0, isNew ? 0 : Infinity);
      w.group.children.forEach(c => { if (c !== t) c.visible = !isNew; });
    } else if (!vis && w.shown) { w.shown = false; w.group.visible = false; }
    if (vis) setWireOpacity(w, wireFocus(w, s));
  });
  TRAY.visible = s === 1;
}
function wireFocus(w, s) { if (s <= 1 || s >= 12) return 1; return w.step === s ? 1 : 0.5; }
function setWireOpacity(w, f) {
  w.opacity = f;
  w.group.traverse(m => { if (m.isMesh) { const mt = m.material; const o = (mt.userData.base ?? 1) * f; const tr = o < 0.995; if (mt.transparent !== tr) { mt.transparent = tr; mt.needsUpdate = true; } mt.opacity = o; mt.depthWrite = !tr; } });
}
function refreshPoses() { applyStep(sceneStep, true); }

function tickAnims(now) {
  Object.values(PARTS).forEach(rec => {
    const a = rec.anim; if (!a) return;
    const t = a.dur ? Math.max(0, Math.min(1, (now - a.t0) / a.dur)) : 1;
    if (now < a.t0) return;
    const e = a.kind === 'move' ? easeIO(t) : easeOut(t);
    if (a.from && a.to) { rec.group.position.lerpVectors(a.from.p, a.to.p, e); rec.group.quaternion.slerpQuaternions(a.from.q, a.to.q, e); }
    setPartOpacity(rec, a.o0 + (a.o1 - a.o0) * e);
    if (rec.ports) { rebuildLeads(rec); }
    if (t >= 1) { rec.anim = null; if (a.kind === 'out') { rec.group.visible = false; if (rec.leads) rec.leads.visible = false; } }
  });
  Object.values(WIREREC).forEach(w => {
    const a = w.anim; if (!a || now < a.t0) return;
    const t = Math.min(1, (now - a.t0) / a.dur);
    const tube = w.group.userData.tube; const cnt = tube.geometry.index.count;
    tube.geometry.setDrawRange(0, Math.floor(cnt * easeOut(t) / 6) * 6);
    if (t > 0.05) w.group.children.forEach(c => { c.visible = true; });
    if (t >= 1) { tube.geometry.setDrawRange(0, Infinity); w.anim = null; }
  });
}

/* =========================== CAMERA =========================== */
let camTween = null;
function flyTo(pos, target) {
  if (reduceMotion) { camera.position.copy(pos); controls.target.copy(target); return; }
  camTween = { p0: camera.position.clone(), t0c: controls.target.clone(), p1: pos, t1: target, s: performance.now(), d: 900 };
}
function boxOfRefs(refs, s) {
  const b = new THREE.Box3();
  refs.forEach(ref => {
    const rec = PARTS[ref];
    if (rec) {
      const ps = poseOf(rec, s);
      const mtx = new THREE.Matrix4().compose(ps.p, ps.q, V(1, 1, 1));
      const lb = rec.localBox.clone();
      if (!lb.isEmpty()) b.union(lb.applyMatrix4(mtx));
    } else if (WIREREC[ref]) { WIREREC[ref].group.visible ? b.expandByObject(WIREREC[ref].group) : b.union(new THREE.Box3().setFromPoints([V(...holeXYZ(WIREREC[ref].from)), V(...holeXYZ(WIREREC[ref].to))])); }
    else if (/^[a-jNF]/.test(ref)) { try { b.expandByPoint(V(...holeXYZ(ref))); } catch (e) { /* not a hole */ } }
  });
  return b;
}
function frameBox(b, dir = [0.3, 0.85, 1], minR = 20) {
  if (b.isEmpty()) return;
  const c = b.getCenter(V()), sz = b.getSize(V());
  const rad = Math.max(sz.length() * 0.5, minR);
  const fov = camera.fov * Math.PI / 180;
  let dist = rad / Math.sin(fov / 2); if (camera.aspect < 1) dist /= Math.max(camera.aspect, 0.5);
  dist *= 1.45;
  flyTo(c.clone().add(V(...dir).normalize().multiplyScalar(dist)), c);
}
function frameRefs(refs, dir, s, minR) { frameBox(boxOfRefs(refs, s ?? sceneStep), dir, minR); }

/* =========================== RESIZE =========================== */
function resize() {
  const w = vp.clientWidth, h = vp.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
  labelRenderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(vp);
resize();
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();
renderer.setScissorTest(false);
resize();
camera.position.set(150, 260, 380); controls.target.set(20, 10, 0);
