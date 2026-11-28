/**
 * Demo stream: keeps the SIMULATED demo households moving so the dashboard, 3D twin and Models scorecard show
 * live behaviour before the real rig exists. Runs on a cron trigger (wrangler.toml) and from POST /api/admin/demo-tick.
 *
 * It only touches cartridges with is_simulated = 1 in households with is_demo = 1. Every value it writes is
 * generated: a logistic breakthrough curve, a rising pressure drop and sensor noise, with parameters drawn
 * per cartridge from its id. Nothing here is a measurement and nothing here may be reported as a result.
 */
export interface DemoEnv { DB: D1Database }

const STRAY = 40;
const nowIso = () => new Date().toISOString();

// deterministic per-cartridge random numbers
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rngFrom(seed: number) { let a = seed || 1; return () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return ((a >>> 0) % 1_000_000) / 1_000_000; }; }
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());
const logistic = (x: number) => 1 / (1 + Math.exp(-Math.max(-60, Math.min(60, x))));
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const normCdf = (z: number) => 0.5 * (1 + Math.tanh(0.7978845608 * (z + 0.044715 * z * z * z)));

type Params = { level: number; eta0: number; etaEnd: number; v50: number; w: number; dp0: number; growth: number; flow0: number; bypassAt: number | null };
function params(id: string, rated: number): Params {
  const r = rngFrom(hash(id));
  const u = (a: number, b: number) => a + (b - a) * r();
  const p: Params = {
    level: 0, eta0: u(0.95, 0.985), etaEnd: u(0.35, 0.6), v50: rated * u(1.02, 1.32), w: rated * u(0.05, 0.1),
    dp0: u(4, 14), growth: u(0.0018, 0.0042), flow0: u(1.8, 2.0), bypassAt: null,
  };
  p.level = r();   // where this cartridge's incoming water sits in its usual range
  if (r() < 0.15) p.bypassAt = rated * u(0.35, 0.65);   // some cartridges get a caused bypass failure
  return p;
}
const etaAt = (p: Params, L: number) => p.eta0 - (p.eta0 - p.etaEnd) * logistic((L - p.v50) / p.w);
const dpAt = (p: Params, L: number) => p.dp0 * (1 + p.growth * L);
/** liters where the smooth curve crosses 85% removal */
function failAt(p: Params) { const q = (p.eta0 - 0.85) / (p.eta0 - p.etaEnd); return q <= 0 ? 0 : q >= 1 ? Infinity : p.v50 + p.w * Math.log(q / (1 - q)); }

type Last = { liters: number; before: number; after: number; p1: number; p2: number; flow: number; temp: number };

