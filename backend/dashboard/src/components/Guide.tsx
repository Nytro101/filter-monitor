import { useRef } from "react";
import { CircleHelp, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type Item = [string, string];
const SECTIONS: { title: string; intro: string; items: Item[] }[] = [
  { title: "What this site does", intro: "A water filter slowly wears out. This project shines light through the water before and after the filter to see how much dirt it still catches, so you replace it when it needs it instead of on a fixed date.", items: [] },
  { title: "Live data: is my filter OK?", intro: "This is the home page. Start at the top and read down.", items: [
    ["Household menu", "Choose whose filters you are looking at. DEMO ones are for practice."],
    ["Arrows and filter menu", "Move to an older or newer filter, or pick one from the list. “Jump to newest” takes you back."],
    ["Big sentence", "The short answer: working, replace soon, replace now, failed or finished."],
    ["Healthy", "Nothing to do."],
    ["Replace soon", "Under 50 liters left, or more likely than not to fail in the next 50 liters."],
    ["Replace now", "It catches less than 85% of the dirt."],
    ["Liters left", "A computer's guess of how much more water it can clean. “Likely 90–170” is the range it could be."],
    ["Dirt caught now", "The latest measurement. Higher is better."],
    ["Liters used", "Water that has gone through this filter."],
    ["Fail in next 50 L", "The computer's estimate of the chance it wears out soon."],
    ["Alerts", "Times the system noticed a sudden change."],
    ["3D graph", "Each ribbon is one filter. Drag to turn it, scroll to zoom, click a ribbon to open it. The buttons above change what it shows. “Show more” adds some older filters."],
    ["Show technical details", "Opens more charts and a history of what happened to the filter."],
    ["Access code and Unlock", "Only needed to see a private household. Ask the site owner for the code."],
  ] },
  { title: "Models: how good are the guesses?", intro: "For judges and curious readers. It compares ways of predicting when a filter wears out.", items: [
    ["Which model wins", "Shorter bars mean smaller mistakes."],
    ["Live scorecard", "Past guesses checked against what really happened."],
    ["Catching sudden failures", "How quickly problems like a cut seal are noticed (tested on made-up data)."],
    ["Naming the failure type", "Whether the computer can tell what went wrong (tested on made-up data)."],
    ["Full model report", "The long written version."],
  ] },
  { title: "Data hub: adding data (team only)", intro: "You need the admin key. Visitors can skip this page.", items: [
    ["Set up", "Add a household, then a device, then a filter cartridge. Save any key it shows you: it appears once."],
    ["Add readings", "Type one in by hand, or upload a spreadsheet saved as a CSV file."],
    ["Events and finishing", "Record things that happened, and mark a filter finished or failed."],
    ["Model results", "Upload new results for the Models page."],
  ] },
  { title: "Docs: how it was built", intro: "Diagrams of the system, a 3D build guide, the plan for the 3D model, and notes on the data simulator and early prototype.", items: [] },
  { title: "3D twin: look inside the device", intro: "A 3D model of the monitor. The buttons switch between four views.", items: [
    ["Teardown", "Takes it apart step by step. Use the arrows to move between steps."],
    ["Circuit", "Shows the wiring, one connection at a time."],
    ["Inspect", "Find a part and read about it."],
    ["Simulate", "Watch it run, with practice data or a filter's live readings."],
  ] },
];

export function Guide() {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button onClick={() => ref.current?.showModal()}><CircleHelp />How to use</Button>
      <dialog ref={ref} aria-labelledby="guide-title" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        className="m-auto max-h-[85vh] w-[min(680px,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-md border bg-card p-0 text-left text-foreground shadow-xl backdrop:bg-black/60">
        <div className="sticky top-0 flex items-center justify-between border-b bg-card px-5 py-3">
          <h2 id="guide-title" className="text-lg font-semibold">How to use this site</h2>
          <Button variant="ghost" size="icon" aria-label="Close guide" onClick={() => ref.current?.close()}><X /></Button>
        </div>
        <div className="grid gap-6 px-5 py-4 text-[15px] leading-relaxed">
          {SECTIONS.map((s) => (
            <section key={s.title}>
              <h3 className="font-semibold">{s.title}</h3>
              <p className="mt-1 text-muted-foreground">{s.intro}</p>
              {s.items.length > 0 && <dl className="mt-2 grid gap-2">{s.items.map(([k, v]) => (
                <div key={k}><dt className="inline font-medium">{k}: </dt><dd className="inline text-muted-foreground">{v}</dd></div>))}</dl>}
            </section>
          ))}
          <p className="text-muted-foreground">Anything marked as practice or simulated data was made by a computer program, not measured from a real filter. The sun/moon button switches light and dark.</p>
        </div>
      </dialog>
    </>
  );
}
