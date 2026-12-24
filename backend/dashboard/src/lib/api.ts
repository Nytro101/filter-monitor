// Talks to the Worker on the same origin. Read-only: no keys ever live in the dashboard.
export type Household = { id: string; name: string; is_demo: number };
export type Prediction = {
  id?: number; cartridge_id?: string; ts: string; model?: string; liters_used: number; liters_left: number | null;
  band_lo: number | null; band_hi: number | null; p_fail_next_50l: number | null; current_removal: number | null;
  n_train?: number | null; n_train_failed?: number | null;
};
export type Cartridge = {
  id: string; device_id: string; model: string; rated_l: number; installed_at: string; removed_at: string | null;
  status: "active" | "stopped" | "failed" | "removed"; failed_at_l: number | null; is_simulated: number;
  notes: string | null; latest_prediction: Prediction | null; alert_count: number;
};
export type Device = { id: string; label: string; firmware: string | null; last_seen: string | null };
export type Detail = { household: Household; devices: Device[]; cartridges: Cartridge[]; server_time: string };
export type Reading = {
  id?: number; cartridge_id: string; ts: string; side: "before" | "after"; liters: number;
  ir_scatter: number | null; p1: number | null; p2: number | null; flow: number | null; temp: number | null;
};
export type EventRow = { id?: number; cartridge_id: string; ts: string; type: string; detail: string };
export type Updates = { server_time: string; readings: Reading[]; events: EventRow[]; predictions: Prediction[] };

let accessCode = "";
try { accessCode = sessionStorage.getItem("fm_code") ?? ""; } catch { /* storage blocked */ }
export function setAccessCode(c: string) {
  accessCode = c.trim().toLowerCase();
  try { sessionStorage.setItem("fm_code", accessCode); } catch { /* ignore */ }
}

export async function api<T>(path: string): Promise<T> {
  const r = await fetch(path, { headers: accessCode ? { "x-access-code": accessCode } : {} });
  if (!r.ok) {
    let m = String(r.status);
    try { m = (await r.json()).error ?? m; } catch { /* not json */ }
    throw new Error(m);
  }
  return r.json() as Promise<T>;
}

// ---------- derived series
export type Point = { liters: number; removal: number | null; dp: number | null; after: number | null; before: number | null };

/** Stray light on the scatter detector, in counts. Known for simulated cartridges; for real ones it is 0 until
 *  measured with blank readings in v1 (then set it here or per device). */
export const strayFor = (c: { is_simulated: number }) => (c.is_simulated ? 40 : 0);

/** Pair each "before" reading with its "after" reading (same liters):
 *  removal = 1 - (after - stray) / (before - stray), on IR scatter. */
export function pairs(readings: Reading[], stray = 0): Point[] {
  const by = new Map<string, { liters: number; before?: Reading; after?: Reading }>();
  for (const r of readings) {
    const k = r.liters.toFixed(3);
    const o = by.get(k) ?? { liters: r.liters };
    o[r.side] = r;
    by.set(k, o);
  }
  return [...by.values()].filter((o) => o.before && o.after).sort((a, b) => a.liters - b.liters).map((o) => {
    const b = o.before!.ir_scatter, a = o.after!.ir_scatter;
    return {
      liters: o.liters,
      removal: b != null && b - stray > 0 && a != null ? Math.max(0, 1 - (a - stray) / (b - stray)) : null,
      dp: o.after!.p1 != null && o.after!.p2 != null ? o.after!.p1 - o.after!.p2 : null,
      after: a, before: b,
    };
  });
}

export const REMOVAL_LINE = 0.85;
export const WARN_L = 50;
export type Tone = "ok" | "warn" | "bad" | "neutral";

/** Display rule only (not a model output). */
export function statusOf(c: Cartridge, pred: Prediction | null | undefined, measured?: number | null): { label: string; tone: Tone } {
  if (c.status === "failed") return { label: "Failed", tone: "bad" };
  if (c.status !== "active") return { label: "Finished", tone: "neutral" };
  const removal = measured ?? pred?.current_removal ?? null;   // measured value first, so it matches the chart
  if (removal != null && removal < REMOVAL_LINE) return { label: "Replace now", tone: "bad" };
  if (pred && ((pred.liters_left != null && pred.liters_left < WARN_L) || (pred.p_fail_next_50l ?? 0) > 0.5))
    return { label: "Replace soon", tone: "warn" };
  return { label: "Healthy", tone: "ok" };
}

export const fmt = (x: number | null | undefined, d = 0) => (x == null || Number.isNaN(x) ? "–" : Number(x).toFixed(d));
export function parseDetail(s: string): Record<string, unknown> {
  try { return JSON.parse(s) ?? {}; } catch { return {}; }
}
