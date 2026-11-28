import { useEffect, useMemo, useRef, useState } from "react";
import { marked } from "marked";
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, ErrorBar, Legend, ReferenceArea, ReferenceLine,
  ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from "recharts";
import { AlertTriangle, BrainCircuit, FileText, Radar, Radio, Stethoscope, Target } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Spotlight } from "@/components/Spotlight";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { useScrollReveal } from "@/lib/anim";
import { parseCsv, typed } from "@/lib/csv";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------- data: database first, repo files as a fallback
type R = Record<string, any>;
type Table = { rows: R[]; run: string; when: string | null; source: "database" | "repo" };
type Key = "liters_left_real" | "liters_left_sim" | "detect" | "diagnose" | "sensor_importance";
type Tables = Record<Key, Table>;
const FILES: Record<Key, string> = {
  liters_left_real: "real_scores.csv", liters_left_sim: "sim_scores.csv", detect: "detect_scores.csv",
  diagnose: "diagnose_scores.csv", sensor_importance: "diagnose_group_importance.csv",
};
type Point = { cartridge_id: string; liters_used: number; liters_left: number; band_lo: number | null; band_hi: number | null;
  true_left: number; is_simulated: number; household: string; rated_l: number };

function useModels() {
  const [t, setT] = useState<Tables | null>(null);
  const [pts, setPts] = useState<Point[]>([]);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let stop = false, timer: ReturnType<typeof setTimeout>;
    const repo: Partial<Tables> = {};
    const tick = async () => {
      try {
        const [s, sc] = await Promise.all([fetch("/api/models/scores").then((r) => r.json()), fetch("/api/models/scorecard").then((r) => r.json())]);
        const out = {} as Tables;
        for (const k of Object.keys(FILES) as Key[]) {
          const db = s.tables?.[k];
          if (db) out[k] = { rows: db.rows, run: db.run, when: db.created_at, source: "database" };
          else {
            if (!repo[k]) repo[k] = { rows: parseCsv(await (await fetch(`/models/${FILES[k]}`)).text()).map(typed), run: "Nov 26 benchmark", when: null, source: "repo" };
            out[k] = repo[k]!;
          }
        }
        if (!stop) { setT(out); setPts(sc.points ?? []); setUpdated(new Date()); setErr(null); }
      } catch (e) { if (!stop) setErr(String(e)); }
      if (!stop) timer = setTimeout(tick, 30_000);
    };
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, []);
  return { t, pts, updated, err };
}
function useReport() {
  const [md, setMd] = useState("");
  useEffect(() => { fetch("/models/Model_Report.md").then((r) => (r.ok ? r.text() : "")).then(setMd).catch(() => {}); }, []);
  return md;
}

// ---------------------------------------------------------------- shared chart look
const AX = { stroke: "var(--muted-foreground)", fontSize: 12.5, tickLine: false, axisLine: false, tick: { fill: "var(--muted-foreground)" } } as const;
const BEST = "Ensemble (Hier. Bayes + boosting) (calibrated)";
const SHORT: Record<string, string> = {
  "Ensemble (Hier. Bayes + boosting) (calibrated)": "Ensemble, calibrated",
  "Ensemble (Hier. Bayes + boosting)": "Ensemble",
  "Hierarchical Bayes physics": "Hier. Bayes",
  "Hierarchical Bayes physics (calibrated)": "Hier. Bayes, calibrated",
  "Hierarchical Bayes physics + covariates": "Hier. Bayes + covariates",
  "Physics-guided GP": "Physics GP",
  "Physics-guided GP (calibrated)": "Physics GP, calibrated",
  "Physics-guided GP + covariates": "Physics GP + covariates",
  "Gradient boosting (calibrated)": "Boosting, calibrated",
  "Gradient boosting": "Boosting",
  "Gamma process (random effect)": "Gamma process",
  "Similarity (kernel)": "Similarity",
  "Timer (fleet life)": "Timer (fleet)",
  "Own trend (linear)": "Own trend",
  "Physics curve, this unit only": "Own physics curve",
};
const short = (m: string) => SHORT[m] ?? m;
const tone = (m: string) => (m === BEST ? "var(--chart-1)" : /^Timer/.test(m) ? "var(--chart-3)" : "var(--muted-foreground)");
const SCEN: Record<string, string> = {
  small6: "6 filters to train", small6_cens: "6 filters, none failed yet", loo49: "49 filters to train",
  official_train6: "Official split, 6 to train", official_train50: "Official split, 50 to train",
  plan6: "Planned experiment", skewed_plan6: "Planned, uneven lives", full6: "6 run to failure", many30: "30 cartridges",
};
const pct = (v: number | null | undefined, d = 0) => (v == null || Number.isNaN(v) ? "–" : `${(v * 100).toFixed(d)}%`);
const f = (v: number | null | undefined, d = 1) => (v == null || Number.isNaN(v) ? "–" : v.toFixed(d));