function makePair(cid: string, p: Params, L: number, prev: Last | null, bench: boolean, ts: Date, r: () => number) {
  // incoming water: a steady level per cartridge (bench water carries a kaolin dose), never a random walk
  const target = bench ? 560 + 120 * p.level : 150 + 80 * p.level;
  const base = prev && prev.before > STRAY + 40 ? 0.75 * target + 0.25 * prev.before : target;
  const before = Math.max(STRAY + 40, base * Math.exp(0.08 * gauss(r)) * (r() < 0.02 ? 1.6 : 1));   // occasional spike
  const bypassed = p.bypassAt != null && L >= p.bypassAt;
  // continue smoothly from the cartridge's own history: start from where it was, drift toward the curve
  let eta = etaAt(p, L);
  if (prev && prev.before > STRAY) {
    const was = clamp(1 - (prev.after - STRAY) / Math.max(1, prev.before - STRAY), 0, 1);
    const offset = (was - etaAt(p, prev.liters)) * 0.6;
    if (!(p.bypassAt != null && prev.liters >= p.bypassAt)) eta = clamp(eta + offset, 0.05, 0.995);
  }
  if (bypassed) eta = eta * 0.55;
  const after = Math.max(STRAY - 3, STRAY + (before - STRAY) * (1 - eta) * Math.exp(0.08 * gauss(r)) + 1.2 * gauss(r));
  const dpPrev = prev ? prev.p1 - prev.p2 : null;
  let dp = (dpPrev != null && dpPrev > 0 ? dpPrev * dpAt(p, L) / dpAt(p, prev!.liters) : dpAt(p, L)) * (1 + 0.025 * gauss(r));
  if (bypassed && !(prev && p.bypassAt != null && prev.liters >= p.bypassAt)) dp *= 0.6;
  dp = clamp(dp, 0.5, 45);
  const p1 = 52 + 1.2 * gauss(r);
  const p2 = p1 - dp;
  const flow = (prev?.flow ?? p.flow0) * Math.sqrt(Math.max(0.05, (55 - dp) / Math.max(1, 55 - (dpPrev ?? p.dp0)))) * (1 + 0.008 * gauss(r));
  const temp = (prev?.temp ?? 21 + 0.8 * gauss(r)) + 0.1 * gauss(r);
  const common = (side: "before" | "after", scatter: number, t: Date) => ({
    cartridge_id: cid, ts: t.toISOString(), side, liters: Math.round(L * 100) / 100,
    ir_trans: Math.round(21000 * Math.exp(-0.003 * (scatter - STRAY) / 400) + 3 * gauss(r)),
    ir_scatter: Math.round(scatter), ir_ref: Math.round(15000 * (1 - 0.005 * (temp - 22)) + 3 * gauss(r)),
    scatter_rsd: Math.round((0.015 + 0.02 * r() + (scatter > 300 ? 0.02 : 0)) * 10000) / 10000,
    p1: Math.round(p1 * 100) / 100, p2: Math.round(p2 * 100) / 100, flow: Math.round(flow * 1000) / 1000,
    temp: Math.round(temp * 16) / 16, extra: JSON.stringify({ demo_stream: true }),
  });
  const rows = [common("before", before, ts), common("after", after, new Date(ts.getTime() + 20_000))];
  return { rows, last: { liters: L, before, after, p1, p2, flow, temp } as Last, removal: 1 - (after - STRAY) / Math.max(1, before - STRAY), bypassed };
}

function prediction(cid: string, p: Params, L: number, rated: number, removal: number, ts: Date, r: () => number) {
  const truth = Math.max(0, (p.bypassAt != null && p.bypassAt > L ? Math.min(failAt(p), p.bypassAt + 15) : failAt(p)) - L);
  const life = clamp(L / Math.max(1, failAt(p)), 0, 1);
  const s = 0.28 - 0.18 * life;                         // the band narrows as the cartridge ages
  const est = Math.max(0, truth * (1 + s * 0.8 * gauss(r)) + 8 * gauss(r));
  const half = 1.645 * s * Math.max(truth, 30) * 1.05;
  return {
    cartridge_id: cid, ts: ts.toISOString(), model: "Ensemble (demo stream)", model_version: "demo",
    liters_used: Math.round(L * 10) / 10, liters_left: Math.round(est * 10) / 10,
    band_lo: Math.round(Math.max(0, est - half) * 10) / 10, band_hi: Math.round((est + half) * 10) / 10,
    p_fail_next_50l: Math.round(normCdf((50 - est) / Math.max(5, half / 1.645)) * 1000) / 1000,
    current_removal: Math.round(removal * 10000) / 10000, n_train: null, n_train_failed: null,
  };
}

