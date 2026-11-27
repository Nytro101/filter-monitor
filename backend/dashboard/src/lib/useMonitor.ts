import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Detail, type EventRow, type Household, type Prediction, type Reading, type Updates } from "./api";

const POLL_MS = 10_000;
export type PerCart = { readings: Reading[]; events: EventRow[]; preds: Prediction[] };
export type Live = "connecting" | "live" | "error";

/** Loads one household (all its cartridges) and keeps it fresh by polling /updates with the server's clock. */
export function useMonitor() {
  const [households, setHouseholds] = useState<Household[]>([]);
  const [hid, setHid] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [data, setData] = useState<Record<string, PerCart>>({});
  const [live, setLive] = useState<Live>("connecting");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const since = useRef<string | null>(null);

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
    (async () => {
      try {
        const d = await api<Detail>(`/api/households/${hid}`);
        const all = await Promise.all(d.cartridges.map(async (c) => {
          const [readings, events, preds] = await Promise.all([
            api<Reading[]>(`/api/cartridges/${c.id}/readings?limit=5000`),
            api<EventRow[]>(`/api/cartridges/${c.id}/events`),
            api<Prediction[]>(`/api/cartridges/${c.id}/predictions`),
          ]);
          return [c.id, { readings, events, preds }] as const;
        }));
        if (stop) return;
        since.current = d.server_time;
        setDetail(d); setData(Object.fromEntries(all)); setLive("live"); setUpdatedAt(new Date());
      } catch (e) { if (!stop) { setError((e as Error).message); setLive("error"); } }

      const poll = async () => {
        if (stop || !since.current) return;
        try {
          const u = await api<Updates>(`/api/households/${hid}/updates?since=${encodeURIComponent(since.current)}`);
          since.current = u.server_time;
          if (u.readings.length || u.events.length || u.predictions.length) {
            setData((prev) => {
              const next = { ...prev };
              const touch = (id: string) => (next[id] = { ...(next[id] ?? { readings: [], events: [], preds: [] }) });
              for (const r of u.readings) { const p = touch(r.cartridge_id); p.readings = [...p.readings, r]; }
              for (const e of u.events) { const p = touch(e.cartridge_id); p.events = [...p.events, e]; }
              for (const x of u.predictions) { const p = touch(x.cartridge_id!); p.preds = [...p.preds, x]; }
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

  return { households, hid, setHid, detail, data, live, updatedAt, error, reload: loadHouseholds };
}
