import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, AlertTriangle, ArrowUpRight, BookOpen, Box, BrainCircuit, ChevronDown, ChevronLeft, ChevronRight, Database, Gauge, House, KeyRound, Moon, Move3d, Radio, Sun, Timer, Waves } from "lucide-react";
import { ModelsPage } from "@/Models";
import { DataHub } from "@/DataHub";
import { DocsPage } from "@/Docs";
import { Guide } from "@/components/Guide";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Spotlight } from "@/components/Spotlight";
import { Switch } from "@/components/ui/switch";
import { Kbd } from "@/components/ui/kbd";
import { reduced, useDrawChart, useIntro, useScrollReveal } from "@/lib/anim";
import { animate, splitText, stagger as aStagger, svg } from "animejs";
import type { MetricCfg, Series3D } from "@/components/Scene3D";
const Chart3D = lazy(() => import("@/components/Scene3D").then((m) => ({ default: m.Chart3D })));
import { MetricArea, PredictionChart } from "@/components/Charts";
import { fmt, pairs, parseDetail, strayFor, REMOVAL_LINE, setAccessCode, statusOf, type Cartridge, type Point, type Prediction } from "@/lib/api";
import { useMonitor, type PerCart } from "@/lib/useMonitor";
import { cn } from "@/lib/utils";

const RECENT = 6;   // filters drawn in 3D unless "Show all" is on
const headline = (status: string, left?: number | null) =>
  status === "Healthy" ? `This filter is working.${left == null ? "" : ` About ${fmt(left)} liters left.`}`
  : status === "Replace soon" ? `Replace this filter soon.${left == null ? "" : ` About ${fmt(left)} liters left.`}`
  : status === "Replace now" ? "Replace this filter now."
  : status === "Failed" ? "This filter failed." : "This filter is finished.";
const ease = [0.16, 1, 0.3, 1] as const;
const rise = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease } } };
const stagger = { show: { transition: { staggerChildren: 0.06 } } };

// ------------------------------------------------------------------ theme
function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try { localStorage.setItem("fm-theme", dark ? "dark" : "light"); } catch { /* ignore */ }
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

function ThemeToggle({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "t" && !(e.target instanceof HTMLInputElement) && !e.metaKey && !e.ctrlKey) toggle();
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [toggle]);
  return (
    <Tooltip><TooltipTrigger asChild>
    <Button variant="outline" size="icon" onClick={toggle} aria-label="Switch light or dark mode" className="relative overflow-hidden">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={dark ? "m" : "s"} initial={{ y: -18, opacity: 0, rotate: -60 }} animate={{ y: 0, opacity: 1, rotate: 0 }}
          exit={{ y: 18, opacity: 0, rotate: 60 }} transition={{ duration: 0.25 }}>
          {dark ? <Moon /> : <Sun />}
        </motion.span>
      </AnimatePresence>
    </Button>
    </TooltipTrigger><TooltipContent className="flex items-center gap-2">Light / dark <Kbd>T</Kbd></TooltipContent></Tooltip>
  );
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid size-8 place-items-center rounded-md border bg-card">
        <svg data-anim="logo" viewBox="0 0 24 24" className="size-5"><path d="M3 17 L8 9 L12 13 L16 6 L21 10" fill="none" stroke="var(--primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </div>
      <div className="leading-tight">
        <div data-anim="title" className="text-sm font-semibold tracking-tight">FM-1 Filter Monitor</div>
        <div className="text-[12.5px] text-muted-foreground">filter end-of-life, measured</div>
      </div>
    </div>
  );
}