async function insert(env: DemoEnv, readings: any[], preds: any[], events: any[]) {
  const st: D1PreparedStatement[] = [];
  if (readings.length) st.push(env.DB.prepare(`
    INSERT OR IGNORE INTO readings (cartridge_id, ts, side, liters, ir_trans, ir_scatter, ir_ref, scatter_rsd, p1, p2, flow, temp, extra)
    SELECT json_extract(value,'$.cartridge_id'), json_extract(value,'$.ts'), json_extract(value,'$.side'), json_extract(value,'$.liters'),
      json_extract(value,'$.ir_trans'), json_extract(value,'$.ir_scatter'), json_extract(value,'$.ir_ref'), json_extract(value,'$.scatter_rsd'),
      json_extract(value,'$.p1'), json_extract(value,'$.p2'), json_extract(value,'$.flow'), json_extract(value,'$.temp'), json_extract(value,'$.extra')
    FROM json_each(?)`).bind(JSON.stringify(readings)));
  if (preds.length) st.push(env.DB.prepare(`
    INSERT INTO predictions (cartridge_id, ts, model, model_version, liters_used, liters_left, band_lo, band_hi, p_fail_next_50l, current_removal, n_train, n_train_failed)
    SELECT json_extract(value,'$.cartridge_id'), json_extract(value,'$.ts'), json_extract(value,'$.model'), json_extract(value,'$.model_version'),
      json_extract(value,'$.liters_used'), json_extract(value,'$.liters_left'), json_extract(value,'$.band_lo'), json_extract(value,'$.band_hi'),
      json_extract(value,'$.p_fail_next_50l'), json_extract(value,'$.current_removal'), json_extract(value,'$.n_train'), json_extract(value,'$.n_train_failed')
    FROM json_each(?)`).bind(JSON.stringify(preds)));
  if (events.length) st.push(env.DB.prepare(`
    INSERT INTO events (cartridge_id, ts, type, detail)
    SELECT json_extract(value,'$.cartridge_id'), json_extract(value,'$.ts'), json_extract(value,'$.type'), json_extract(value,'$.detail')
    FROM json_each(?)`).bind(JSON.stringify(events)));
  if (st.length) await env.DB.batch(st);
}