function Tip({ active, payload, lines }: { active?: boolean; payload?: any[]; lines: (d: any) => [string, string][] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  const [head, ...rest] = lines(d);
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-[13px] shadow-xl">
      <div className="mb-1 font-semibold">{head[0]}</div>
      {rest.map(([k, v], i) => <div key={i} className="flex justify-between gap-5"><span className="text-muted-foreground">{k}</span><span className="num">{v}</span></div>)}
    </div>
  );
}

// ---------------------------------------------------------------- page
export function ModelsPage() {
  const { t, pts, updated, err } = useModels();
  const md = useReport();
  const root = useRef<HTMLDivElement>(null);
  useScrollReveal(root, t ? 1 : 0);
  if (err && !t) return <div className="py-24 text-center text-sm text-muted-foreground">Could not load the model results ({err}).</div>;
  if (!t) return <div className="py-24 text-center text-sm text-muted-foreground">Loading model results…</div>;

  const real = t.liters_left_real.rows;
  const get = (sc: string, m: string) => real.find((r) => r.scenario === sc && r.model === m);
  const ens = get("small6", BEST), timer = get("small6", "Timer (fleet life)");
  const cens = get("small6_cens", "Ensemble (Hier. Bayes + boosting)");

  return (
    <div ref={root} className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 rounded-md border border-warn/30 bg-warn/5 px-4 py-2.5 text-[13.5px] text-muted-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
          <span><span className="font-semibold text-foreground">Method-selection results, not final results.</span> The real data set is air filters (clogging only); simulator scores choose methods and are never reported as accuracy.</span>
        </div>
        <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <span className="relative flex size-2"><span className="absolute inset-0 animate-ping bg-ok opacity-60" /><span className="relative size-2 bg-ok" /></span>
          <span className="num">synced {updated?.toLocaleTimeString()}</span>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Spotlight className="lg:col-span-4"><Card className="h-full">
          <CardHeader><div><CardDescription>Recommended liters-left model</CardDescription>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight">Calibrated ensemble</div></div>
            <BrainCircuit className="size-6 text-primary" /></CardHeader>
          <CardContent className="mt-3 text-[14px] leading-relaxed text-muted-foreground">
            Hierarchical Bayesian physics model averaged with gradient boosting; its band is calibrated on past cartridges.
            With no failed cartridges yet, it uses the physics model alone.
            <div className="mt-3 text-[12.5px]">Source: <Src t={t.liters_left_real} /></div>
          </CardContent>
        </Card></Spotlight>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:col-span-8 lg:grid-cols-4">
          <Big label="Ensemble error" value={ens?.MAE_pct_life} suffix="%" d={1} note="of filter life, 6 real filters to train" />
          <Big label="Timer error" value={timer?.MAE_pct_life} suffix="%" d={1} note="what filters do today" muted />
          <Big label="Band held the truth" value={ens?.cover90 == null ? null : ens.cover90 * 100} suffix="%" d={0} note="target 90%" />
          <Big label="Before any failure" value={cens?.MAE_pct_life} suffix="%" d={1} note="error; boosting and timer can't run" />
        </div>
      </div>

      <Section icon={<Target />} title="Liters left: which model wins" desc="Error is the average miss as a % of each filter's whole life. Lower is better.">
        <LitersLeft t={t} />
      </Section>
      <Section icon={<Radio />} title="Live scorecard" desc="Every liters-left prediction made before a cartridge wore out, against what actually happened. Caused failures (bypass, cut O-ring) are left out: no model can foresee them. It fills in as real cartridges finish.">
        <Scorecard pts={pts} />
      </Section>
      <Section icon={<Radar />} title="Catching sudden failures (simulated)" desc="Detectors set to a similar false-alarm level on healthy cartridges, then scored on cut O-rings and opened bypass valves.">
        <Detect t={t.detect} />
      </Section>
      <Section icon={<Stethoscope />} title="Naming the failure type (simulated)" desc="Healthy, organics breakthrough, particle breakthrough, clogged or bypass. Scored with F1, where 1.0 is perfect.">
        <Diagnose t={t.diagnose} imp={t.sensor_importance} />
      </Section>
      <Section icon={<FileText />} title="Full model report" desc="models/Model_Report.md from the repository.">
        {md ? <Report md={md} /> : <div className="text-sm text-muted-foreground">Report not found.</div>}
      </Section>
    </div>
  );
}

