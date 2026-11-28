import { useEffect, useRef, useState } from "react";
import { animate, onScroll, stagger, svg } from "animejs";
import { ArrowUpRight, BookOpen, Boxes, BrainCircuit, Cpu, FileText, FlaskConical, Map, Move3d, Network, Workflow } from "lucide-react";
import { Report, Section } from "@/Models";
import { Diagram } from "@/components/Diagram";
import { DIAGRAMS } from "@/lib/diagrams";
import { reduced, useScrollReveal } from "@/lib/anim";
import { cn } from "@/lib/utils";

const ICON = { architecture: <Network />, dataflow: <Workflow />, firmware: <Cpu /> } as Record<string, React.ReactNode>;

function useDoc(name: string) {
  const [md, setMd] = useState("");
  useEffect(() => { fetch(`/docs/${name}`).then((r) => (r.ok ? r.text() : "")).then(setMd).catch(() => {}); }, [name]);
  return md;
}

/** Draws a diagram's arrows and rises its boxes the first time it scrolls into view. */
function useDrawDiagram(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const lines = el.querySelectorAll<SVGPolylineElement>("[data-draw]");
    const nodes = el.querySelectorAll<HTMLElement>("[data-node]");
    const a1 = animate(nodes, { opacity: [0, 1], y: [10, 0], duration: 700, delay: stagger(35), ease: "outExpo",
      autoplay: onScroll({ target: el, enter: "bottom-=80 top", repeat: false }) });
    const a2 = animate(svg.createDrawable(lines), { draw: ["0 0", "0 1"], duration: 900, delay: stagger(45, { start: 250 }), ease: "inOutCubic",
      autoplay: onScroll({ target: el, enter: "bottom-=80 top", repeat: false }) });
    return () => { a1.revert(); a2.revert(); };
  }, [root]);
}

function DiagramSection({ i }: { i: number }) {
  const d = DIAGRAMS[i];
  const ref = useRef<HTMLDivElement>(null);
  useDrawDiagram(ref);
  return (
    <Section icon={ICON[d.id]} title={`${i + 1} · ${d.title}`} desc={d.desc}>
      <div ref={ref}><Diagram d={d} /></div>
    </Section>
  );
}

type Item = { href: string; icon: React.ReactNode; title: string; text: string; tag?: string; external?: boolean };
const LIBRARY: Item[] = [
  { href: "/twin/", icon: <Move3d />, title: "3D digital twin", text: "The tap-fed unit, its circuit board and the whole rig. Live data mode shows any cartridge from the dashboard.", tag: "Live" },
  { href: "/guide/", icon: <Boxes />, title: "3D build guide: base optics", text: "Step-by-step build of the IR scatter and transmission unit. The base unit steps are current; its Device and Results sections show the older pitcher design.", tag: "Older design in parts", external: true },
  { href: "#models", icon: <BrainCircuit />, title: "Models and results", text: "Which liters-left model wins, the live scorecard, failure detection and diagnosis, and the full model report." },
  { href: "#hub", icon: <FlaskConical />, title: "Data hub", text: "Set up households, devices and cartridges, log readings, upload CSVs and model results. Needs the admin key." },
];

export function DocsPage() {
  const root = useRef<HTMLDivElement>(null);
  useScrollReveal(root, 1);
  const roadmap = useDoc("roadmap.md");
  const sim = useDoc("simulator.md");
  const proto = useDoc("prototype.md");

  return (
    <div ref={root} className="grid gap-5">
      <div className="pt-2 pb-1">
        <h1 className="text-[28px] font-semibold tracking-tight">How FM-1 works</h1>
        <p className="mt-1.5 max-w-3xl text-[15px] text-muted-foreground">
          The system diagrams, the build guides and the plans behind the monitor. Anything marked as a design or a plan is not built or measured yet.
        </p>
      </div>

      <section data-reveal className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {LIBRARY.map((it) => (
          <a key={it.title} href={it.href} target={it.external ? "_blank" : undefined} rel={it.external ? "noreferrer" : undefined}
            className="group relative flex flex-col gap-2 rounded-md border bg-card p-4 shadow-sm transition-colors hover:border-primary/50 hover:bg-accent/40">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-md border bg-muted text-primary [&_svg]:size-4">{it.icon}</span>
              <span className="font-semibold">{it.title}</span>
              <ArrowUpRight className="ml-auto size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
            <p className="text-[14px] leading-relaxed text-muted-foreground">{it.text}</p>
            {it.tag && <span className={cn("mt-auto w-fit rounded-[3px] border px-1.5 py-0.5 font-mono text-[11.5px]",
              it.tag === "Live" ? "border-ok/40 text-ok" : "border-warn/40 text-warn")}>{it.tag}</span>}
          </a>
        ))}
      </section>

      {DIAGRAMS.map((_, i) => <DiagramSection key={i} i={i} />)}

      <Section icon={<Map />} title="3D twin roadmap" desc="What each build stage of the 3D twin added, the hardware fixes found while wiring it, and the numbers still to replace with measurements.">
        {roadmap ? <Report md={roadmap} more="Read the whole roadmap" /> : <Empty />}
      </Section>
      <Section icon={<FileText />} title="Simulator" desc="The v0 simulator that makes fake but physically plausible filter data. Its data is for building and testing only, never reported as accuracy.">
        {sim ? <Report md={sim} more="Read more" /> : <Empty />}
      </Section>
      <Section icon={<BookOpen />} title="Earlier prototype" desc="What is in the prototype folder of the repository.">
        {proto ? <Report md={proto} more="Read more" /> : <Empty />}
      </Section>
    </div>
  );
}

const Empty = () => <p className="text-sm text-muted-foreground">Not found in this build.</p>;
