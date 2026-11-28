import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ClipboardList, Copy, Database, FileUp, Flag, FlaskConical, KeyRound, Lock, Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { admin, hasKey, setKey } from "@/lib/admin";
import { parseCsv, typed, type Row } from "@/lib/csv";
import { fmt } from "@/lib/api";
import { cn } from "@/lib/utils";

type Tree = {
  households: { id: string; name: string; is_demo: number }[];
  devices: { id: string; household_id: string; label: string; last_seen: string | null }[];
  cartridges: { id: string; device_id: string; model: string; status: string; rated_l: number; installed_at: string;
    failed_at_l: number | null; is_simulated: number; liters_now: number | null; n_readings: number }[];
};
const SECTIONS = [
  ["setup", "Households and cartridges", Database],
  ["reading", "Log a reading", FlaskConical],
  ["csv", "Upload readings (CSV)", FileUp],
  ["events", "Events and failures", Flag],
  ["models", "Model results", ClipboardList],
] as const;
type Sec = (typeof SECTIONS)[number][0];

// ---------------------------------------------------------------- shared bits
const label = "text-[13px] font-medium";
const selectCls = "border-input h-9 w-full rounded-md border bg-transparent px-2.5 text-sm dark:bg-input/30 [&>option]:bg-popover";
function Field({ name, children, hint }: { name: string; children: React.ReactNode; hint?: string }) {
  return <label className="grid gap-1.5"><span className={label}>{name}</span>{children}{hint && <span className="text-[12px] text-muted-foreground">{hint}</span>}</label>;
}
function useToast() {
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const show = useCallback((t: string, ok = true) => { setMsg({ t, ok }); setTimeout(() => setMsg(null), 5000); }, []);
  const node = (
    <AnimatePresence>{msg && (
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
        className={cn("fixed right-5 bottom-5 z-50 max-w-sm rounded-md border bg-popover px-4 py-3 text-sm shadow-xl", !msg.ok && "border-bad/50")}>
        <span className={cn("mr-2 inline-block size-2", msg.ok ? "bg-ok" : "bg-bad")} />{msg.t}
      </motion.div>)}
    </AnimatePresence>
  );
  return { show, node };
}
function Secret({ title, value, note }: { title: string; value: string; note: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="rounded-md border border-warn/40 bg-warn/5 p-3">
      <div className="text-[13px] font-semibold">{title}</div>
      <div className="mt-1.5 flex items-center gap-2">
        <code className="num flex-1 truncate rounded-sm bg-muted px-2 py-1.5 text-[13px]">{value}</code>
        <Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(value).then(() => setDone(true)).catch(() => {})}>
          {done ? <Check /> : <Copy />}{done ? "Copied" : "Copy"}</Button>
      </div>
      <div className="mt-1.5 text-[12px] text-muted-foreground">{note}</div>
    </div>
  );
}
function cartLabel(t: Tree, id: string) {
  const c = t.cartridges.find((x) => x.id === id); if (!c) return id;
  const d = t.devices.find((x) => x.id === c.device_id), h = t.households.find((x) => x.id === d?.household_id);
  const i = t.cartridges.filter((x) => x.device_id === c.device_id).indexOf(c) + 1;
  return `${h?.name ?? "?"} · ${d?.label ?? "?"} · cartridge ${i} (${c.status})`;
}
function CartSelect({ tree, value, onChange }: { tree: Tree; value: string; onChange: (v: string) => void }) {
  const real = tree.cartridges.filter((c) => !c.is_simulated), demo = tree.cartridges.filter((c) => c.is_simulated);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={selectCls}>
      <option value="">{real.length ? "Choose a cartridge…" : "No real cartridges yet: add one under Households and cartridges"}</option>
      {real.length > 0 && <optgroup label="Your cartridges">{real.map((c) => <option key={c.id} value={c.id}>{cartLabel(tree, c.id)}</option>)}</optgroup>}
      {demo.length > 0 && <optgroup label="Demo data (simulated)">{demo.map((c) => <option key={c.id} value={c.id}>{cartLabel(tree, c.id)}</option>)}</optgroup>}
    </select>
  );
}