function Src({ t }: { t: Table }) {
  return <span className="num">{t.run}{t.source === "database" && t.when ? ` · uploaded ${new Date(t.when).toLocaleDateString()}` : " · repo files"}</span>;
}
function Big({ label, value, suffix, d, note, muted }: { label: string; value: number | null | undefined; suffix: string; d: number; note: string; muted?: boolean }) {
  return (
    <div className="bg-card px-5 py-4">
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className={cn("num mt-1 text-4xl font-semibold tracking-tight", muted && "text-muted-foreground")}>
        <AnimatedNumber value={value ?? null} decimals={d} suffix={suffix} />
      </div>
      <div className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">{note}</div>
    </div>
  );
}
export function Section({ icon, title, desc, children }: { icon: React.ReactNode; title: string; desc: string; children: React.ReactNode }) {
  return (
    <section data-reveal>
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md border bg-muted text-primary [&_svg]:size-4">{icon}</div>
            <div><CardTitle className="text-lg">{title}</CardTitle><CardDescription className="max-w-3xl">{desc}</CardDescription></div>
          </div>
        </CardHeader>
        <CardContent className="mt-5">{children}</CardContent>
      </Card>
    </section>
  );
}
function ChartBox({ title, sub, children, h = 300 }: { title: string; sub?: string; children: React.ReactElement; h?: number }) {
  return (
    <div className="rounded-md border p-4">
      <div className="text-[14px] font-semibold">{title}</div>
      {sub && <div className="text-[12.5px] text-muted-foreground">{sub}</div>}
      <div className="mt-3" style={{ height: h }}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
    </div>
  );
}
function Chips({ items, value, onChange, label }: { items: string[]; value: string; onChange: (v: string) => void; label: (v: string) => string }) {
  return (
    <div className="flex flex-wrap gap-1">{items.map((s) => (
      <button key={s} onClick={() => onChange(s)} className={cn("rounded-md border px-2.5 py-1 text-[12.5px] transition-colors",
        s === value ? "border-primary bg-primary/10 text-foreground" : "text-muted-foreground hover:text-foreground")}>{label(s)}</button>))}
    </div>
  );
}

