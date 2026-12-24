/**
 * Filter monitor API: one Cloudflare Worker in front of the D1 database.
 *
 * Who can do what
 *   anyone           read demo households (is_demo = 1)
 *   household code   read that household; add notes / caused-failure marks   header: x-access-code
 *   device key       post readings for that device's cartridges             headers: x-device-id, x-device-key
 *   admin key        set up households, devices, cartridges; post predictions and alerts; export data
 *                    header: Authorization: Bearer <ADMIN_KEY>   (a Worker secret, never in the dashboard)
 * Only SHA-256 hashes of codes and keys are stored.
 *
 * The dashboard (dashboard/dist) is served as static files by Cloudflare; anything that is not a file comes here.
 *
 * Routes (JSON unless noted)
 *   GET  /api/health
 *   GET  /api/households                         demo households + the one matching x-access-code
 *   GET  /api/households/:id                     devices, cartridges with latest reading and prediction
 *   GET  /api/households/:id/updates?since=ISO   new readings, events, predictions since a time (poll every 10 s)
 *   GET  /api/cartridges/:id/readings?since=ISO&limit=N
 *   GET  /api/cartridges/:id/events
 *   GET  /api/cartridges/:id/predictions
 *   POST /api/cartridges/:id/events              {type: "note"|"caused_failure", detail: {...}}
 *   POST /api/ingest                             one reading or a list (device key)
 *   POST /api/admin/households                   {name, is_demo?}            -> {id, access_code}
 *   POST /api/admin/households/:id/code          new access code             -> {access_code}
 *   POST /api/admin/devices                      {household_id, label, firmware?} -> {id, device_key}
 *   POST /api/admin/devices/:id/key              new device key              -> {device_key}
 *   POST /api/admin/cartridges                   {device_id, model, rated_l?, installed_at?, notes?} -> {id}
 *   PATCH /api/admin/cartridges/:id              {status?, removed_at?, failed_at_l?, notes?}
 *   POST /api/admin/predictions                  list of predictions (from the model runner)
 *   POST /api/admin/events                       list of events (for example server-side alarms)
 *   GET  /api/admin/cartridges.json              every cartridge with status and failure liters
 *   GET  /api/admin/readings.csv?since=ISO       all readings as CSV, for the model runner
 *   GET  /api/admin/tree                         every household, device and cartridge (Data Hub)
 *   POST /api/admin/readings                     readings typed or uploaded in the Data Hub (no device key)
 *   DELETE /api/admin/events/:id                 remove a mistaken event
 *   POST /api/admin/model-scores                 {table, run, note?, rows: [...]} a benchmark table
 *   GET  /api/admin/model-scores                 list of uploads;  DELETE /api/admin/model-scores/:id
 *   GET  /api/models/scores                      newest upload of each benchmark table (public)
 *   POST /api/admin/demo-tick                    run the demo stream once now (it also runs every 5 minutes)
 *   GET  /api/models/scorecard                   predictions vs truth on cartridges that failed by aging (no caused
 *                                                failure), made before the failure point (readable households)
 */

import { demoTick } from "./demo";

export interface Env {
  DB: D1Database;
  ADMIN_KEY: string;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-access-code, x-device-id, x-device-key",
  "Access-Control-Max-Age": "86400",
};
const MAX_BATCH = 500;
const READING_FIELDS = ["ir_trans", "ir_scatter", "ir_ref", "scatter_rsd", "p1", "p2", "flow", "temp"];

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json", ...CORS, ...extra },
  });
}

async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameHash(a: string | null | undefined, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function newSecret(bytes = 24): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function newAccessCode(): string {
  // 10 characters without look-alikes (no 0/O, 1/l/I), easy to type on a phone
  const abc = "23456789abcdefghjkmnpqrstuvwxyz";
  const a = new Uint8Array(10);
  crypto.getRandomValues(a);
  return [...a].map((b) => abc[b % abc.length]).join("");
}

const nowIso = () => new Date().toISOString();
const isIso = (s: unknown) => typeof s === "string" && !isNaN(Date.parse(s));
const isId = (s: unknown) => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);