// ---------------------------------------------------------------- page
export function DataHub() {
  const [unlocked, setUnlocked] = useState(hasKey());
  const [sec, setSec] = useState<Sec>("setup");
  const [tree, setTree] = useState<Tree | null>(null);
  const toast = useToast();
  const load = useCallback(async () => {
    try { setTree(await admin<Tree>("GET", "tree")); } catch (e) {
      const m = (e as Error).message;
      if (/admin key|401/.test(m)) { setKey(""); setUnlocked(false); }
      toast.show(m, false);
    }
  }, [toast.show]);
  useEffect(() => { if (unlocked) load(); }, [unlocked, load]);

  if (!unlocked) return <Unlock onDone={() => setUnlocked(true)} />;
  return (
    <div className="grid gap-5 lg:grid-cols-[250px_1fr]">
      {toast.node}
      <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:gap-0.5" aria-label="Data hub sections">
        {SECTIONS.map(([k, name, I]) => (
          <button key={k} onClick={() => setSec(k)} className={cn("relative flex shrink-0 items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-[14px] transition-colors",
            sec === k ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}>
            {sec === k && <motion.span layoutId="hubbar" className="absolute top-1.5 bottom-1.5 left-0 hidden w-0.5 bg-primary lg:block" />}
            <I className="size-4" />{name}
          </button>
        ))}
        <div className="mt-auto hidden pt-6 lg:block">
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => { setKey(""); setUnlocked(false); }}><Lock />Lock the hub</Button>
        </div>
      </nav>
      <div className="min-w-0">
        {!tree ? <div className="py-16 text-center text-sm text-muted-foreground">Loading…</div> :
          sec === "setup" ? <Setup tree={tree} reload={load} toast={toast.show} /> :
          sec === "reading" ? <LogReading tree={tree} reload={load} toast={toast.show} /> :
          sec === "csv" ? <CsvUpload tree={tree} reload={load} toast={toast.show} /> :
          sec === "events" ? <Events tree={tree} toast={toast.show} /> :
          <ModelResults toast={toast.show} />}
      </div>
    </div>
  );
}

