import { useEffect, useRef, useState } from "react";
import type { DEdge, DNode, Diagram as D, Side } from "@/lib/diagrams";
import { cn } from "@/lib/utils";

const W = 1600;
const MIN_SCALE = 0.62; // below this the diagram scrolls sideways instead of shrinking past readable

type P = { x: number; y: number };
const anchor = (n: DNode, s: Side): P =>
  s === "left" ? { x: n.x, y: n.y + n.h / 2 } : s === "right" ? { x: n.x + n.w, y: n.y + n.h / 2 }
  : s === "top" ? { x: n.x + n.w / 2, y: n.y } : { x: n.x + n.w / 2, y: n.y + n.h };
const horiz = (s: Side) => s === "left" || s === "right";

/** Orthogonal route between two sides. `via` sets the middle coordinate of a two-bend route. */
function route(a: DNode, b: DNode, e: DEdge): P[] {
  const fs = e.fs ?? "right", ts = e.ts ?? "left";
  const s = anchor(a, fs), t = anchor(b, ts);
  if (horiz(fs) && horiz(ts)) {
    if (Math.abs(s.y - t.y) < 1) return [s, t];
    const mx = e.via ?? (s.x + t.x) / 2;
    return [s, { x: mx, y: s.y }, { x: mx, y: t.y }, t];
  }
  if (!horiz(fs) && !horiz(ts)) {
    if (Math.abs(s.x - t.x) < 1) return [s, t];
    const my = e.via ?? (s.y + t.y) / 2;
    return [s, { x: s.x, y: my }, { x: t.x, y: my }, t];
  }
  return horiz(fs) ? [s, { x: t.x, y: s.y }, t] : [s, { x: s.x, y: t.y }, t];
}

function rich(text: string) {
  return text.split("\n").map((line, i) => (
    <span key={i} className={cn("block", i > 0 && "text-muted-foreground")}>
      {line.split(/(\*\*[^*]+\*\*)/).map((part, j) =>
        part.startsWith("**") ? <strong key={j} className="font-semibold text-foreground">{part.slice(2, -2)}</strong> : part)}
    </span>
  ));
}

export function Diagram({ d }: { d: D }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.8);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.max(MIN_SCALE, Math.min(1, el.clientWidth / W))));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  const byId = Object.fromEntries(d.nodes.map((n) => [n.id, n]));
  const mid = `m-${d.id}`;

  return (
    <div ref={box} className="overflow-x-auto">
      <div style={{ width: W * scale, height: d.h * scale }}>
        <div className="relative origin-top-left" style={{ width: W, height: d.h, transform: `scale(${scale})` }}>
          <svg className="pointer-events-none absolute inset-0" width={W} height={d.h} aria-hidden>
            <defs>
              <marker id={mid} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse">
                <path d="M0 1 L9 5 L0 9 z" fill="var(--muted-foreground)" />
              </marker>
            </defs>
            {d.edges.map((e, i) => {
              const pts = route(byId[e.from], byId[e.to], e);
              let best = 0, bl = -1;
              for (let k = 0; k < pts.length - 1; k++) {
                const l = Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].y - pts[k].y);
                if (l > bl) { bl = l; best = k; }
              }
              const lp = { x: (pts[best].x + pts[best + 1].x) / 2, y: (pts[best].y + pts[best + 1].y) / 2 };
              return (
                <g key={i}>
                  <polyline data-draw points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="none"
                    stroke="var(--muted-foreground)" strokeWidth={1.6} strokeDasharray={e.dash ? "6 5" : undefined}
                    markerEnd={`url(#${mid})`} markerStart={e.both ? `url(#${mid})` : undefined} />
                  {e.label && (
                    <foreignObject x={lp.x - 90} y={lp.y - 14} width={180} height={28}>
                      <div className="flex h-full items-center justify-center">
                        <span className="rounded-[3px] border bg-card px-1.5 py-0.5 text-[14px] whitespace-nowrap text-muted-foreground">{e.label}</span>
                      </div>
                    </foreignObject>
                  )}
                </g>
              );
            })}
          </svg>

          {d.labels.map((l, i) => (
            <div key={i} className={cn("absolute", l.small ? "text-[16px] leading-relaxed text-muted-foreground" : "text-[19px] font-semibold tracking-tight")}
              style={{ left: l.x, top: l.y, width: l.w }}>{l.small ? rich(l.text) : l.text}</div>
          ))}

          {d.nodes.map((n) => (
            <div key={n.id} data-node
              className={cn("absolute flex flex-col justify-center px-4 text-[17.5px] leading-snug",
                n.align === "left" ? "text-left" : "items-center text-center",
                !n.db && "rounded-md border shadow-sm",
                !n.db && (n.tone === "key" ? "border-primary/60 bg-primary/10" : n.tone === "alt" ? "border-warn/50 bg-warn/10" : "bg-card"))}
              style={{ left: n.x, top: n.y, width: n.w, height: n.h }}>
              {n.db && (
                <svg className="absolute inset-0" width={n.w} height={n.h} aria-hidden>
                  <path d={`M1 18 A${n.w / 2 - 1} 17 0 0 1 ${n.w - 1} 18 V${n.h - 18} A${n.w / 2 - 1} 17 0 0 1 1 ${n.h - 18} Z`}
                    fill="var(--card)" stroke="var(--border)" strokeWidth={1.5} />
                  <path d={`M1 18 A${n.w / 2 - 1} 17 0 0 0 ${n.w - 1} 18`} fill="none" stroke="var(--border)" strokeWidth={1.5} />
                </svg>
              )}
              <div className={cn("relative", n.db && "pt-6")}>{rich(n.text)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