/** One tick: every simulated demo device gets one new cycle (households skip some ticks, like real use). */
export async function demoTick(env: DemoEnv, opts: { force?: boolean } = {}) {
  const devices = (await env.DB.prepare(`
    SELECT d.id, d.label, h.name FROM devices d JOIN households h ON h.id = d.household_id
    WHERE h.is_demo = 1 AND d.firmware LIKE 'sim%'`).all<{ id: string; label: string; name: string }>()).results;
  const now = new Date(), r = rngFrom(hash(nowIso()));
  const readings: any[] = [], preds: any[] = [], events: any[] = [], updates: D1PreparedStatement[] = [];
  let cycles = 0, installed = 0, finished = 0;

  for (const d of devices) {
    const bench = /BENCH/i.test(d.label);
    if (!bench && !opts.force && r() < 0.4) continue;   // households do not run water every 5 minutes
    let c = await env.DB.prepare("SELECT id, rated_l FROM cartridges WHERE device_id = ? AND status = 'active' AND is_simulated = 1 ORDER BY installed_at DESC LIMIT 1")
      .bind(d.id).first<{ id: string; rated_l: number }>();

    if (!c) {   // install a fresh simulated cartridge, with a short backlog so it has a history straight away
      const id = crypto.randomUUID(), rated = 380;
      await env.DB.batch([
        env.DB.prepare("INSERT INTO cartridges (id, device_id, model, rated_l, installed_at, is_simulated, notes) VALUES (?, ?, ?, ?, ?, 1, ?)")
          .bind(id, d.id, "Faucet carbon block (sim)", rated, now.toISOString(), "demo stream"),
      ]);
      events.push({ cartridge_id: id, ts: now.toISOString(), type: "install", detail: JSON.stringify({ what: "cartridge installed (demo stream)" }) });
      c = { id, rated_l: rated }; installed++;
      const p = params(id, rated);
      const back = Math.floor(r() * (bench ? 12 : 30));
      let L = 0, prev: Last | null = null;
      for (let k = back; k > 0; k--) {
        L += bench ? 7 + 3 * r() : 5 + 3 * r();
        const t = new Date(now.getTime() - k * (bench ? 600_000 : 4 * 3600_000));
        const g = makePair(id, p, L, prev, bench, t, r); readings.push(...g.rows); prev = g.last;
        if (k % 2 === 0) preds.push(prediction(id, p, L, rated, g.removal, t, r));
      }
      continue;
    }

    const p = params(c.id, c.rated_l);
    // the newest cycles by liters (liters only go up, so this works however fast the ticks come)
    const lastRows = (await env.DB.prepare(`SELECT side, liters, ir_scatter, p1, p2, flow, temp FROM readings
        WHERE cartridge_id = ? AND liters >= (SELECT MAX(liters) FROM readings WHERE cartridge_id = ?) - 25 ORDER BY liters DESC, side`)
      .bind(c.id, c.id).all<any>()).results;
    const la = lastRows.find((x) => x.side === "after"), lb = la && lastRows.find((x) => x.side === "before" && x.liters === la.liters);
    const prev: Last | null = lb && la ? { liters: la.liters, before: lb.ir_scatter, after: la.ir_scatter, p1: la.p1, p2: la.p2, flow: la.flow, temp: la.temp } : null;
    const L = (prev?.liters ?? 0) + (bench ? 7 + 3 * r() : 5 + 3 * r());
    const g = makePair(c.id, p, L, prev, bench, now, r);
    readings.push(...g.rows); cycles++;
    preds.push(prediction(c.id, p, L, c.rated_l, g.removal, now, r));

    // caused failure, logged at the liter it happened (as a person would in the Data Hub)
    if (p.bypassAt != null && prev && prev.liters < p.bypassAt && L >= p.bypassAt)
      events.push({ cartridge_id: c.id, ts: now.toISOString(), type: "caused_failure", detail: JSON.stringify({ what: "bypass valve opened", liters: Math.round(p.bypassAt * 10) / 10 }) });

    // alarm and end of life, from the smoothed removal of the last cycles
    const recent = [g.removal];
    const pairs = lastRows.filter((x) => x.side === "after").slice(0, 2).map((a) => {
      const b = lastRows.find((x) => x.side === "before" && x.liters === a.liters); return b ? 1 - (a.ir_scatter - STRAY) / Math.max(1, b.ir_scatter - STRAY) : null;
    }).filter((x): x is number => x != null);
    recent.push(...pairs);
    const smooth = recent.reduce((s, x) => s + x, 0) / recent.length;
    const alerted = await env.DB.prepare("SELECT detail FROM events WHERE cartridge_id = ? AND type = 'alert' ORDER BY ts LIMIT 1").bind(c.id).first<{ detail: string }>();
    if (!alerted && smooth < 0.85)
      events.push({ cartridge_id: c.id, ts: now.toISOString(), type: "alert", detail: JSON.stringify({ detector: "BOCPD (demo stream)", liters: Math.round(L * 10) / 10, removal: Math.round(smooth * 1000) / 1000 }) });
    const failL = alerted ? Number(JSON.parse(alerted.detail).liters) : smooth < 0.85 ? L : null;
    if ((failL != null && (smooth < 0.72 || L > failL + 45)) || L > 1.45 * c.rated_l) {
      updates.push(env.DB.prepare("UPDATE cartridges SET status = 'failed', removed_at = ?, failed_at_l = ? WHERE id = ?").bind(now.toISOString(), failL ?? L, c.id));
      events.push({ cartridge_id: c.id, ts: new Date(now.getTime() + 30_000).toISOString(), type: "remove", detail: JSON.stringify({ what: "cartridge replaced (demo stream)", liters: Math.round(L * 10) / 10 }) });
      finished++;
    }
    updates.push(env.DB.prepare("UPDATE devices SET last_seen = ? WHERE id = ?").bind(now.toISOString(), d.id));
  }
  // write in small batches (D1 statements have a size limit)
  for (let i = 0; i < Math.max(readings.length, preds.length); i += 200) await insert(env, readings.slice(i, i + 200), preds.slice(i, i + 200), i === 0 ? events : []);
  if (!readings.length && events.length) await insert(env, [], [], events);
  if (updates.length) await env.DB.batch(updates);
  return { devices: devices.length, cycles, installed, finished, readings: readings.length, predictions: preds.length, events: events.length };
}