async function body(req: Request): Promise<any> {
  try { return await req.json(); } catch { throw new HttpError(400, "body must be JSON"); }
}

// ------------------------------------------------------------------ access checks
async function readableHouseholds(env: Env, req: Request): Promise<Set<string>> {
  const code = req.headers.get("x-access-code");
  const ids = new Set<string>();
  const demo = await env.DB.prepare("SELECT id FROM households WHERE is_demo = 1").all<{ id: string }>();
  demo.results.forEach((r) => ids.add(r.id));
  if (code && code.length >= 6) {
    const h = await env.DB.prepare("SELECT id FROM households WHERE access_code_hash = ?")
      .bind(await sha256(code.trim().toLowerCase())).first<{ id: string }>();
    if (h) ids.add(h.id);
  }
  return ids;
}

async function householdOfCartridge(env: Env, cid: string): Promise<string | null> {
  const r = await env.DB.prepare(
    "SELECT d.household_id AS h FROM cartridges c JOIN devices d ON d.id = c.device_id WHERE c.id = ?",
  ).bind(cid).first<{ h: string }>();
  return r?.h ?? null;
}

async function requireRead(env: Env, req: Request, hid: string | null) {
  if (!hid) throw new HttpError(404, "not found");
  const ok = await readableHouseholds(env, req);
  if (!ok.has(hid)) throw new HttpError(404, "not found");   // same answer as missing: no probing
}

async function requireCode(env: Env, req: Request, hid: string | null) {
  const code = req.headers.get("x-access-code");
  if (!hid || !code) throw new HttpError(403, "access code needed");
  const h = await env.DB.prepare("SELECT access_code_hash FROM households WHERE id = ?").bind(hid)
    .first<{ access_code_hash: string | null }>();
  if (!h || !sameHash(h.access_code_hash, await sha256(code.trim().toLowerCase()))) {
    throw new HttpError(403, "wrong access code");
  }
}

function requireAdmin(env: Env, req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 24) throw new HttpError(500, "ADMIN_KEY secret is not set");
  if (!sameHash(env.ADMIN_KEY, key)) throw new HttpError(401, "admin key needed");
}

// ------------------------------------------------------------------ handlers
async function listHouseholds(env: Env, req: Request) {
  const ids = [...(await readableHouseholds(env, req))];
  if (!ids.length) return json([]);
  const q = `SELECT id, name, is_demo FROM households WHERE id IN (${ids.map(() => "?").join(",")}) ORDER BY is_demo, name`;
  return json((await env.DB.prepare(q).bind(...ids).all()).results);
}

async function householdDetail(env: Env, req: Request, hid: string) {
  await requireRead(env, req, hid);
  const [h, devices, carts] = await env.DB.batch([
    env.DB.prepare("SELECT id, name, is_demo, created_at FROM households WHERE id = ?").bind(hid),
    env.DB.prepare("SELECT id, label, firmware, last_seen, created_at FROM devices WHERE household_id = ? ORDER BY label").bind(hid),
    env.DB.prepare(`
      SELECT c.*,
        (SELECT json_object('ts', r.ts, 'liters', r.liters, 'ir_scatter', r.ir_scatter, 'p1', r.p1, 'p2', r.p2,
                            'flow', r.flow, 'temp', r.temp)
           FROM readings r WHERE r.cartridge_id = c.id ORDER BY r.ts DESC LIMIT 1) AS last_reading,
        (SELECT json_object('ts', p.ts, 'model', p.model, 'liters_used', p.liters_used, 'liters_left', p.liters_left,
                            'band_lo', p.band_lo, 'band_hi', p.band_hi, 'p_fail_next_50l', p.p_fail_next_50l,
                            'current_removal', p.current_removal)
           FROM predictions p WHERE p.cartridge_id = c.id ORDER BY p.ts DESC LIMIT 1) AS latest_prediction,
        (SELECT COUNT(*) FROM events e WHERE e.cartridge_id = c.id AND e.type = 'alert') AS alert_count
      FROM cartridges c JOIN devices d ON d.id = c.device_id
      WHERE d.household_id = ? ORDER BY c.installed_at`).bind(hid),
  ]);
  const parse = (s: unknown) => (typeof s === "string" ? JSON.parse(s) : s ?? null);
  return json({
    household: h.results[0],
    devices: devices.results,
    cartridges: carts.results.map((c: any) => ({
      ...c, last_reading: parse(c.last_reading), latest_prediction: parse(c.latest_prediction),
    })),
    server_time: nowIso(),
  });
}

