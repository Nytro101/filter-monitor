import { useEffect, useMemo, useRef, useState } from "react";
import { marked } from "marked";
import { AlertTriangle, BrainCircuit, FileText, Radar, Stethoscope } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Spotlight } from "@/components/Spotlight";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { useScrollReveal } from "@/lib/anim";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------- data (copied from models/ at build time)
type Row = Record<string, string>;
function parseCsv(text: string): Row[] {
  const lines: string[][] = [];
  let cur: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ",") { cur.push(cell); cell = ""; }
    else if (ch === "\n") { cur.push(cell); lines.push(cur); cur = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || cur.length) { cur.push(cell); lines.push(cur); }
  const [head, ...rows] = lines.filter((l) => l.some((c) => c !== ""));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}
async function getText(p: string) { const r = await fetch(`/models/${p}`); if (!r.ok) throw new Error(p); return r.text(); }

type Data = { report: string; real: Row[]; sim: Row[]; detect: Row[]; diag: Row[]; groups: Row[] };
function useModelData() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    Promise.all(["Model_Report.md", "real_scores.csv", "sim_scores.csv", "detect_scores.csv", "diagnose_scores.csv", "diagnose_group_importance.csv"].map(getText))
      .then(([report, real, sim, detect, diag, groups]) =>
        setD({ report, real: parseCsv(real), sim: parseCsv(sim), detect: parseCsv(detect), diag: parseCsv(diag), groups: parseCsv(groups) }))
      .catch((e) => setErr(String(e)));
  }, []);
  return { d, err };
}

const SCEN: Record<string, string> = {
  small6: "Train on 6 filters (like our experiment)",
  small6_cens: "6 filters, none failed yet",
  loo49: "Train on 49 filters",
  official_train6: "Official test split, 6 training filters",
  official_train50: "Official test split, 50 training filters",
  plan6: "Planned experiment (6 cartridges)",
  skewed_plan6: "Planned experiment, skewed lives",
  full6: "6 cartridges, all run to failure",
  many30: "30 cartridges",
};
const n = (s?: string) => (s == null || s === "" ? NaN : Number(s));
const f1 = (v: number, d = 1) => (Number.isNaN(v) ? "–" : v.toFixed(d));
const BEST = "Ensemble (Hier. Bayes + boosting) (calibrated)";