function Unlock({ onDone }: { onDone: () => void }) {
  const [v, setV] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(""); setKey(v);
    try { await admin("GET", "check"); onDone(); } catch (x) { setKey(""); setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <Card className="mx-auto mt-10 max-w-md">
      <CardHeader><div><CardTitle className="text-lg">Data Hub</CardTitle>
        <CardDescription>Add households and cartridges, log bench readings, upload CSV files, mark failures and update the model results. Changes show up on the live pages within seconds.</CardDescription></div>
        <KeyRound className="size-5 text-primary" /></CardHeader>
      <CardContent className="mt-4">
        <form onSubmit={go} className="grid gap-3">
          <Field name="Admin key" hint="The key you saved when you set up Cloudflare. It stays in this browser tab only and is forgotten when you close it.">
            <Input type="password" value={v} onChange={(e) => setV(e.target.value)} autoComplete="off" autoFocus />
          </Field>
          {err && <div className="text-[13px] text-bad">{err}</div>}
          <Button disabled={!v || busy}>{busy ? "Checking…" : "Unlock"}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

type P = { tree: Tree; reload: () => Promise<void>; toast: (t: string, ok?: boolean) => void };
function Panel({ title, desc, children, aside }: { title: string; desc?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <Card>
      <CardHeader><div><CardTitle className="text-[16px]">{title}</CardTitle>{desc && <CardDescription>{desc}</CardDescription>}</div>{aside}</CardHeader>
      <CardContent className="mt-4">{children}</CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------- setup
function Setup({ tree, reload, toast }: P) {
  const [secret, setSecret] = useState<{ title: string; value: string; note: string }[] | null>(null);
  const [hh, setHh] = useState({ name: "", demo: false });
  const [dev, setDev] = useState({ household_id: "", label: "" });
  const [cart, setCart] = useState({ device_id: "", model: "", rated_l: "380" });
  const [fin, setFin] = useState<{ id: string; status: string; failed_at_l: string } | null>(null);
  const [showDemo, setShowDemo] = useState(false);

  const addHh = async () => {
    try { const r = await admin("POST", "households", { name: hh.name, is_demo: hh.demo });
      setSecret([{ title: `Access code for ${hh.name}`, value: r.access_code, note: "Shown once. Give it to the household; they type it on the dashboard to see their data." }]);
      setHh({ name: "", demo: false }); await reload(); } catch (e) { toast((e as Error).message, false); }
  };
  const addDev = async () => {
    try { const r = await admin("POST", "devices", { household_id: dev.household_id, label: dev.label, firmware: "0.1" });
      setSecret([{ title: "Device ID", value: r.id, note: "Goes in the firmware secrets file as DEVICE_ID." },
        { title: "Device key", value: r.device_key, note: "Shown once. Goes in the secrets file as DEVICE_KEY. Never put it on GitHub." }]);
      setDev({ household_id: "", label: "" }); await reload(); } catch (e) { toast((e as Error).message, false); }
  };
  const addCart = async () => {
    try { const r = await admin("POST", "cartridges", { device_id: cart.device_id, model: cart.model, rated_l: Number(cart.rated_l) || 380 });
      setSecret([{ title: "Cartridge ID", value: r.id, note: "Goes in the firmware as CARTRIDGE_ID while this cartridge is on the rig. Also used in CSV uploads." }]);
      setCart({ ...cart, model: cart.model }); await reload(); } catch (e) { toast((e as Error).message, false); }
  };
  const finish = async () => {
    if (!fin) return;
    try { await admin("PATCH", `cartridges/${fin.id}`, { status: fin.status, removed_at: new Date().toISOString(),
        ...(fin.failed_at_l ? { failed_at_l: Number(fin.failed_at_l) } : {}) });
      toast("Cartridge updated"); setFin(null); await reload(); } catch (e) { toast((e as Error).message, false); }
  };

  const hhs = tree.households.filter((h) => showDemo || !h.is_demo);
  return (
    <div className="grid gap-5">
      {secret && <Panel title="Save these now" desc="They cannot be shown again." aside={<Button size="sm" variant="ghost" onClick={() => setSecret(null)}>Done</Button>}>
        <div className="grid gap-3">{secret.map((s) => <Secret key={s.title} {...s} />)}</div>
      </Panel>}

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel title="1. New household">
          <div className="grid gap-3">
            <Field name="Name"><Input value={hh.name} onChange={(e) => setHh({ ...hh, name: e.target.value })} placeholder="Bench rig" /></Field>
            <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={hh.demo} onChange={(e) => setHh({ ...hh, demo: e.target.checked })} /> Demo (anyone can view it)</label>
            <Button disabled={!hh.name} onClick={addHh}><Plus />Add household</Button>
          </div>
        </Panel>
        <Panel title="2. New device">
          <div className="grid gap-3">
            <Field name="Household"><select value={dev.household_id} onChange={(e) => setDev({ ...dev, household_id: e.target.value })} className={selectCls}>
              <option value="">Choose…</option>{tree.households.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></Field>
            <Field name="Label"><Input value={dev.label} onChange={(e) => setDev({ ...dev, label: e.target.value })} placeholder="RIG-1" /></Field>
            <Button disabled={!dev.household_id || !dev.label} onClick={addDev}><Plus />Add device</Button>
          </div>
        </Panel>
        <Panel title="3. New cartridge">
          <div className="grid gap-3">
            <Field name="Device"><select value={cart.device_id} onChange={(e) => setCart({ ...cart, device_id: e.target.value })} className={selectCls}>
              <option value="">Choose…</option>{tree.devices.map((d) => <option key={d.id} value={d.id}>{tree.households.find((h) => h.id === d.household_id)?.name} · {d.label}</option>)}</select></Field>
            <div className="grid grid-cols-[1fr_90px] gap-2">
              <Field name="Model"><Input value={cart.model} onChange={(e) => setCart({ ...cart, model: e.target.value })} placeholder="PUR faucet carbon block" /></Field>
              <Field name="Rated L"><Input value={cart.rated_l} onChange={(e) => setCart({ ...cart, rated_l: e.target.value })} inputMode="decimal" /></Field>
            </div>
            <Button disabled={!cart.device_id || !cart.model} onClick={addCart}><Plus />Add cartridge</Button>
          </div>
        </Panel>
      </div>

      <Panel title="Everything in the database" aside={<label className="flex items-center gap-2 text-[13px] text-muted-foreground"><input type="checkbox" checked={showDemo} onChange={(e) => setShowDemo(e.target.checked)} />Show demo data</label>}>
        {hhs.length === 0 ? <div className="py-8 text-center text-sm text-muted-foreground">No real households yet. Start with "New household" above.</div> :
          <div className="grid gap-4">{hhs.map((h) => (
            <div key={h.id} className="overflow-hidden rounded-md border">
              <div className="flex items-center gap-2 border-b bg-muted/50 px-3 py-2 text-[14px] font-semibold">{h.name}{h.is_demo ? <Badge>demo</Badge> : null}</div>
              <table className="w-full text-[13.5px]">
                <thead><tr className="border-b text-left text-muted-foreground">
                  <th className="px-3 py-1.5 font-medium">Device · cartridge</th><th className="px-3 py-1.5 font-medium">Status</th>
                  <th className="px-3 py-1.5 text-right font-medium">Liters</th><th className="px-3 py-1.5 text-right font-medium">Readings</th>
                  <th className="px-3 py-1.5 text-right font-medium">Failed at</th><th /></tr></thead>
                <tbody>{tree.devices.filter((d) => d.household_id === h.id).length === 0 && <tr><td className="px-3 py-2 text-muted-foreground" colSpan={6}>No devices yet</td></tr>}
                  {tree.devices.filter((d) => d.household_id === h.id).flatMap((d) => {
                  const cs = tree.cartridges.filter((c) => c.device_id === d.id);
                  if (!cs.length) return [<tr key={d.id} className="border-b last:border-0"><td className="px-3 py-2" colSpan={6}>{d.label} · <span className="text-muted-foreground">no cartridges</span></td></tr>];
                  return cs.map((c, i) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="px-3 py-2">{d.label} · {i + 1} <span className="text-muted-foreground">({c.model})</span>
                        <div className="num text-[11.5px] text-muted-foreground">{c.id}</div></td>
                      <td className="px-3 py-2"><Badge tone={c.status === "active" ? "ok" : c.status === "failed" ? "bad" : "neutral"}>{c.status}</Badge></td>
                      <td className="num px-3 py-2 text-right">{fmt(c.liters_now)}</td>
                      <td className="num px-3 py-2 text-right">{c.n_readings}</td>
                      <td className="num px-3 py-2 text-right">{c.failed_at_l == null ? "–" : `${fmt(c.failed_at_l)} L`}</td>
                      <td className="px-3 py-2 text-right">{c.status === "active" && <Button size="sm" variant="outline" onClick={() => setFin({ id: c.id, status: "failed", failed_at_l: "" })}>Finish</Button>}</td>
                    </tr>));
                })}</tbody>
              </table>
            </div>))}
          </div>}
      </Panel>

      {fin && <Panel title="Finish a cartridge" desc={cartLabel(tree, fin.id)}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field name="Outcome"><select value={fin.status} onChange={(e) => setFin({ ...fin, status: e.target.value })} className={selectCls}>
            <option value="failed">Failed (reached end of life)</option><option value="stopped">Stopped before failing</option><option value="removed">Removed</option></select></Field>
          <Field name="Failed at (liters)" hint="Only for failed. The model learns from this."><Input value={fin.failed_at_l} onChange={(e) => setFin({ ...fin, failed_at_l: e.target.value })} inputMode="decimal" /></Field>
          <div className="flex items-end gap-2"><Button onClick={finish}>Save</Button><Button variant="ghost" onClick={() => setFin(null)}>Cancel</Button></div>
        </div>
      </Panel>}
    </div>
  );
}

// ---------------------------------------------------------------- one reading by hand
const FIELDS = [["ir_scatter", "IR scatter (counts)"], ["ir_trans", "IR transmission (counts)"], ["ir_ref", "LED reference (counts)"],
  ["p1", "P1 (psi)"], ["p2", "P2 (psi)"], ["flow", "Flow (L/min)"], ["temp", "Temp (°C)"]] as const;
function nowLocal() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); }
function LogReading({ tree, reload, toast }: P) {
  const [cid, setCid] = useState(""), [liters, setLiters] = useState(""), [when, setWhen] = useState(nowLocal());
  const blank = () => Object.fromEntries(FIELDS.map(([k]) => [k, ""])) as Record<string, string>;
  const [b, setB] = useState(blank()), [a, setA] = useState(blank()), [busy, setBusy] = useState(false);
  const c = tree.cartridges.find((x) => x.id === cid);
  const side = (vals: Record<string, string>, s: "before" | "after", ts: Date) => {
    const o: Record<string, unknown> = { cartridge_id: cid, side: s, liters: Number(liters), ts: ts.toISOString() };
    for (const [k] of FIELDS) if (vals[k] !== "") o[k] = Number(vals[k]);
    return o;
  };
  const has = (v: Record<string, string>) => Object.values(v).some((x) => x !== "");
  const before = Number(b.ir_scatter), after = Number(a.ir_scatter);
  const removal = b.ir_scatter && a.ir_scatter && before > 0 ? 1 - after / before : null;
  const submit = async () => {
    const t = new Date(when), rows = [];
    if (has(b)) rows.push(side(b, "before", t));
    if (has(a)) rows.push(side(a, "after", new Date(t.getTime() + 20_000)));
    setBusy(true);
    try { const r = await admin("POST", "readings", rows); toast(`Saved ${r.inserted} of ${r.received} readings${r.inserted < r.received ? " (the rest were already there)" : ""}`);
      setB(blank()); setA(blank()); setWhen(nowLocal()); await reload(); } catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  return (
    <Panel title="Log a reading by hand" desc="For bench work before the rig sends data by itself. One cycle = a reading of the water before the filter and one after. Leave any field you did not measure empty.">
      <div className="grid gap-4">
        <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
          <Field name="Cartridge"><CartSelect tree={tree} value={cid} onChange={setCid} /></Field>
          <Field name="Liters through it" hint={c?.liters_now != null ? `last logged: ${fmt(c.liters_now, 1)} L` : undefined}><Input value={liters} onChange={(e) => setLiters(e.target.value)} inputMode="decimal" /></Field>
          <Field name="Time"><Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {([["Before the filter", b, setB], ["After the filter", a, setA]] as const).map(([t, v, set]) => (
            <div key={t} className="rounded-md border p-3">
              <div className="mb-2 text-[14px] font-semibold">{t}</div>
              <div className="grid grid-cols-2 gap-2.5">{FIELDS.map(([k, n]) => (
                <Field key={k} name={n}><Input value={v[k]} onChange={(e) => set({ ...v, [k]: e.target.value })} inputMode="decimal" /></Field>))}</div>
            </div>))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-[13.5px] text-muted-foreground">
            {removal != null ? <>Particle removal from these numbers: <span className={cn("num font-semibold", removal < 0.85 ? "text-bad" : "text-ok")}>{(removal * 100).toFixed(1)}%</span> (raw, before the stray-light correction)</> : "Fill in IR scatter on both sides to see the removal."}
          </div>
          <Button disabled={!cid || liters === "" || (!has(b) && !has(a)) || busy} onClick={submit}><Upload />{busy ? "Saving…" : "Save reading"}</Button>
        </div>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- CSV upload
const NEED = ["side", "liters"];
function CsvUpload({ tree, reload, toast }: P) {
  const [rows, setRows] = useState<Row[] | null>(null), [name, setName] = useState("");
  const [cid, setCid] = useState(""), [prog, setProg] = useState<[number, number] | null>(null), [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const read = async (f: File) => { setName(f.name); setRows(parseCsv(await f.text())); setProg(null); };
  const cols = rows?.length ? Object.keys(rows[0]) : [];
  const missing = NEED.filter((c) => !cols.includes(c));
  const needCart = !cols.includes("cartridge_id"), noTs = !cols.includes("ts");
  const ok = rows && rows.length && !missing.length && (!needCart || cid);
  const upload = async () => {
    if (!rows) return;
    const t0 = Date.now();
    const all = rows.map((r, i) => {
      const o = typed(r) as Record<string, unknown>;
      if (needCart) o.cartridge_id = cid;
      if (noTs || !o.ts) o.ts = new Date(t0 + i * 1000).toISOString();
      if (typeof o.extra === "string") { try { o.extra = JSON.parse(o.extra as string); } catch { o.extra = {}; } }
      return o;
    });
    let ins = 0;
    try {
      for (let i = 0; i < all.length; i += 500) {
        setProg([i, all.length]);
        const r = await admin("POST", "readings", all.slice(i, i + 500)); ins += r.inserted;
      }
      setProg([all.length, all.length]);
      toast(`Uploaded ${ins} new readings (${all.length - ins} were already there)`); await reload();
    } catch (e) { toast((e as Error).message, false); }
  };
  return (
    <Panel title="Upload readings from a CSV file" desc="One row per reading. Needed columns: side (before or after) and liters. Optional: cartridge_id, ts (time), ir_scatter, ir_trans, ir_ref, scatter_rsd, p1, p2, flow, temp. Re-uploading the same file is safe: repeats are skipped.">
      <div className="grid gap-4">
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) read(f); }}
          onClick={() => input.current?.click()}
          className={cn("grid cursor-pointer place-items-center rounded-md border-2 border-dashed px-4 py-10 text-center transition-colors dots-bg", drag ? "border-primary bg-primary/5" : "hover:border-primary/50")}>
          <FileUp className="mb-2 size-7 text-primary" />
          <div className="text-[14.5px] font-medium">{name || "Drop a CSV file here, or click to choose one"}</div>
          {rows && <div className="mt-1 text-[13px] text-muted-foreground">{rows.length} rows · columns: {cols.join(", ")}</div>}
          <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) read(f); }} />
        </div>
        {rows && missing.length > 0 && <div className="text-[13.5px] text-bad">Missing column{missing.length > 1 ? "s" : ""}: {missing.join(", ")}</div>}
        {rows && needCart && <Field name="No cartridge_id column: which cartridge are these for?"><CartSelect tree={tree} value={cid} onChange={setCid} /></Field>}
        {rows && noTs && <div className="text-[13px] text-muted-foreground">No ts column, so each row gets the upload time plus one second per row.</div>}
        {rows && rows.length > 0 && (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-[13px]"><thead><tr className="border-b bg-muted/50 text-left text-muted-foreground">{cols.map((c) => <th key={c} className="px-2.5 py-1.5 font-medium">{c}</th>)}</tr></thead>
              <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i} className="border-b last:border-0">{cols.map((c) => <td key={c} className="num px-2.5 py-1.5">{r[c]}</td>)}</tr>)}</tbody></table>
            {rows.length > 5 && <div className="px-2.5 py-1.5 text-[12px] text-muted-foreground">…and {rows.length - 5} more rows</div>}
          </div>)}
        {prog && <div className="h-1.5 bg-muted"><motion.div className="h-full bg-primary" animate={{ width: `${(prog[0] / prog[1]) * 100}%` }} /></div>}
        <div className="flex justify-end"><Button disabled={!ok} onClick={upload}><Upload />Upload {rows?.length ?? 0} rows</Button></div>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- events