// ---------------------------------------------------------------- liters left
const KEY: [string, string][] = [["Ensemble (Hier. Bayes + boosting) (calibrated)", "Ensemble"], ["Hierarchical Bayes physics", "Hier. Bayes"], ["Gradient boosting", "Boosting"], ["Timer (fleet life)", "Timer"]];
function LitersLeft({ t }: { t: Tables }) {
  const [src, setSrc] = useState<"real" | "sim">("real");
  const tab = src === "real" ? t.liters_left_real : t.liters_left_sim;
  const order = Object.keys(SCEN);
  const scenarios = useMemo(() => [...new Set(tab.rows.map((r) => r.scenario as string))].sort((a, b) => order.indexOf(a) - order.indexOf(b)), [tab]);
  const [sc, setSc] = useState("small6");
  const cur = scenarios.includes(sc) ? sc : scenarios[0];
  const rows = tab.rows.filter((r) => r.scenario === cur && r.MAE_pct_life != null && r.ran !== 0);
  const cant = tab.rows.filter((r) => r.scenario === cur && (r.MAE_pct_life == null || r.ran === 0)).map((r) => short(r.model));
  const CAP = 45;
  const ranked = rows.filter((r) => r.MAE_pct_life <= CAP).sort((a, b) => a.MAE_pct_life - b.MAE_pct_life);
  const off = rows.filter((r) => r.MAE_pct_life > CAP).map((r) => `${short(r.model)} (${f(r.MAE_pct_life, 0)}%)`);
  const sc2 = ranked.filter((r) => r.cover90 != null && r.width_pct != null && r.width_pct <= 120);
  const across = scenarios.map((s) => {
    const o: R = { scenario: SCEN[s] ?? s };
    for (const [m, k] of KEY) {
      const r = tab.rows.find((x) => x.scenario === s && x.model === m) ?? (k === "Ensemble" ? tab.rows.find((x) => x.scenario === s && x.model === "Ensemble (Hier. Bayes + boosting)") : undefined);
      o[k] = r && r.ran !== 0 ? r.MAE_pct_life ?? null : null;
    }
    return o;
  });
  const h = Math.max(260, ranked.length * 30 + 40);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={src} onValueChange={(v) => { setSrc(v as "real" | "sim"); setSc(v === "real" ? "small6" : "plan6"); }}>
          <TabsList><TabsTrigger value="real">Real filters (clogging)</TabsTrigger><TabsTrigger value="sim">Simulated (breakthrough)</TabsTrigger></TabsList>
        </Tabs>
        <Chips items={scenarios} value={cur} onChange={setSc} label={(s) => SCEN[s] ?? s} />
      </div>
      <div className="grid gap-4 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <ChartBox title="Average error by model" sub={`${SCEN[cur] ?? cur} · ${tab.run}`} h={h}>
            <BarChart data={ranked} layout="vertical" margin={{ left: 4, right: 44 }}>
              <CartesianGrid stroke="var(--border)" horizontal={false} />
              <XAxis type="number" {...AX} unit="%" domain={[0, "auto"]} />
              <YAxis type="category" dataKey="model" {...AX} width={165} tickFormatter={short} interval={0} />
              <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.5 }} content={<Tip lines={(d) => [[d.model, ""], ["Error", `${f(d.MAE_pct_life)}% of life`], ["Band held truth", pct(d.cover90)], ["Band width", `${f(d.width_pct, 0)}% of life`], ["Late (unsafe)", pct(d.late_rate)]]} />} />
              <Bar dataKey="MAE_pct_life" radius={[0, 3, 3, 0]} animationDuration={900}
                label={{ position: "right", fill: "var(--foreground)", fontSize: 12, formatter: (v: unknown) => Number(v).toFixed(1) }}>
                {ranked.map((r) => <Cell key={r.model} fill={tone(r.model)} />)}
              </Bar>
            </BarChart>
          </ChartBox>
          {(off.length > 0 || cant.length > 0) && <div className="mt-2 text-[12.5px] text-muted-foreground">
            {off.length > 0 && <>Off the chart: {off.join(", ")}. </>}{cant.length > 0 && <>Cannot run here: {cant.join(", ")}.</>}</div>}
        </div>
        <div className="xl:col-span-2">
          <ChartBox title="Honest uncertainty" sub="Best is high and to the left: narrow bands that still hold the truth 90% of the time" h={h}>
            <ScatterChart margin={{ left: 0, right: 16, top: 8 }}>
              <CartesianGrid stroke="var(--border)" />
              <ReferenceArea y1={0.85} y2={0.95} fill="var(--ok)" fillOpacity={0.08} />
              <ReferenceLine y={0.9} stroke="var(--ok)" strokeDasharray="4 4" label={{ value: "90% target", position: "insideTopRight", fill: "var(--ok)", fontSize: 12 }} />
              <XAxis type="number" dataKey="width_pct" name="Band width" unit="%" {...AX} />
              <YAxis type="number" dataKey="cover90" name="Coverage" domain={[0.4, 1]} tickFormatter={(v) => pct(v)} {...AX} width={44} />
              <ZAxis range={[110, 110]} />
              <Tooltip content={<Tip lines={(d) => [[short(d.model), ""], ["Band held truth", pct(d.cover90)], ["Band width", `${f(d.width_pct, 0)}% of life`]]} />} />
              <Scatter data={sc2} animationDuration={900}>{sc2.map((r) => <Cell key={r.model} fill={tone(r.model)} stroke={r.model === BEST ? "var(--foreground)" : "none"} strokeWidth={1.5} />)}</Scatter>
            </ScatterChart>
          </ChartBox>
        </div>
      </div>
      <ChartBox title="Does it hold up in every test?" sub="Error in every scenario for the four models that matter. Lower is better. Missing bar = cannot run." h={300}>
        <BarChart data={across} margin={{ left: 0, right: 8 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="scenario" {...AX} interval={0} tick={{ fill: "var(--muted-foreground)", fontSize: 11.5 }} />
          <YAxis {...AX} unit="%" width={44} />
          <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.5 }} content={<Tip lines={(d) => [[d.scenario, ""], ...KEY.map(([, k]) => [k, d[k] == null ? "cannot run" : `${f(d[k])}%`] as [string, string])]} />} />
          <Legend wrapperStyle={{ fontSize: 12.5 }} />
          <Bar dataKey="Ensemble" fill="var(--chart-1)" radius={[3, 3, 0, 0]} animationDuration={900} />
          <Bar dataKey="Hier. Bayes" fill="var(--chart-4)" radius={[3, 3, 0, 0]} animationDuration={900} />
          <Bar dataKey="Boosting" fill="var(--chart-2)" radius={[3, 3, 0, 0]} animationDuration={900} />
          <Bar dataKey="Timer" fill="var(--chart-3)" radius={[3, 3, 0, 0]} animationDuration={900} />
        </BarChart>
      </ChartBox>
    </div>
  );
}