async function householdUpdates(env: Env, req: Request, hid: string, url: URL) {
  await requireRead(env, req, hid);
  const since = url.searchParams.get("since");
  if (!isIso(since)) throw new HttpError(400, "since must be an ISO time");
  const sub = "SELECT c.id FROM cartridges c JOIN devices d ON d.id = c.device_id WHERE d.household_id = ?";
  const now = nowIso();
  // The + stops SQLite searching by cartridge, which re-reads the household's whole history on every poll.
  // It then searches by created_at and reads only rows newer than `since` (D1 bills per row read).
  const [r, e, p] = await env.DB.batch([
    env.DB.prepare(`SELECT * FROM readings WHERE +cartridge_id IN (${sub}) AND created_at > ? ORDER BY ts LIMIT 2000`).bind(hid, since),
    env.DB.prepare(`SELECT * FROM events WHERE +cartridge_id IN (${sub}) AND created_at > ? ORDER BY ts LIMIT 500`).bind(hid, since),
    env.DB.prepare(`SELECT * FROM predictions WHERE +cartridge_id IN (${sub}) AND created_at > ? ORDER BY ts LIMIT 500`).bind(hid, since),
  ]);
  return json({ server_time: now, readings: r.results, events: e.results, predictions: p.results });
}

async function cartridgeList(env: Env, req: Request, cid: string, what: string, url: URL) {
  await requireRead(env, req, await householdOfCartridge(env, cid));
  if (what === "readings") {
    const since = url.searchParams.get("since");
    const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "2000") || 2000, 1), 5000);
    const st = isIso(since)
      ? env.DB.prepare("SELECT * FROM readings WHERE cartridge_id = ? AND ts > ? ORDER BY ts LIMIT ?").bind(cid, since, limit)
      : env.DB.prepare("SELECT * FROM readings WHERE cartridge_id = ? ORDER BY ts LIMIT ?").bind(cid, limit);
    return json((await st.all()).results);
  }
  const table = what === "events" ? "events" : "predictions";
  return json((await env.DB.prepare(`SELECT * FROM ${table} WHERE cartridge_id = ? ORDER BY ts`).bind(cid).all()).results);
}

async function addEvent(env: Env, req: Request, cid: string) {
  await requireCode(env, req, await householdOfCartridge(env, cid));
  const b = await body(req);
  if (b.type !== "note" && b.type !== "caused_failure") throw new HttpError(400, "type must be note or caused_failure");
  const detail = JSON.stringify(b.detail ?? {});
  if (detail.length > 2000) throw new HttpError(400, "detail too long");
  await env.DB.prepare("INSERT INTO events (cartridge_id, ts, type, detail) VALUES (?, ?, ?, ?)")
    .bind(cid, isIso(b.ts) ? b.ts : nowIso(), b.type, detail).run();
  return json({ ok: true });
}

async function ingest(env: Env, req: Request) {
  const did = req.headers.get("x-device-id") ?? "";
  const key = req.headers.get("x-device-key") ?? "";
  if (!isId(did) || key.length < 32) throw new HttpError(401, "missing device credentials");
  const dev = await env.DB.prepare("SELECT key_hash FROM devices WHERE id = ?").bind(did).first<{ key_hash: string | null }>();
  if (!dev || !sameHash(dev.key_hash, await sha256(key))) throw new HttpError(401, "bad device credentials");

  const b = await body(req);
  const mine = new Set((await env.DB.prepare("SELECT id FROM cartridges WHERE device_id = ?").bind(did)
    .all<{ id: string }>()).results.map((r) => r.id));
  const res = await insertReadings(env, Array.isArray(b) ? b : [b], mine, "is not on this device");
  await env.DB.prepare("UPDATE devices SET last_seen = ? WHERE id = ?").bind(nowIso(), did).run();
  return json({ ok: true, ...res });
}