function LiveDot({ live, updatedAt }: { live: string; updatedAt: Date | null }) {
  const color = live === "live" ? "var(--ok)" : live === "error" ? "var(--bad)" : "var(--muted-foreground)";
  return (
    <div className="hidden items-center gap-2 text-xs text-muted-foreground md:flex">
      <span className="relative flex size-2">
        {live === "live" && <motion.span className="absolute inset-0" style={{ background: color }}
          animate={{ scale: [1, 2.6], opacity: [0.6, 0] }} transition={{ duration: 1.8, repeat: Infinity }} />}
        <span className="relative size-2" style={{ background: color }} />
      </span>
      <span className="num text-[12.5px]">{live === "live" ? `Live · ${updatedAt?.toLocaleTimeString() ?? ""}` : live === "error" ? "Reconnecting…" : "Connecting…"}</span>
    </div>
  );
}

// ------------------------------------------------------------------ 3D metrics
function metricCfgs(all: Point[], preds: Prediction[][]): Record<string, MetricCfg & { title: string; desc: string }> {
  const dps = all.map((p) => p.dp).filter((v): v is number => v != null);
  const afs = all.map((p) => p.after).filter((v): v is number => v != null);
  const lefts = preds.flat().flatMap((p) => [p.liters_left, p.band_hi]).filter((v): v is number => v != null);
  // robust floor: 3rd percentile, so one dip does not squash every ribbon
  const rs = all.map((p) => p.removal).filter((v): v is number => v != null).sort((a, b) => a - b);
  const minR = Math.min(0.75, rs.length ? rs[Math.floor(rs.length * 0.03)] : 0.7);
  return {
    removal: { key: "removal", title: "Dirt caught", desc: "Each ribbon is one filter. Higher is better. Below the red line, replace it.",
      yLabel: "Dirt caught", yMin: Math.max(0, Math.floor(minR * 20) / 20 - 0.05), yMax: 1, yFmt: (v) => fmt(v * 100, 0) + "%",
      threshold: { y: REMOVAL_LINE, label: "85% line" }, good: (t) => t },
    dp: { key: "dp", title: "Clogging", desc: "Higher means the filter is more clogged.",
      yLabel: "ΔP", yMin: 0, yMax: Math.max(1, ...dps) * 1.05, yFmt: (v) => fmt(v, 1), good: (t) => 1 - t },
    after: { key: "after", title: "Dirt getting through", desc: "Lower is better. A sudden spike means a burst of dirt or a test failure.",
      yLabel: "Scatter", yMin: 0, yMax: Math.max(1, ...afs) * 1.05, yFmt: (v) => fmt(v, 0), good: (t) => 1 - Math.min(1, t * 2.2) },
    left: { key: "left", title: "Liters left", desc: "The computer's guess of water left, as each filter got older.",
      yLabel: "Liters left", yMin: 0, yMax: Math.max(50, ...lefts), yFmt: (v) => fmt(v, 0) + " L", good: (t) => Math.min(1, t * 2.5) },
  };
}