function Events({ tree, toast }: Omit<P, "reload">) {
  const [cid, setCid] = useState(""), [type, setType] = useState("caused_failure"), [what, setWhat] = useState(""), [liters, setLiters] = useState("");
  const [list, setList] = useState<{ id: number; ts: string; type: string; detail: string }[]>([]);
  const load = useCallback(async () => {
    if (!cid) { setList([]); return; }
    try { setList((await admin<{ id: number; ts: string; type: string; detail: string }[]>("GET", `cartridges/${cid}/events`)).reverse()); } catch { setList([]); }
  }, [cid]);
  useEffect(() => { load(); }, [load]);
  const add = async () => {
    try { await admin("POST", "events", [{ cartridge_id: cid, type, detail: { what, ...(liters ? { liters: Number(liters) } : {}) } }]);
      toast("Event saved"); setWhat(""); setLiters(""); await load(); } catch (e) { toast((e as Error).message, false); }
  };
  const del = async (id: number) => { try { await admin("DELETE", `events/${id}`); await load(); } catch (e) { toast((e as Error).message, false); } };
  const suggestions = type === "caused_failure" ? ["bypass valve opened", "O-ring cut", "kaolin pulse 20 NTU for 15 L"] : type === "note" ? ["cartridge installed", "rig paused", "new kaolin batch"] : [];
  return (
    <div className="grid gap-5">
      <Panel title="Log an event" desc="Caused failures are your ground truth: log them at the liter they happened. The model runner leaves caused-failure cartridges out of training.">
        <div className="grid gap-3">
          <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
            <Field name="Cartridge"><CartSelect tree={tree} value={cid} onChange={setCid} /></Field>
            <Field name="Type"><select value={type} onChange={(e) => setType(e.target.value)} className={selectCls}>
              <option value="caused_failure">Caused failure</option><option value="note">Note</option><option value="alert">Alert</option></select></Field>
            <Field name="At liters"><Input value={liters} onChange={(e) => setLiters(e.target.value)} inputMode="decimal" /></Field>
          </div>
          <Field name="What happened"><Input value={what} onChange={(e) => setWhat(e.target.value)} placeholder={suggestions[0] ?? ""} /></Field>
          {suggestions.length > 0 && <div className="flex flex-wrap gap-1.5">{suggestions.map((s) => <button key={s} onClick={() => setWhat(s)} className="rounded-sm border px-2 py-0.5 text-[12.5px] text-muted-foreground hover:text-foreground">{s}</button>)}</div>}
          <div className="flex justify-end"><Button disabled={!cid || !what} onClick={add}><Plus />Save event</Button></div>
        </div>
      </Panel>
      {cid && <Panel title="Events on this cartridge">
        {list.length === 0 ? <div className="py-6 text-center text-sm text-muted-foreground">None yet</div> :
          <div className="divide-y">{list.map((e) => {
            let d: Record<string, unknown> = {}; try { d = JSON.parse(e.detail); } catch { /* ignore */ }
            return (
              <div key={e.id} className="flex items-center gap-3 py-2 text-[13.5px]">
                <Badge tone={e.type === "caused_failure" ? "bad" : e.type === "alert" ? "warn" : "neutral"}>{e.type.replace("_", " ")}</Badge>
                <span className="flex-1">{String(d.what ?? d.detector ?? "")}{typeof d.liters === "number" ? <span className="num text-muted-foreground"> · {fmt(d.liters as number, 1)} L</span> : null}</span>
                <span className="num text-[12.5px] text-muted-foreground">{new Date(e.ts).toLocaleString()}</span>
                <Button size="icon" variant="ghost" aria-label="Delete event" onClick={() => del(e.id)}><Trash2 /></Button>
              </div>);
          })}</div>}
      </Panel>}
    </div>
  );
}