/** Validates and stores readings in one statement. `allowed` limits which cartridges may be written. */
async function insertReadings(env: Env, rows: any[], allowed: Set<string>, why: string) {
  if (rows.length < 1 || rows.length > MAX_BATCH) throw new HttpError(400, `send 1 to ${MAX_BATCH} readings`);
  const clean = rows.map((r, i) => {
    if (!allowed.has(r.cartridge_id)) throw new HttpError(403, `row ${i + 1}: cartridge ${r.cartridge_id} ${why}`);
    if (r.side !== "before" && r.side !== "after") throw new HttpError(400, `row ${i + 1}: side must be before or after`);
    if (typeof r.liters !== "number" || !isIso(r.ts)) throw new HttpError(400, `row ${i + 1}: needs ts and liters`);
    const o: any = { cartridge_id: r.cartridge_id, ts: new Date(r.ts).toISOString(), side: r.side, liters: r.liters };
    for (const f of READING_FIELDS) o[f] = typeof r[f] === "number" ? r[f] : null;
    o.extra = JSON.stringify(r.extra && typeof r.extra === "object" ? r.extra : {});
    return o;
  });
  // one statement for the whole batch (D1 free plan allows 50 queries per request)
  const res = await env.DB.prepare(`
    INSERT OR IGNORE INTO readings (cartridge_id, ts, side, liters, ir_trans, ir_scatter, ir_ref, scatter_rsd,
                                    p1, p2, flow, temp, extra)
    SELECT json_extract(value,'$.cartridge_id'), json_extract(value,'$.ts'), json_extract(value,'$.side'),
           json_extract(value,'$.liters'), json_extract(value,'$.ir_trans'), json_extract(value,'$.ir_scatter'),
           json_extract(value,'$.ir_ref'), json_extract(value,'$.scatter_rsd'), json_extract(value,'$.p1'),
           json_extract(value,'$.p2'), json_extract(value,'$.flow'), json_extract(value,'$.temp'),
           json_extract(value,'$.extra')
    FROM json_each(?)`).bind(JSON.stringify(clean)).run();
  return { received: clean.length, inserted: res.meta.changes };
}

const SCORE_TABLES = ["liters_left_real", "liters_left_sim", "detect", "diagnose", "sensor_importance"];

/** Newest upload of each model-score table, for the Models page (public: these are method benchmarks). */
async function modelScores(env: Env) {
  const r = await env.DB.prepare(`
    SELECT m.id, m.tbl, m.run, m.note, m.rows, m.created_at FROM model_scores m
    WHERE m.id = (SELECT id FROM model_scores x WHERE x.tbl = m.tbl ORDER BY x.created_at DESC, x.id DESC LIMIT 1)`).all<any>();
  const latest = await env.DB.prepare("SELECT MAX(created_at) AS t FROM model_scores").first<{ t: string | null }>();
  const tables: Record<string, unknown> = {};
  for (const x of r.results) tables[x.tbl] = { id: x.id, run: x.run, note: x.note, created_at: x.created_at, rows: JSON.parse(x.rows) };
  return json({ tables, updated: latest?.t ?? null, server_time: nowIso() });
}