// ------------------------------------------------------------------ app
export default function App() {
  const { dark, toggle } = useTheme();
  const m = useMonitor();
  const [cid, setCid] = useState<string | null>(null);
  const [metric, setMetric] = useState("removal");
  const [code, setCode] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [details, setDetails] = useState(false);

  const carts = m.detail?.cartridges ?? [];
  useEffect(() => {
    if (!carts.length) { setCid(null); return; }
    if (!cid || !carts.some((c) => c.id === cid)) setCid((carts.find((c) => c.status === "active") ?? carts[carts.length - 1]).id);
  }, [carts, cid]);

  const per = useMemo(() => Object.fromEntries(carts.map((c) => [c.id, pairs(m.data[c.id]?.readings ?? [], strayFor(c))])), [carts, m.data]);
  const cart = carts.find((c) => c.id === cid) ?? carts.find((c) => c.status === "active") ?? carts[carts.length - 1] ?? null;
  const d: PerCart = (cart && m.data[cart.id]) || { readings: [], events: [], preds: [] };
  const P = (cart && per[cart.id]) || [];
  const lastPred = d.preds[d.preds.length - 1] ?? cart?.latest_prediction ?? null;
  const removal = P[P.length - 1]?.removal ?? lastPred?.current_removal ?? null;   // measured, same as the chart
  const status = cart ? statusOf(cart, lastPred, removal) : null;
  const used = lastPred?.liters_used ?? P[P.length - 1]?.liters ?? null;
  const device = m.detail?.devices.find((x) => x.id === cart?.device_id);
  const alerts = d.events.filter((e) => e.type === "alert").map((e) => Number(parseDetail(e.detail).liters)).filter((x) => !Number.isNaN(x));

  const cfgs = useMemo(() => metricCfgs(Object.values(per).flat(), carts.map((c) => m.data[c.id]?.preds ?? [])), [per, carts, m.data]);
  const cfg = cfgs[metric];
  const recent = new Set(carts.slice(-RECENT).map((c) => c.id));
  // fetch history only for what is on screen
  const onScreen = carts.filter((c) => showAll || c.id === cart?.id || recent.has(c.id)).map((c) => c.id);
  useEffect(() => { m.load(onScreen); }, [onScreen.join(), m.updatedAt]);
  const series: Series3D[] = carts.map((c, i) => ({
    id: c.id, label: `#${i + 1}`, selected: c.id === cart?.id,
    points: metric === "left"
      ? (m.data[c.id]?.preds ?? []).filter((p) => p.liters_left != null).map((p) => ({ x: p.liters_used, y: p.liters_left! }))
      : (per[c.id] ?? []).filter((p) => p[metric as keyof Point] != null).map((p) => ({ x: p.liters, y: p[metric as keyof Point] as number })),
  })).filter((s) => showAll || s.selected || recent.has(s.id));
  const index = carts.findIndex((c) => c.id === cart?.id);
  const statusAt = (c: Cartridge) => statusOf(c, m.data[c.id]?.preds.at(-1) ?? c.latest_prediction, per[c.id]?.at(-1)?.removal);

  const viewOf = () => (location.hash === "#models" ? "models" : location.hash === "#hub" ? "hub" : location.hash === "#docs" ? "docs" : "live") as "live" | "models" | "hub" | "docs";
  const [view, setView] = useState(viewOf);
  useEffect(() => {
    const on = () => setView(viewOf());
    addEventListener("hashchange", on); return () => removeEventListener("hashchange", on);
  }, []);
  const headerRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [spin, setSpin] = useState(false);
  useIntro(headerRef);
  useScrollReveal(mainRef, `${cart?.id}-${details}`);

  const unlock = async (e: React.FormEvent) => { e.preventDefault(); if (!code.trim()) return; setAccessCode(code); setCode(""); await m.reload(); };

  return (
    <TooltipProvider delayDuration={150}>
      <header ref={headerRef} className="top-0 z-40 border-b md:sticky bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center gap-3 px-5 py-3">
          <Logo />
          <div className="mx-2 hidden h-6 w-px bg-border sm:block" />
          <nav data-anim="ctl" className="flex max-w-full items-center overflow-x-auto whitespace-nowrap rounded-md border bg-muted/60 p-0.5 text-[13.5px]" aria-label="Pages">
            {([["live", "Live data", Radio], ["models", "Models", BrainCircuit], ["hub", "Data hub", Database], ["docs", "Docs", BookOpen]] as const).map(([k, label, I]) => (
              <a key={k} href={`#${k}`} aria-current={view === k ? "page" : undefined}
                className={cn("relative flex h-8 items-center gap-1.5 rounded-[4px] px-3 font-medium transition-colors",
                  view === k ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {view === k && <motion.span layoutId="nav" className="absolute inset-0 rounded-[4px] bg-background shadow-sm dark:bg-input/50" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                <I className="relative size-3.5" /><span className="relative">{label}</span>
              </a>
            ))}
            <a href="/twin/" className="flex h-8 items-center gap-1 rounded-[4px] px-3 font-medium text-muted-foreground transition-colors hover:text-foreground">3D twin <ArrowUpRight className="size-3.5" /></a>
          </nav>
          {view === "live" && <div data-anim="ctl" className="relative">
          <House className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Select value={m.hid ?? undefined} onValueChange={(v) => m.setHid(v)}>
            <SelectTrigger className="w-[240px] pl-8"><SelectValue placeholder="Household" /></SelectTrigger>
            <SelectContent>
              {m.households.map((h) => <SelectItem key={h.id} value={h.id}>
                <span className="flex items-center gap-2">{h.name}{h.is_demo ? <span className="rounded-[3px] border px-1 font-mono text-[10px] text-muted-foreground">DEMO</span> : null}</span>
              </SelectItem>)}
            </SelectContent>
          </Select>
          </div>}
          <div className="flex-1" />
          <div data-anim="ctl"><Guide /></div>
          {view === "live" && <form data-anim="ctl" onSubmit={unlock} className="flex -space-x-px">
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Access code" className="w-40 rounded-r-none pl-8 focus-visible:z-10" autoComplete="off" />
            </div>
            <Button variant="outline" type="submit" className="rounded-l-none focus-visible:z-10">Unlock</Button>
          </form>}
          <div data-anim="ctl"><LiveDot live={m.live} updatedAt={m.updatedAt} /></div>
          <div data-anim="ctl"><ThemeToggle dark={dark} toggle={toggle} /></div>
        </div>
      </header>

      <main ref={mainRef} className="mx-auto max-w-[1320px] px-5 pt-5 pb-16">
        {view === "models" ? <ModelsPage /> : view === "hub" ? <DataHub /> : view === "docs" ? <DocsPage /> : <>
        {m.error && !m.detail && (
          <Card className="mb-5 border-bad/40"><CardContent className="pt-4 text-sm">Could not reach the API ({m.error}).</CardContent></Card>
        )}

        {/* filter picker */}
        {cart && (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <Button variant="outline" size="icon" aria-label="Older filter" disabled={index <= 0} onClick={() => setCid(carts[index - 1].id)}><ChevronLeft /></Button>
            <Select value={cart.id} onValueChange={setCid}>
              <SelectTrigger className="w-[260px]" aria-label="Choose a filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                {carts.map((c, i) => <SelectItem key={c.id} value={c.id}>Filter {i + 1} of {carts.length} · {statusAt(c).label}</SelectItem>).reverse()}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" aria-label="Newer filter" disabled={index >= carts.length - 1} onClick={() => setCid(carts[index + 1].id)}><ChevronRight /></Button>
            {index < carts.length - 1 && <Button variant="ghost" onClick={() => setCid(carts[carts.length - 1].id)}>Jump to newest</Button>}
          </div>
        )}

        {cart && status && (
          <div className="mb-5">
            <h1 className="text-2xl font-semibold tracking-tight">{headline(status.label, lastPred?.liters_left)}</h1>
            <p className="mt-1 text-[15px] text-muted-foreground">
              {removal == null ? "No measurement for this filter yet." : `${cart.status === "active" ? "It is" : "At the end it was"} catching ${fmt(removal * 100)}% of the dirt. Replace a filter when this drops below ${REMOVAL_LINE * 100}%.`}
            </p>
          </div>
        )}

        <AnimatePresence>
          {cart?.is_simulated ? (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
              className="mb-5 flex items-center gap-2.5 rounded-md border border-warn/30 bg-warn/5 px-4 py-2.5 text-[13.5px] text-muted-foreground">
              <AlertTriangle className="size-4 shrink-0 text-warn" />
              <span><span className="font-semibold text-foreground">Practice data.</span> A computer program made these numbers up. They are not from a real filter.</span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {cart && (
          <motion.div variants={stagger} initial="hidden" animate="show" className="grid grid-cols-1 gap-5">
            {/* hero: status + 3D */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <motion.div key={cart.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }} className="min-w-0 lg:col-span-4">
                <Spotlight className="h-full"><Card className="h-full">
                  <CardHeader>
                    <div>
                      <CardDescription>Status</CardDescription>
                      <div className="mt-2">{status && <RollBadge tone={status.tone} label={status.label} />}</div>
                    </div>
                    <div className="text-right text-[13px] text-muted-foreground">
                      <div>{cart.model}</div>
                      <div className="num">rated {fmt(cart.rated_l)} L</div>
                    </div>
                  </CardHeader>
                  <CardContent className="mt-6 flex flex-col gap-6">
                    <div>
                      <div className="text-[13px] text-muted-foreground">Liters left (model)</div>
                      <div className="dots-bg num -mx-2 mt-2 rounded-md px-2 py-2 text-7xl font-semibold tracking-tighter">
                        {lastPred?.liters_left == null ? <span className="text-4xl text-muted-foreground">n/a</span> : <>
                          <AnimatedNumber value={lastPred.liters_left} /><span className="ml-1.5 text-2xl font-normal text-muted-foreground">L</span></>}
                      </div>
                      <RangeBar status={cart.status} lo={lastPred?.band_lo} hi={lastPred?.band_hi} mid={lastPred?.liters_left} max={Math.max(cart.rated_l * 1.5, lastPred?.band_hi ?? 0)} />
                    </div>
                    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border">
                      <Stat icon={<Waves />} label="Dirt caught now" tip="Latest measured value: 1 − scatter after ÷ scatter before. Alarm below 85%."
                        value={<AnimatedNumber value={removal == null ? null : removal * 100} decimals={1} suffix="%" />}
                        tone={removal != null && removal < REMOVAL_LINE ? "bad" : undefined} />
                      <Stat icon={<Gauge />} label="Liters used" value={<AnimatedNumber value={used} />} />
                      <Stat icon={<Timer />} label="Fail in next 50 L" tip="Model probability the cartridge crosses the line within 50 L."
                        value={lastPred?.p_fail_next_50l == null ? "–" : <AnimatedNumber value={lastPred.p_fail_next_50l * 100} suffix="%" />} />
                      <Stat icon={<Activity />} label="Alerts" value={<AnimatedNumber value={alerts.length} />} />
                    </div>
                    <div className="flex items-center justify-between text-[13px] text-muted-foreground">
                      <span className="flex items-center gap-1.5"><Box className="size-3.5" />{device?.label ?? "–"}</span>
                      <span>last seen {device?.last_seen ? new Date(device.last_seen).toLocaleString() : "never"}</span>
                    </div>
                    <Button asChild variant="outline" className="w-full justify-between">
                      <a href={`/twin/?hh=${m.hid}&live=${cart.id}`}>Open this filter in the 3D twin <ArrowUpRight /></a>
                    </Button>
                  </CardContent>
                </Card></Spotlight>
              </motion.div>

              <motion.div variants={rise} className="min-w-0 lg:col-span-8">
                <Spotlight className="h-full"><Card className="h-full overflow-hidden">
                  <CardHeader className="flex-wrap gap-3">
                    <div>
                      <CardTitle>{cfg.title} · {showAll ? `all ${carts.length} filters` : "newest filters"}</CardTitle>
                      <CardDescription>{cfg.desc} Click a ribbon to open that filter.</CardDescription>
                    </div>
                    <Tabs value={metric} onValueChange={setMetric}>
                      <TabsList className="h-auto max-w-full flex-wrap">
                        <TabsTrigger value="removal"><Waves />Dirt caught</TabsTrigger>
                        <TabsTrigger value="dp"><Gauge />Clogging</TabsTrigger>
                        <TabsTrigger value="after"><Activity />Getting through</TabsTrigger>
                        <TabsTrigger value="left"><Timer />Liters left</TabsTrigger>
                      </TabsList>
                    </Tabs>
                  </CardHeader>
                  <div className="relative h-[430px] grid-bg">
                    <Suspense fallback={<div className="grid h-full place-items-center text-xs text-muted-foreground">Loading 3D…</div>}>
                      <Chart3D series={series} cfg={cfg} dark={dark} onSelect={setCid} autoRotate={spin} />
                    </Suspense>
                    <div className="absolute right-4 bottom-3 left-4 flex w-fit flex-wrap items-center gap-3 rounded-md border bg-background/90 px-3 py-1.5 text-[12.5px] text-muted-foreground">
                      <Move3d className="size-3.5" /><span>drag to orbit · scroll to zoom</span>
                      <span className="h-3 w-px bg-border" />
                      {carts.length > RECENT && <>
                        <label className="flex cursor-pointer items-center gap-2">Show all {carts.length} <Switch checked={showAll} onCheckedChange={setShowAll} /></label>
                        <span className="h-3 w-px bg-border" />
                      </>}
                      <label className="flex cursor-pointer items-center gap-2">Auto-rotate <Switch checked={spin} onCheckedChange={setSpin} /></label>
                    </div>
                  </div>
                </Card></Spotlight>
              </motion.div>
            </div>

            <Button variant="outline" className="justify-self-start" aria-expanded={details} onClick={() => setDetails((v) => !v)}>
              <ChevronDown className={cn("transition-transform", details && "rotate-180")} />{details ? "Hide technical details" : "Show technical details"}
            </Button>

            {details && <>
            {/* precise 2D charts */}
            <div className="grid gap-5 md:grid-cols-2">
              <ChartCard draw={`rem-${cart.id}-${P.length}`} title="Particle removal" desc={`Falling toward the dashed line means breakthrough. 1 − (after − stray) ÷ (before − stray), stray = ${strayFor(cart)} counts.`}>
                <MetricArea id="rem" data={P.filter((p) => p.removal != null)} dataKey="removal" color="var(--chart-1)" pct
                  threshold={{ y: REMOVAL_LINE, label: "85% line" }} alerts={alerts} yDomain={[(min: number) => Math.max(0, Math.floor(min * 10) / 10), 1]} />
              </ChartCard>
              <ChartCard draw={`pred-${cart.id}-${d.preds.length}`} title="Liters left (model prediction)" desc="Shaded band is the calibrated likely range. It should tighten with age.">
                <PredictionChart data={d.preds.filter((p) => p.liters_left != null).map((p) => ({
                  liters: p.liters_used, left: p.liters_left, band: p.band_lo != null && p.band_hi != null ? [p.band_lo, p.band_hi] : null }))} />
              </ChartCard>
              <ChartCard draw={`dp-${cart.id}-${P.length}`} title="Pressure drop across filter" desc="Inlet minus outlet pressure. A rising drop means clogging.">
                <MetricArea id="dp" data={P.filter((p) => p.dp != null)} dataKey="dp" color="var(--chart-2)" digits={1} />
              </ChartCard>
              <ChartCard draw={`aft-${cart.id}-${P.length}`} title="Scatter after the filter" desc="Raw IR scatter downstream. Rising means more particles getting through.">
                <MetricArea id="aft" data={P.filter((p) => p.after != null)} dataKey="after" color="var(--chart-3)" alerts={alerts} />
              </ChartCard>
            </div>

            <motion.div data-reveal>
              <Card>
                <CardHeader><div><CardTitle>Events</CardTitle><CardDescription>Change-detector alerts, installs, caused failures and notes</CardDescription></div></CardHeader>
                <CardContent className="mt-3">
                  <Timeline events={d.events} />
                </CardContent>
              </Card>
            </motion.div>
            </>}
          </motion.div>
        )}

        {!cart && m.detail && <div className="py-24 text-center text-sm text-muted-foreground">This household has no cartridges yet.</div>}
        </>}

        {view === "live" && <p className="mt-8 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
          Status labels use display rules (85% removal line, 50 L warning), not the model. Liters left comes from the calibrated
          ensemble trained on past cartridges. Data refreshes every 10 seconds.
        </p>}
      </main>
    </TooltipProvider>
  );
}

// ------------------------------------------------------------------ pieces
function ChartCard({ title, desc, draw, children }: { title: string; desc: string; draw: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useDrawChart(ref, draw);
  return (
    <div data-reveal ref={ref}>
      <Spotlight><Card>
        <CardHeader><div><CardTitle>{title}</CardTitle><CardDescription>{desc}</CardDescription></div></CardHeader>
        <CardContent className="mt-2">{children}</CardContent>
      </Card></Spotlight>
    </div>
  );
}

function RollBadge({ tone, label }: { tone: "ok" | "warn" | "bad" | "neutral"; label: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el || reduced()) return;
    const { chars } = splitText(el, { chars: { wrap: "clip" } });
    const a = animate(chars, { y: ["110%", "0%"], duration: 600, delay: aStagger(22), ease: "outExpo" });
    return () => { a.revert(); };
  }, [label]);
  return <Badge tone={tone}><span key={label} ref={ref}>{label}</span></Badge>;
}

function Stat({ icon, label, value, tip, tone }: { icon: React.ReactNode; label: string; value: React.ReactNode; tip?: string; tone?: "bad" }) {
  const body = (
    <div className="bg-card px-4 py-3.5">
      <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground [&_svg]:size-4">{icon}{label}</div>
      <div className={cn("num mt-1 text-2xl font-semibold", tone === "bad" && "text-bad")}>{value}</div>
    </div>
  );
  if (!tip) return body;
  return <Tooltip><TooltipTrigger asChild>{body}</TooltipTrigger><TooltipContent>{tip}</TooltipContent></Tooltip>;
}

function RangeBar({ lo, hi, mid, max, status }: { lo?: number | null; hi?: number | null; mid?: number | null; max: number; status: string }) {
  if (lo == null || hi == null || mid == null) return <div className="mt-3 text-[13px] text-muted-foreground">
    {status === "active" ? "No prediction yet. The model runner has not scored this cartridge." : "This filter is finished, so there is no new guess for it."}</div>;
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  return (
    <div className="mt-4">
      <div className="relative h-2 bg-muted">
        <motion.div className="absolute inset-y-0 bg-primary/30" initial={{ left: pct(mid), right: `calc(100% - ${pct(mid)})` }}
          animate={{ left: pct(lo), right: `calc(100% - ${pct(hi)})` }} transition={{ duration: 1, ease }} />
        <motion.div className="absolute -top-1 h-4 w-0.5 bg-primary" initial={{ left: "0%" }} animate={{ left: pct(mid) }} transition={{ duration: 1, ease }} />
      </div>
      <div className="num mt-2 flex justify-between text-[12.5px] text-muted-foreground">
        <span>0</span><span>likely {fmt(lo)}–{fmt(hi)} L</span><span>{fmt(max)}</span>
      </div>
    </div>
  );
}

function Timeline({ events }: { events: { ts: string; type: string; detail: string }[] }) {
  if (!events.length) return <div className="py-6 text-center text-xs text-muted-foreground">No events</div>;
  const tone: Record<string, string> = { alert: "var(--warn)", caused_failure: "var(--bad)", install: "var(--ok)", remove: "var(--muted-foreground)", note: "var(--primary)" };
  return (
    <ol className="relative ml-1 border-l">
      {events.slice().reverse().slice(0, 14).map((e, i) => {
        const det = Object.entries(parseDetail(e.detail)).map(([k, v]) => `${k}: ${typeof v === "number" ? fmt(v, 2) : String(v)}`).join(" · ");
        return (
          <motion.li key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="relative pb-3.5 pl-5 last:pb-0">
            <span className="absolute top-1.5 -left-[4.5px] size-2" style={{ background: tone[e.type] ?? "var(--muted-foreground)" }} />
            <div className="flex flex-wrap items-baseline gap-x-3 text-[14.5px]">
              <span className="font-medium capitalize">{e.type.replace("_", " ")}</span>
              <span className="num text-[13px] text-muted-foreground">{new Date(e.ts).toLocaleString()}</span>
            </div>
            {det && <div className="num mt-0.5 text-[13px] text-muted-foreground">{det}</div>}
          </motion.li>
        );
      })}
    </ol>
  );
}