// ---------------------------------------------------------------- live scorecard
function Scorecard({ pts }: { pts: Point[] }) {
  const [only, setOnly] = useState<"all" | "real">("all");
  const list = pts.filter((p) => only === "all" || !p.is_simulated);
  const real = pts.filter((p) => !p.is_simulated).length;
  const data = list.map((p) => ({ ...p, err: p.band_lo != null && p.band_hi != null ? [p.liters_left - p.band_lo, p.band_hi - p.liters_left] : [0, 0],
    inBand: p.band_lo != null && p.band_hi != null && p.true_left >= p.band_lo && p.true_left <= p.band_hi }));
  const mae = data.length ? data.reduce((s, p) => s + Math.abs(p.liters_left - p.true_left), 0) / data.length : null;
  const cover = data.length ? data.filter((p) => p.inBand).length / data.length : null;
  const top = Math.ceil(Math.max(50, ...data.map((p) => Math.max(p.true_left, p.band_hi ?? p.liters_left))) / 50) * 50;
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <div className="grid content-start gap-3">
        <Tabs value={only} onValueChange={(v) => setOnly(v as "all" | "real")}><TabsList>
          <TabsTrigger value="all">All ({pts.length})</TabsTrigger><TabsTrigger value="real">Real cartridges ({real})</TabsTrigger></TabsList></Tabs>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border">
          <Big label="Predictions scored" value={data.length} suffix="" d={0} note={only === "all" ? "includes simulated demo data" : "real cartridges only"} />
          <Big label="Average miss" value={mae} suffix=" L" d={0} note="predicted vs actual" />
          <Big label="Band held the truth" value={cover == null ? null : cover * 100} suffix="%" d={0} note="target 90%" />
          <Big label="Cartridges" value={new Set(data.map((p) => p.cartridge_id)).size} suffix="" d={0} note="finished, with predictions" />
        </div>
        {only === "real" && real === 0 && <div className="rounded-md border border-dashed p-3 text-[13px] text-muted-foreground">No real cartridge has finished yet. Mark one as failed in the Data Hub and its predictions show up here.</div>}
      </div>
      <div className="xl:col-span-2">
        <ChartBox title="Predicted vs actual liters left" sub="Each dot is one prediction. On the dashed line = perfect. Whiskers are the 90% band; red dots missed it." h={340}>
          <ComposedChart margin={{ left: 0, right: 16, top: 8 }}>
            <CartesianGrid stroke="var(--border)" />
            <XAxis type="number" dataKey="true_left" unit=" L" domain={[0, top]} {...AX} />
            <YAxis type="number" dataKey="liters_left" unit=" L" domain={[0, top]} {...AX} width={56} />
            <ReferenceLine segment={[{ x: 0, y: 0 }, { x: top, y: top }]} stroke="var(--muted-foreground)" strokeDasharray="5 5" />
            <Tooltip content={<Tip lines={(d) => [[`${d.household} · ${d.is_simulated ? "simulated" : "real"}`, ""], ["At", `${f(d.liters_used, 0)} L used`], ["Predicted left", `${f(d.liters_left, 0)} L`], ["Actually left", `${f(d.true_left, 0)} L`], ["Band", d.band_lo == null ? "–" : `${f(d.band_lo, 0)}–${f(d.band_hi, 0)} L`]]} />} />
            <Scatter data={data} animationDuration={900}>
              <ErrorBar dataKey="err" direction="y" width={0} stroke="var(--chart-1)" strokeOpacity={0.35} />
              {data.map((p, i) => <Cell key={i} fill={p.inBand ? "var(--chart-1)" : "var(--chart-3)"} />)}
            </Scatter>
          </ComposedChart>
        </ChartBox>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- detection and diagnosis
function Detect({ t }: { t: Table }) {
  const rows = [...t.rows].sort((a, b) => b.detect_within_30L_oring - a.detect_within_30L_oring);
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ChartBox title="Caught within 30 L, and false alarms" sub={t.run}>
        <BarChart data={rows} margin={{ left: 0, right: 8 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="detector" {...AX} />
          <YAxis {...AX} tickFormatter={(v) => pct(v)} domain={[0, 1]} width={44} />
          <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.5 }} content={<Tip lines={(d) => [[d.detector, ""], ["Cut O-ring caught", pct(d.detect_within_30L_oring)], ["Bypass caught", pct(d.detect_within_30L_bypass)], ["False alarms", pct(d.false_alarm_rate_healthy, 1)]]} />} />
          <Legend wrapperStyle={{ fontSize: 12.5 }} />
          <Bar name="Cut O-ring caught" dataKey="detect_within_30L_oring" fill="var(--chart-1)" radius={[3, 3, 0, 0]} animationDuration={900} />
          <Bar name="Bypass caught" dataKey="detect_within_30L_bypass" fill="var(--chart-4)" radius={[3, 3, 0, 0]} animationDuration={900} />
          <Bar name="False alarms (healthy)" dataKey="false_alarm_rate_healthy" fill="var(--chart-3)" radius={[3, 3, 0, 0]} animationDuration={900} />
        </BarChart>
      </ChartBox>
      <ChartBox title="How fast: median liters until the alarm" sub="Shorter is faster">
        <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 24 }}>
          <CartesianGrid stroke="var(--border)" horizontal={false} />
          <XAxis type="number" {...AX} unit=" L" />
          <YAxis type="category" dataKey="detector" {...AX} width={80} />
          <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.5 }} content={<Tip lines={(d) => [[d.detector, ""], ["Cut O-ring", `${f(d.median_delay_L_oring)} L`], ["Bypass", `${f(d.median_delay_L_bypass)} L`]]} />} />
          <Legend wrapperStyle={{ fontSize: 12.5 }} />
          <Bar name="Cut O-ring" dataKey="median_delay_L_oring" fill="var(--chart-1)" radius={[0, 3, 3, 0]} animationDuration={900} />
          <Bar name="Bypass" dataKey="median_delay_L_bypass" fill="var(--chart-4)" radius={[0, 3, 3, 0]} animationDuration={900} />
        </BarChart>
      </ChartBox>
    </div>
  );
}