/** How the liters-left predictions did on finished cartridges (readable households only). */
async function liveScorecard(env: Env, req: Request) {
  const ids = [...(await readableHouseholds(env, req))];
  if (!ids.length) return json({ points: [], server_time: nowIso() });
  const r = await env.DB.prepare(`
    SELECT p.cartridge_id, p.model, p.liters_used, p.liters_left, p.band_lo, p.band_hi, p.ts,
           c.failed_at_l, c.status, c.is_simulated, c.rated_l, h.name AS household
    FROM predictions p JOIN cartridges c ON c.id = p.cartridge_id JOIN devices d ON d.id = c.device_id
    JOIN households h ON h.id = d.household_id
    WHERE c.failed_at_l IS NOT NULL AND p.liters_left IS NOT NULL AND p.liters_used <= c.failed_at_l
      AND NOT EXISTS (SELECT 1 FROM events e WHERE e.cartridge_id = c.id AND e.type = 'caused_failure')
      AND d.household_id IN (${ids.map(() => "?").join(",")})
    ORDER BY p.cartridge_id, p.liters_used LIMIT 5000`).bind(...ids).all<any>();
  const points = r.results.map((x) => ({ ...x, true_left: Math.max(0, x.failed_at_l - x.liters_used) }));
  return json({ points, server_time: nowIso() });
}