// ---------------------------------------------------------------- model results
const TABLES = [
  ["liters_left_real", "Liters left, real data", "real_scores.csv"],
  ["liters_left_sim", "Liters left, simulated", "sim_scores.csv"],
  ["detect", "Failure detection", "detect_scores.csv"],
  ["diagnose", "Failure-type diagnosis", "diagnose_scores.csv"],
  ["sensor_importance", "Sensor importance", "diagnose_group_importance.csv"],
] as const;
function ModelResults({ toast }: { toast: (t: string, ok?: boolean) => void }) {
  const [ups, setUps] = useState<{ id: number; tbl: string; run: string; note: string | null; created_at: string; n: number }[]>([]);
  const [run, setRun] = useState(""), [busy, setBusy] = useState("");
  const load = useCallback(async () => { try { setUps(await admin("GET", "model-scores")); } catch (e) { toast((e as Error).message, false); } }, [toast]);
  useEffect(() => { load(); }, [load]);
  const send = async (table: string, text: string, runName: string) => {
    const rows = parseCsv(text).map(typed);
    if (!rows.length) throw new Error("empty file");
    await admin("POST", "model-scores", { table, run: runName, rows });
    return rows.length;
  };
  const upload = async (table: string, f: File) => {
    setBusy(table);
    try { const n = await send(table, await f.text(), run || f.name); toast(`Uploaded ${n} rows. The Models page now shows them.`); await load(); }
    catch (e) { toast((e as Error).message, false); } finally { setBusy(""); }
  };
  const importRepo = async () => {
    setBusy("repo");
    try {
      for (const [t, , file] of TABLES) await send(t, await (await fetch(`/models/${file}`)).text(), run || "Nov 26 benchmark");
      toast("Imported all five tables from the repo files"); await load();
    } catch (e) { toast((e as Error).message, false); } finally { setBusy(""); }
  };
  const del = async (id: number) => { try { await admin("DELETE", `model-scores/${id}`); await load(); } catch (e) { toast((e as Error).message, false); } };
  const latest = useMemo(() => Object.fromEntries(TABLES.map(([t]) => [t, ups.find((u) => u.tbl === t)])), [ups]);
  return (
    <div className="grid gap-5">
      <Panel title="Update the Models page" desc="Drop a results CSV from models/results onto its table. The newest upload of each table is what the Models page shows, within 30 seconds. You can also run runner/push_scores.py after a benchmark.">
        <div className="grid gap-4">
          <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
            <Field name="Name for this run (shown on the Models page)"><Input value={run} onChange={(e) => setRun(e.target.value)} placeholder="Jan 12: 4 real cartridges" /></Field>
            <Button variant="outline" disabled={!!busy} onClick={importRepo}><Database />{busy === "repo" ? "Importing…" : "Import all from repo files"}</Button>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {TABLES.map(([t, name, file]) => <DropTile key={t} name={name} file={file} latest={latest[t]} busy={busy === t} onFile={(f) => upload(t, f)} />)}
          </div>
        </div>
      </Panel>
      <Panel title="Upload history">
        {ups.length === 0 ? <div className="py-6 text-center text-sm text-muted-foreground">Nothing uploaded yet. The Models page is showing the repo files.</div> :
          <div className="divide-y">{ups.map((u) => (
            <div key={u.id} className="flex items-center gap-3 py-2 text-[13.5px]">
              <span className="w-44 shrink-0 font-medium">{TABLES.find((x) => x[0] === u.tbl)?.[1] ?? u.tbl}</span>
              <span className="flex-1">{u.run} <span className="text-muted-foreground">· {u.n} rows</span></span>
              <span className="num text-[12.5px] text-muted-foreground">{new Date(u.created_at).toLocaleString()}</span>
              {latest[u.tbl]?.id === u.id && <Badge tone="ok">showing</Badge>}
              <Button size="icon" variant="ghost" aria-label="Delete upload" onClick={() => del(u.id)}><Trash2 /></Button>
            </div>))}</div>}
      </Panel>
    </div>
  );
}
function DropTile({ name, file, latest, busy, onFile }: { name: string; file: string; latest?: { run: string; created_at: string }; busy: boolean; onFile: (f: File) => void }) {
  const [drag, setDrag] = useState(false); const input = useRef<HTMLInputElement>(null);
  return (
    <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
      onClick={() => input.current?.click()}
      className={cn("cursor-pointer rounded-md border border-dashed p-3 transition-colors", drag ? "border-primary bg-primary/5" : "hover:border-primary/50")}>
      <div className="flex items-center gap-2 text-[14px] font-medium"><FileUp className="size-4 text-primary" />{name}</div>
      <div className="num mt-0.5 text-[12px] text-muted-foreground">{file}</div>
      <div className="mt-1.5 text-[12.5px] text-muted-foreground">{busy ? "Uploading…" : latest ? `Showing: ${latest.run}` : "Showing: repo file"}</div>
      <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
    </div>
  );
}
