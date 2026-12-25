import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Detail, type EventRow, type Household, type Prediction, type Reading, type Updates } from "./api";

const POLL_MS = 30_000;       // the demo writes new data every 5 minutes; free Cloudflare plans cap requests per day
const RETRY_MS = 5 * 60_000;  // wait this long before asking again for a history that failed
const AT_ONCE = 2;            // cartridges loaded at the same time (3 requests each)
export type PerCart = { readings: Reading[]; events: EventRow[]; preds: Prediction[] };
export type Live = "connecting" | "live" | "error";

/** Appends the rows not already there (by database id). */
function merge<T extends { id?: number }>(have: T[], more: T[] = []): T[] {
  const ids = new Set(have.map((r) => r.id));
  return [...have, ...more.filter((r) => r.id == null || !ids.has(r.id))];
}

/** Loads one household, plus the history of the cartridges asked for with load(), and keeps them fresh by polling /updates with the server's clock. */
export function useMonitor() {
  const [households, setHouseholds] = useState<Household[]>([]);
  const [hid, setHid] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [data, setData] = useState<Record<string, PerCart>>({});
  const [live, setLive] = useState<Live>("connecting");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const since = useRef<string | null>(null);
  const asked = useRef(new Set<string>());   // cartridges whose history is loaded or loading
  const failed = useRef(new Map<string, number>());   // when each failed load happened

  /** Fetches the history of any of these cartridges not fetched yet (every row read counts against D1's limit). */
  const load = useCallback(async (ids: string[]) => {
    const seen = asked.current;
    const queue = ids.filter((id) => !seen.has(id) && Date.now() - (failed.current.get(id) ?? 0) > RETRY_MS);
    queue.forEach((id) => seen.add(id));
    const next = async (): Promise<void> => {
      const id = queue.shift();
      if (!id || seen !== asked.current) return;
      try {
        const [readings, events, preds] = await Promise.all([
          api<Reading[]>(`/api/cartridges/${id}/readings?limit=5000`),
          api<EventRow[]>(`/api/cartridges/${id}/events`),
          api<Prediction[]>(`/api/cartridges/${id}/predictions`),
        ]);
        if (seen !== asked.current) return;   // the household changed meanwhile
        setData((prev) => ({ ...prev, [id]: {   // keep rows a poll delivered while this was loading
          readings: merge(readings, prev[id]?.readings), events: merge(events, prev[id]?.events), preds: merge(preds, prev[id]?.preds),
        } }));
      } catch {   // stop here: if the server is refusing, asking for the rest makes it worse
        [id, ...queue.splice(0)].forEach((x) => { seen.delete(x); failed.current.set(x, Date.now()); });
        return;
      }
      return next();
    };
    await Promise.all(Array.from({ length: AT_ONCE }, next));
  }, []);

  const loadHouseholds = useCallback(async () => {
    try {
      const hs = await api<Household[]>("/api/households");
      setHouseholds(hs);
      setHid((cur) => (cur && hs.some((h) => h.id === cur) ? cur : hs[0]?.id ?? null));
      setError(null);
    } catch (e) { setError((e as Error).message); setLive("error"); }
  }, []);

  useEffect(() => { loadHouseholds(); }, [loadHouseholds]);

  useEffect(() => {
    if (!hid) return;
    let stop = false, timer: ReturnType<typeof setTimeout>;
    asked.current = new Set();
    since.current = null;
    setData({});
    (async () => {
      try {
        const d = await api<Detail>(`/api/households/${hid}`);
        if (stop) return;
        since.current = d.server_time;
        setDetail(d); setLive("live"); setUpdatedAt(new Date());
      } catch (e) { if (!stop) { setError((e as Error).message); setLive("error"); } }

      const poll = async () => {
        if (stop || !since.current) return;
        if (document.hidden) { timer = setTimeout(poll, POLL_MS); return; }   // nobody is looking
        try {
          const u = await api<Updates>(`/api/households/${hid}/updates?since=${encodeURIComponent(since.current)}`);
          since.current = u.server_time;
          if (u.readings.length || u.events.length || u.predictions.length) {
            setData((prev) => {
              const next = { ...prev };
              // only cartridges we hold; the others get their full history when first asked for
              const touch = (id: string) => (asked.current.has(id) ? (next[id] = { ...(next[id] ?? { readings: [], events: [], preds: [] }) }) : null);
              for (const r of u.readings) { const p = touch(r.cartridge_id); if (p) p.readings = merge(p.readings, [r]); }
              for (const e of u.events) { const p = touch(e.cartridge_id); if (p) p.events = merge(p.events, [e]); }
              for (const x of u.predictions) { const p = touch(x.cartridge_id!); if (p) p.preds = merge(p.preds, [x]); }
              return next;
            });
            setDetail(await api<Detail>(`/api/households/${hid}`));
          }
          setLive("live"); setUpdatedAt(new Date());
        } catch { setLive("error"); }
        if (!stop) timer = setTimeout(poll, POLL_MS);
      };
      timer = setTimeout(poll, POLL_MS);
    })();
    return () => { stop = true; clearTimeout(timer); };
  }, [hid]);

  return { households, hid, setHid, detail, data, load, live, updatedAt, error, reload: loadHouseholds };
}