// ------------------------------------------------------------------ admin
async function admin(env: Env, req: Request, parts: string[], url: URL) {
  requireAdmin(env, req);
  const [what, id, sub] = parts;
  const m = req.method;

  if (what === "households" && m === "POST" && !id) {
    const b = await body(req);
    if (!b.name) throw new HttpError(400, "name needed");
    const hid = crypto.randomUUID(), code = newAccessCode();
    await env.DB.prepare("INSERT INTO households (id, name, is_demo, access_code_hash) VALUES (?, ?, ?, ?)")
      .bind(hid, String(b.name), b.is_demo ? 1 : 0, await sha256(code)).run();
    return json({ id: hid, access_code: code, note: "Shown once. Give the code to the household." });
  }
  if (what === "households" && m === "POST" && id && sub === "code") {
    const code = newAccessCode();
    const r = await env.DB.prepare("UPDATE households SET access_code_hash = ? WHERE id = ?").bind(await sha256(code), id).run();
    if (!r.meta.changes) throw new HttpError(404, "no such household");
    return json({ access_code: code, note: "Shown once. The old code stops working." });
  }
  if (what === "devices" && m === "POST" && !id) {
    const b = await body(req);
    if (!isId(b.household_id) || !b.label) throw new HttpError(400, "household_id and label needed");
    const did = crypto.randomUUID(), key = newSecret();
    await env.DB.prepare("INSERT INTO devices (id, household_id, label, firmware, key_hash) VALUES (?, ?, ?, ?, ?)")
      .bind(did, b.household_id, String(b.label), b.firmware ?? null, await sha256(key)).run();
    return json({ id: did, device_key: key, note: "Shown once. Put it in the firmware secrets file." });
  }
  if (what === "devices" && m === "POST" && id && sub === "key") {
    const key = newSecret();
    const r = await env.DB.prepare("UPDATE devices SET key_hash = ? WHERE id = ?").bind(await sha256(key), id).run();
    if (!r.meta.changes) throw new HttpError(404, "no such device");
    return json({ device_key: key, note: "Shown once. The old key stops working." });
  }
  if (what === "cartridges" && m === "POST" && !id) {
    const b = await body(req);
    if (!isId(b.device_id) || !b.model) throw new HttpError(400, "device_id and model needed");
    const cid = crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO cartridges (id, device_id, model, rated_l, installed_at, notes) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(cid, b.device_id, String(b.model), Number(b.rated_l ?? 380), isIso(b.installed_at) ? b.installed_at : nowIso(), b.notes ?? null),
      env.DB.prepare("INSERT INTO events (cartridge_id, ts, type, detail) VALUES (?, ?, 'install', ?)")
        .bind(cid, isIso(b.installed_at) ? b.installed_at : nowIso(), JSON.stringify({ what: "cartridge installed" })),
    ]);
    return json({ id: cid });
  }
  if (what === "cartridges" && m === "PATCH" && id) {
    const b = await body(req);
    const sets: string[] = [], vals: unknown[] = [];
    if (b.status) { sets.push("status = ?"); vals.push(b.status); }
    if (isIso(b.removed_at)) { sets.push("removed_at = ?"); vals.push(b.removed_at); }
    if (typeof b.failed_at_l === "number") { sets.push("failed_at_l = ?"); vals.push(b.failed_at_l); }
    if (typeof b.notes === "string") { sets.push("notes = ?"); vals.push(b.notes); }
    if (!sets.length) throw new HttpError(400, "nothing to change");
    const r = await env.DB.prepare(`UPDATE cartridges SET ${sets.join(", ")} WHERE id = ?`).bind(...vals, id).run();
    if (!r.meta.changes) throw new HttpError(404, "no such cartridge");
    return json({ ok: true });
  }
  if ((what === "predictions" || what === "events") && m === "POST") {
    const b = await body(req);
    const rows: any[] = Array.isArray(b) ? b : [b];
    if (rows.length < 1 || rows.length > MAX_BATCH) throw new HttpError(400, `send 1 to ${MAX_BATCH} rows`);
    if (what === "predictions") {
      const res = await env.DB.prepare(`
        INSERT INTO predictions (cartridge_id, ts, model, model_version, liters_used, liters_left, band_lo, band_hi,
                                 p_fail_next_50l, current_removal, n_train, n_train_failed)
        SELECT json_extract(value,'$.cartridge_id'), coalesce(json_extract(value,'$.ts'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
               json_extract(value,'$.model'), json_extract(value,'$.model_version'), json_extract(value,'$.liters_used'),
               json_extract(value,'$.liters_left'), json_extract(value,'$.band_lo'), json_extract(value,'$.band_hi'),
               json_extract(value,'$.p_fail_next_50l'), json_extract(value,'$.current_removal'),
               json_extract(value,'$.n_train'), json_extract(value,'$.n_train_failed')
        FROM json_each(?)`).bind(JSON.stringify(rows)).run();
      return json({ ok: true, inserted: res.meta.changes });
    }
    const res = await env.DB.prepare(`
      INSERT INTO events (cartridge_id, ts, type, detail)
      SELECT json_extract(value,'$.cartridge_id'), coalesce(json_extract(value,'$.ts'), strftime('%Y-%m-%dT%H:%M:%fZ','now')),
             json_extract(value,'$.type'), coalesce(json(json_extract(value,'$.detail')), '{}')
      FROM json_each(?)`).bind(JSON.stringify(rows)).run();
    return json({ ok: true, inserted: res.meta.changes });
  }
  if (what === "tree" && m === "GET") {
    const [h, d, c] = await env.DB.batch([
      env.DB.prepare("SELECT id, name, is_demo, created_at FROM households ORDER BY is_demo, name"),
      env.DB.prepare("SELECT id, household_id, label, firmware, last_seen FROM devices ORDER BY label"),
      env.DB.prepare(`SELECT c.*, (SELECT MAX(liters) FROM readings r WHERE r.cartridge_id = c.id) AS liters_now,
                        (SELECT COUNT(*) FROM readings r WHERE r.cartridge_id = c.id) AS n_readings
                      FROM cartridges c ORDER BY installed_at`),
    ]);
    return json({ households: h.results, devices: d.results, cartridges: c.results });
  }
  if (what === "readings" && m === "POST") {
    const b = await body(req);
    const all = new Set((await env.DB.prepare("SELECT id FROM cartridges").all<{ id: string }>()).results.map((r) => r.id));
    return json({ ok: true, ...(await insertReadings(env, Array.isArray(b) ? b : [b], all, "does not exist")) });
  }
  if (what === "events" && m === "DELETE" && id) {
    const r = await env.DB.prepare("DELETE FROM events WHERE id = ?").bind(Number(id)).run();
    if (!r.meta.changes) throw new HttpError(404, "no such event");
    return json({ ok: true });
  }
  if (what === "model-scores" && m === "POST") {
    const b = await body(req);
    if (!SCORE_TABLES.includes(b.table)) throw new HttpError(400, `table must be one of ${SCORE_TABLES.join(", ")}`);
    if (!Array.isArray(b.rows) || !b.rows.length || b.rows.length > 2000) throw new HttpError(400, "rows: 1 to 2000 objects");
    const rows = JSON.stringify(b.rows);
    if (rows.length > 900_000) throw new HttpError(400, "too large");
    const r = await env.DB.prepare("INSERT INTO model_scores (tbl, run, note, rows) VALUES (?, ?, ?, ?)")
      .bind(b.table, String(b.run || nowIso().slice(0, 10)), b.note ? String(b.note).slice(0, 500) : null, rows).run();
    return json({ ok: true, id: r.meta.last_row_id });
  }
  if (what === "model-scores" && m === "GET") {
    const r = await env.DB.prepare("SELECT id, tbl, run, note, created_at, json_array_length(rows) AS n FROM model_scores ORDER BY created_at DESC LIMIT 200").all();
    return json(r.results);
  }
  if (what === "model-scores" && m === "DELETE" && id) {
    const r = await env.DB.prepare("DELETE FROM model_scores WHERE id = ?").bind(Number(id)).run();
    if (!r.meta.changes) throw new HttpError(404, "no such upload");
    return json({ ok: true });
  }
  if (what === "check" && m === "GET") return json({ ok: true });
  if (what === "demo-tick" && m === "POST") return json(await demoTick(env, { force: true }));
  if (what === "cartridges" && m === "GET" && id && sub === "events") {
    return json((await env.DB.prepare("SELECT * FROM events WHERE cartridge_id = ? ORDER BY ts").bind(id).all()).results);
  }
  if (what === "cartridges.json" && m === "GET") {
    const rows = await env.DB.prepare(`
      SELECT c.id, c.device_id, d.household_id, c.model, c.rated_l, c.installed_at, c.removed_at, c.status,
             c.failed_at_l, c.is_simulated,
             EXISTS (SELECT 1 FROM events e WHERE e.cartridge_id = c.id AND e.type = 'caused_failure') AS has_caused_failure
      FROM cartridges c JOIN devices d ON d.id = c.device_id
      ORDER BY c.installed_at`).all();
    return json(rows.results);
  }
  if (what === "readings.csv" && m === "GET") {
    const since = url.searchParams.get("since");
    const st = isIso(since)
      ? env.DB.prepare("SELECT * FROM readings WHERE ts > ? ORDER BY cartridge_id, ts").bind(since)
      : env.DB.prepare("SELECT * FROM readings ORDER BY cartridge_id, ts");
    const rows = (await st.all<any>()).results;
    const cols = ["id", "cartridge_id", "ts", "side", "liters", "ir_trans", "ir_scatter", "ir_ref", "scatter_rsd",
      "p1", "p2", "flow", "temp", "extra"];
    const esc = (v: unknown) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
    return new Response(csv, { headers: { "Content-Type": "text/csv", ...CORS } });
  }
  throw new HttpError(404, "unknown admin route");
}

