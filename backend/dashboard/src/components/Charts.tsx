import { Area, AreaChart, CartesianGrid, ComposedChart, ErrorBar, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmt } from "@/lib/api";

const axis = { stroke: "var(--muted-foreground)", fontSize: 11, tickLine: false, axisLine: false } as const;

function Tip({ active, payload, label, unit, digits = 1, pct }: any) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p: any) => p.dataKey !== "band");
  const band = payload.find((p: any) => p.dataKey === "band");
  return (
    <div className="rounded-md border bg-popover/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="mb-1 text-muted-foreground num">{fmt(label, 1)} L through cartridge</div>
      {rows.map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <span className="size-2" style={{ background: p.color }} />
          <span className="num font-semibold">{pct ? fmt(p.value * 100, 1) + "%" : fmt(p.value, digits) + (unit ?? "")}</span>
        </div>
      ))}
      {band?.value && <div className="mt-0.5 text-muted-foreground num">range {fmt(band.value[0], 0)}–{fmt(band.value[1], 0)}{unit}</div>}
    </div>
  );
}

function Defs({ id, color }: { id: string; color: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={color} stopOpacity={0.42} />
        <stop offset="100%" stopColor={color} stopOpacity={0} />
      </linearGradient>
      <filter id={id + "-glow"} x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </defs>
  );
}

export function MetricArea({ data, dataKey, color, id, pct, unit, digits, threshold, alerts = [], yDomain }: {
  data: any[]; dataKey: string; color: string; id: string; pct?: boolean; unit?: string; digits?: number;
  threshold?: { y: number; label: string }; alerts?: number[]; yDomain?: [any, any];
}) {
  if (!data.length) return <Empty />;
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 10, right: 8, left: -8, bottom: 0 }}>
        <Defs id={id} color={color} />
        <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
        <XAxis dataKey="liters" type="number" domain={["dataMin", "dataMax"]} {...axis} tickFormatter={(v) => fmt(v)} />
        <YAxis {...axis} width={44} domain={yDomain ?? ["auto", "auto"]} allowDataOverflow={!!yDomain} tickFormatter={(v) => (pct ? fmt(v * 100) + "%" : fmt(v, digits ?? 0))} />
        <Tooltip content={<Tip unit={unit} digits={digits} pct={pct} />} cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }} />
        {threshold && <ReferenceLine y={threshold.y} stroke="var(--bad)" strokeDasharray="5 4"
          label={{ value: threshold.label, position: "insideTopRight", fill: "var(--bad)", fontSize: 11 }} />}
        {alerts.map((x) => <ReferenceLine key={x} x={x} stroke="var(--warn)" strokeDasharray="2 3"
          label={{ value: "alert", position: "insideTopLeft", fill: "var(--warn)", fontSize: 10 }} />)}
        <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} fill={`url(#${id})`} filter={`url(#${id}-glow)`}
          isAnimationActive animationDuration={900} dot={false} activeDot={{ r: 4, strokeWidth: 0, fill: color }} connectNulls />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function PredictionChart({ data: raw }: { data: { liters: number; left: number | null; band: [number, number] | null }[] }) {
  if (!raw.length) return <Empty text="No prediction for this cartridge (the model predicts active cartridges only)" />;
  const one = raw.length === 1;
  const data = raw.map((d) => ({ ...d, err: d.band && d.left != null ? [d.left - d.band[0], d.band[1] - d.left] : null }));
  return (
    <ResponsiveContainer width="100%" height={220}>
      <ComposedChart data={data} margin={{ top: 10, right: 8, left: -8, bottom: 0 }}>
        <Defs id="pred" color="var(--chart-4)" />
        <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
        <XAxis dataKey="liters" type="number" domain={one ? [(d: number) => Math.max(0, d - 10), (d: number) => d + 10] : ["dataMin", "dataMax"]} {...axis} tickFormatter={(v) => fmt(v)} />
        <YAxis {...axis} width={44} domain={[0, "auto"]} />
        <Tooltip content={<Tip unit=" L" digits={0} />} cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }} />
        {!one && <Area type="monotone" dataKey="band" stroke="none" fill="url(#pred)" isAnimationActive animationDuration={900} />}
        <Line type="monotone" dataKey="left" stroke="var(--chart-4)" strokeWidth={2} filter="url(#pred-glow)"
          dot={one ? { r: 5, fill: "var(--chart-4)", strokeWidth: 0 } : false} activeDot={{ r: 4, strokeWidth: 0 }} isAnimationActive animationDuration={900}>
          {one && <ErrorBar dataKey="err" width={14} strokeWidth={2} stroke="var(--chart-4)" direction="y" />}
        </Line>
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function Empty({ text = "No data yet" }: { text?: string }) {
  return <div className="grid h-[220px] place-items-center text-center text-xs text-muted-foreground grid-bg rounded-md border border-dashed">{text}</div>;
}