// ---------------------------------------------------------------- page
export function ModelsPage() {
  const { d, err } = useModelData();
  const root = useRef<HTMLDivElement>(null);
  useScrollReveal(root, d ? 1 : 0);
  if (err) return <div className="py-24 text-center text-sm text-muted-foreground">Could not load the model results ({err}).</div>;
  if (!d) return <div className="py-24 text-center text-sm text-muted-foreground">Loading model results…</div>;

  const row = (rows: Row[], sc: string, m: string) => rows.find((r) => r.scenario === sc && r.model === m);
  const ens = row(d.real, "small6", BEST), timer = row(d.real, "small6", "Timer (fleet life)");
  const cens = row(d.real, "small6_cens", "Ensemble (Hier. Bayes + boosting)") ?? row(d.real, "small6_cens", BEST);
  const bocpd = d.detect.find((r) => r.detector === "BOCPD");

  return (
    <div ref={root} className="grid gap-5">
      <div data-reveal className="flex items-start gap-2.5 rounded-md border border-warn/30 bg-warn/5 px-4 py-2.5 text-[13.5px] text-muted-foreground">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
        <span>
          <span className="font-semibold text-foreground">These are method-selection results, not the project's final results.</span>{" "}
          The real data set is air filters (clogging only). Simulator scores were used to choose methods and are never reported as accuracy.
          Final accuracy will come from real cartridges, leaving one cartridge out at a time.
        </span>
      </div>

      {/* headline */}
      <div data-reveal className="grid gap-5 lg:grid-cols-12">
        <Spotlight className="lg:col-span-5"><Card className="h-full">
          <CardHeader><div><CardDescription>Recommended liters-left model</CardDescription>
            <div className="mt-1.5 text-2xl font-semibold tracking-tight">Calibrated ensemble</div></div>
            <BrainCircuit className="size-6 text-primary" /></CardHeader>
          <CardContent className="mt-3 text-[14px] leading-relaxed text-muted-foreground">
            A hierarchical Bayesian physics model averaged with gradient boosting, with its uncertainty band calibrated on past cartridges.
            When no training cartridge has failed yet, it falls back to the physics model alone.
          </CardContent>
        </Card></Spotlight>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:col-span-7">
          <Big label="Error, real filters, 6 to train" value={n(ens?.MAE_pct_life)} suffix="%" d={1} note="of filter life" />
          <Big label="Timer (what filters do today)" value={n(timer?.MAE_pct_life)} suffix="%" d={1} note="of filter life" bad />
          <Big label="90% band held the truth" value={n(ens?.cover90) * 100} suffix="%" d={0} note="target 90%" />
          <Big label="No failures seen yet" value={n(cens?.MAE_pct_life)} suffix="%" d={1} note="error; boosting and timer cannot run" />
        </div>
      </div>

      <Section icon={<BrainCircuit />} title="Liters left" desc="Error is mean absolute error as % of each filter's life. Coverage is how often the 90% band held the true value.">
        <Bench real={d.real} sim={d.sim} />
      </Section>

      <Section icon={<Radar />} title="Detecting sudden failures (simulated)" desc={`Detectors tuned to the same false-alarm rate on healthy cartridges.${bocpd ? ` BOCPD caught the O-ring cut in a median ${f1(n(bocpd.median_delay_L_oring))} L.` : ""}`}>
        <div className="grid gap-5 lg:grid-cols-2">
          <Figure src="detect.png" alt="Detection delay by detector" />
          <Table rows={d.detect} cols={[
            ["detector", "Detector"], ["false_alarm_rate_healthy", "False alarms", "pct"], ["detect_within_30L_bypass", "Bypass caught ≤30 L", "pct"],
            ["detect_within_30L_oring", "O-ring caught ≤30 L", "pct"], ["median_delay_L_oring", "O-ring delay (L)", "1"]]} best="BOCPD" bestKey="detector" />
        </div>
      </Section>

      <Section icon={<Stethoscope />} title="Diagnosing the failure type (simulated)" desc="Which failure is happening: healthy, organics or particle breakthrough, clogged, or bypass. Importance is grouped by sensor.">
        <div className="grid gap-5 lg:grid-cols-2">
          <Figure src="diagnose.png" alt="Confusion matrix and sensor importance" />
          <div className="grid content-start gap-5">
            <Table rows={d.diag.filter((r) => r.regime === "plan")} cols={[
              ["model", "Model (planned data size)"], ["macro_F1", "Macro F1", "2"], ["balanced_acc", "Balanced acc.", "2"], ["F1_bypass", "Bypass F1", "2"]]} />
            <Table rows={d.groups.filter((r) => r.regime === "plan")} cols={[
              ["model", "Sensor importance"], ["optics (IR scatter)", "IR optics", "2"], ["pressure + flow", "Pressure + flow", "2"],
              ["fluorescence 365 nm", "Fluorescence", "2"], ["liters", "Liters", "2"]]} />
          </div>
        </div>
      </Section>

      <Section icon={<FileText />} title="Full model report" desc="The complete write-up from models/Model_Report.md in the repository.">
        <Report md={d.report} />
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------- pieces
function Big({ label, value, suffix, d, note, bad }: { label: string; value: number; suffix: string; d: number; note: string; bad?: boolean }) {
  return (
    <div className="bg-card px-5 py-4">
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className={cn("num mt-1 text-4xl font-semibold tracking-tight", bad && "text-muted-foreground line-through decoration-bad/60 decoration-2")}>
        <AnimatedNumber value={Number.isNaN(value) ? null : value} decimals={d} suffix={suffix} />
      </div>
      <div className="mt-0.5 text-[12.5px] text-muted-foreground">{note}</div>
    </div>
  );
}

function Section({ icon, title, desc, children }: { icon: React.ReactNode; title: string; desc: string; children: React.ReactNode }) {
  return (
    <section data-reveal>
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="mt-0.5 grid size-8 place-items-center rounded-md border bg-muted text-primary [&_svg]:size-4">{icon}</div>
            <div><CardTitle className="text-lg">{title}</CardTitle><CardDescription className="max-w-3xl">{desc}</CardDescription></div>
          </div>
        </CardHeader>
        <CardContent className="mt-4">{children}</CardContent>
      </Card>
    </section>
  );
}

function Figure({ src, alt }: { src: string; alt: string }) {
  return (
    <a href={`/models/figures/${src}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border bg-white p-2 transition-shadow hover:shadow-lg">
      <img src={`/models/figures/${src}`} alt={alt} loading="lazy" className="w-full" />
    </a>
  );
}

function fmtCell(v: string, kind?: string) {
  const x = Number(v);
  if (kind === "pct") return Number.isNaN(x) ? v : `${Math.round(x * 100)}%`;
  if (kind === "1") return Number.isNaN(x) ? v : x.toFixed(1);
  if (kind === "2") return Number.isNaN(x) ? v : x.toFixed(2);
  return v;
}
function Table({ rows, cols, best, bestKey = "model" }: { rows: Row[]; cols: [string, string, string?][]; best?: string; bestKey?: string }) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-[13.5px]">
        <thead><tr className="border-b bg-muted/50 text-left text-muted-foreground">
          {cols.map(([k, h], i) => <th key={k} className={cn("px-3 py-2 font-medium", i && "text-right")}>{h}</th>)}
        </tr></thead>
        <tbody>
          {rows.map((r, j) => {
            const hi = best ? r[bestKey] === best : false;
            return (
              <tr key={j} className={cn("border-b last:border-0", hi && "bg-primary/10")}>
                {cols.map(([k, , kind], i) => <td key={k} className={cn("px-3 py-2", i ? "num text-right" : "font-medium", hi && "font-semibold")}>{fmtCell(r[k], kind)}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Bench({ real, sim }: { real: Row[]; sim: Row[] }) {
  const [src, setSrc] = useState<"real" | "sim">("real");
  const rows = src === "real" ? real : sim;
  const scenarios = useMemo(() => [...new Set(rows.map((r) => r.scenario))].sort((a, b) => Object.keys(SCEN).indexOf(a) - Object.keys(SCEN).indexOf(b)), [rows]);
  const [sc, setSc] = useState("small6");
  const cur = scenarios.includes(sc) ? sc : scenarios[0];
  const list = rows.filter((r) => r.scenario === cur && r.ran !== "0" && r.ran !== "0.0")
    .sort((a, b) => n(a.MAE_pct_life) - n(b.MAE_pct_life));
  const bestRow = list.filter((r) => !Number.isNaN(n(r.MAE_pct_life)))[0];
  const maxMae = 40; // bars cap at 40% of life so the good models stay readable
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={src} onValueChange={(v) => { setSrc(v as "real" | "sim"); setSc(v === "real" ? "small6" : "plan6"); }}>
          <TabsList><TabsTrigger value="real">Real filters (clogging)</TabsTrigger><TabsTrigger value="sim">Simulated (breakthrough)</TabsTrigger></TabsList>
        </Tabs>
        <div className="flex flex-wrap gap-1">
          {scenarios.map((s) => (
            <button key={s} onClick={() => setSc(s)} className={cn("rounded-md border px-2.5 py-1 text-[12.5px] transition-colors",
              s === cur ? "border-primary bg-primary/10 text-foreground" : "text-muted-foreground hover:text-foreground")}>{SCEN[s] ?? s}</button>
          ))}
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-[13.5px]">
            <thead><tr className="border-b bg-muted/50 text-left text-muted-foreground">
              <th className="px-3 py-2 font-medium">Model</th><th className="px-3 py-2 font-medium">Error (% of life)</th>
              <th className="px-3 py-2 text-right font-medium">Coverage</th><th className="px-3 py-2 text-right font-medium">Late</th>
            </tr></thead>
            <tbody>
              {list.map((r) => {
                const mae = n(r.MAE_pct_life), hi = r === bestRow || r.model === BEST;
                return (
                  <tr key={r.model} className={cn("border-b last:border-0", r.model === BEST && "bg-primary/10")}>
                    <td className={cn("px-3 py-2", hi ? "font-semibold" : "font-medium")}>{r.model}</td>
                    <td className="px-3 py-2">
                      {Number.isNaN(mae) ? <span className="text-muted-foreground">cannot run</span> : (
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 bg-muted"><div className={cn("h-full", r.model === BEST ? "bg-primary" : "bg-muted-foreground/50")} style={{ width: `${Math.min(1, mae / maxMae) * 100}%` }} /></div>
                          <span className="num w-10 text-right">{mae.toFixed(1)}</span>
                        </div>)}
                    </td>
                    <td className={cn("num px-3 py-2 text-right", Math.abs(n(r.cover90) - 0.9) <= 0.05 && "text-ok")}>{fmtCell(r.cover90, "pct")}</td>
                    <td className="num px-3 py-2 text-right">{fmtCell(r.late_rate, "pct")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="grid content-start gap-4">
          <Figure src={`${src}_mae.png`} alt="Error by model" />
          <div className="grid grid-cols-2 gap-4">
            <Figure src={`${src}_coverage.png`} alt="Coverage by model" />
            <Figure src={`${src}_band.png`} alt="Example prediction band" />
          </div>
        </div>
      </div>
      <p className="text-[12.5px] text-muted-foreground">Coverage within 5 points of 90% is green. "Late" is the share of predictions that overestimate the life left by more than 10%, the unsafe direction.</p>
    </div>
  );
}

function Report({ md }: { md: string }) {
  const html = useMemo(() => marked.parse(md, { async: false }) as string, [md]);
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className={cn("report relative overflow-hidden", !open && "max-h-[520px]")}>
        <div dangerouslySetInnerHTML={{ __html: html }} />
        {!open && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-card to-transparent" />}
      </div>
      <button onClick={() => setOpen((o) => !o)} className="mt-3 rounded-md border px-3 py-1.5 text-[13px] font-medium hover:bg-accent">
        {open ? "Show less" : "Read the full report"}
      </button>
    </div>
  );
}