// ------------------------------------------------------------------ router
export default {
  /** cron (wrangler.toml): advance the simulated demo households */
  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(demoTick(env).then((r) => console.log("demo tick", JSON.stringify(r))));
  },
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean);   // ["api", ...]
    try {
      if (p[0] !== "api") throw new HttpError(404, "not found");
      const [, a, b, c] = p;
      if (a === "health") return json({ ok: true, time: nowIso() });
      if (a === "ingest" && req.method === "POST") return await ingest(env, req);
      if (a === "admin") return await admin(env, req, p.slice(2), url);
      if (a === "models" && req.method === "GET" && b === "scores") return await modelScores(env);
      if (a === "models" && req.method === "GET" && b === "scorecard") return await liveScorecard(env, req);
      if (a === "households" && req.method === "GET") {
        if (!b) return await listHouseholds(env, req);
        if (!isId(b)) throw new HttpError(404, "not found");
        if (c === "updates") return await householdUpdates(env, req, b, url);
        if (!c) return await householdDetail(env, req, b);
      }
      if (a === "cartridges" && isId(b)) {
        if (req.method === "GET" && (c === "readings" || c === "events" || c === "predictions")) {
          return await cartridgeList(env, req, b, c, url);
        }
        if (req.method === "POST" && c === "events") return await addEvent(env, req, b);
      }
      throw new HttpError(404, "not found");
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "server error" }, 500);
    }
  },
};