const CLASSES = [["F1_healthy", "Healthy"], ["F1_organics_breakthrough", "Organics"], ["F1_particle_breakthrough", "Particles"], ["F1_clogged", "Clogged"], ["F1_bypass", "Bypass"]];
const SENS = [["optics (IR scatter)", "IR optics"], ["fluorescence 365 nm", "Fluorescence"], ["pressure + flow", "Pressure + flow"], ["liters", "Liters"]];
const MCOL: Record<string, string> = { "Random forest": "var(--chart-1)", "Gradient boosting": "var(--chart-2)", "Logistic regression": "var(--chart-4)" };
const mcol = (m: string, i: number) => MCOL[m] ?? ["var(--chart-1)", "var(--chart-4)", "var(--chart-2)"][i % 3];
function Diagnose({ t, imp }: { t: Table; imp: Table }) {
  const [regime, setRegime] = useState<"plan" | "big">("plan");
  const models = t.rows.filter((r) => r.regime === regime);
  const byClass = CLASSES.map(([k, n]) => ({ cls: n, ...Object.fromEntries(models.map((m) => [m.model, m[k]])) }));
  const im = imp.rows.filter((r) => r.regime === regime);
  const bySensor = SENS.map(([k, n]) => ({ sensor: n, ...Object.fromEntries(im.map((m) => [m.model, m[k]])) }));
  return (
    <div className="grid gap-4">
      <Tabs value={regime} onValueChange={(v) => setRegime(v as "plan" | "big")}><TabsList>
        <TabsTrigger value="plan">Trained on our planned 7 cartridges</TabsTrigger><TabsTrigger value="big">Trained on 70</TabsTrigger></TabsList></Tabs>
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartBox title="How well each failure type is named" sub="F1 per class">
          <BarChart data={byClass} margin={{ left: 0, right: 8 }}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="cls" {...AX} />
            <YAxis {...AX} domain={[0, 1]} width={36} />
            <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.5 }} content={<Tip lines={(d) => [[d.cls, ""], ...models.map((m) => [m.model, f(d[m.model], 2)] as [string, string])]} />} />
            <Legend wrapperStyle={{ fontSize: 12.5 }} />
            {models.map((m, i) => <Bar key={m.model} dataKey={m.model} fill={mcol(m.model, i)} radius={[3, 3, 0, 0]} animationDuration={900} />)}
          </BarChart>
        </ChartBox>
        <ChartBox title="Which sensors it relies on" sub="Drop in score when that sensor's data is shuffled. Bigger = more important.">
          <BarChart data={bySensor} layout="vertical" margin={{ left: 4, right: 16 }}>
            <CartesianGrid stroke="var(--border)" horizontal={false} />
            <XAxis type="number" {...AX} />
            <YAxis type="category" dataKey="sensor" {...AX} width={110} />
            <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.5 }} content={<Tip lines={(d) => [[d.sensor, ""], ...im.map((m) => [m.model, f(d[m.model], 3)] as [string, string])]} />} />
            <Legend wrapperStyle={{ fontSize: 12.5 }} />
            {im.map((m, i) => <Bar key={m.model} dataKey={m.model} fill={mcol(m.model, i)} radius={[0, 3, 3, 0]} animationDuration={900} />)}
          </BarChart>
        </ChartBox>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- report
export function Report({ md, more = "Read the full report" }: { md: string; more?: string }) {
  const html = useMemo(() => marked.parse(md, { async: false }) as string, [md]);
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className={cn("report relative overflow-hidden", !open && "max-h-[480px]")}>
        <div dangerouslySetInnerHTML={{ __html: html }} />
        {!open && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-card to-transparent" />}
      </div>
      <button onClick={() => setOpen((o) => !o)} className="mt-3 rounded-md border px-3 py-1.5 text-[13px] font-medium hover:bg-accent">{open ? "Show less" : more}</button>
    </div>
  );
}
