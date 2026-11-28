// The three FM-1 system diagrams, drawn on the Docs page. Coordinates are in a 1600-wide design space;
// each diagram is scaled to fit its card. Source: the "FM-1 system diagrams" whiteboard (Nov 28, 2026).
// Text uses **bold**; \n is a line break.

export type Tone = "plain" | "key" | "alt";
export type Side = "left" | "right" | "top" | "bottom";
export type DNode = { id: string; x: number; y: number; w: number; h: number; text: string; tone?: Tone; db?: boolean; align?: "left" };
export type DLabel = { x: number; y: number; text: string; w?: number; small?: boolean };
export type DEdge = { from: string; to: string; fs?: Side; ts?: Side; label?: string; dash?: boolean; both?: boolean; via?: number };
export type Diagram = { id: string; title: string; desc: string; h: number; nodes: DNode[]; labels: DLabel[]; edges: DEdge[] };

export const DIAGRAMS: Diagram[] = [
  {
    id: "architecture",
    title: "System architecture",
    desc: "What sits at the tap, what runs on Cloudflare, and who looks at it.",
    h: 640,
    labels: [
      { x: 30, y: 20, text: "At the tap" },
      { x: 900, y: 20, text: "Cloudflare (free plan)" },
      { x: 1360, y: 20, text: "People" },
    ],
    nodes: [
      { id: "tap", x: 30, y: 90, w: 140, h: 64, text: "Tap water" },
      { id: "teeA", x: 230, y: 90, w: 140, h: 64, text: "Tee A · P1" },
      { id: "filter", x: 430, y: 84, w: 170, h: 76, text: "**Carbon block filter**", tone: "key" },
      { id: "teeB", x: 660, y: 84, w: 160, h: 76, text: "Tee B · P2 · flow → outlet" },
      { id: "vb", x: 230, y: 230, w: 140, h: 64, text: "Valve: before" },
      { id: "va", x: 670, y: 230, w: 140, h: 64, text: "Valve: after" },
      { id: "cell", x: 375, y: 336, w: 270, h: 92, text: "**Shared IR cell** → drain\none cell for both, so LED drift cancels", tone: "key" },
      { id: "unit", x: 180, y: 486, w: 460, h: 124, align: "left", text: "**FM-1 unit**: Arduino Nano ESP32 + ADS1115\nIR LED, straight and 90° photodiodes, reference\nP1, P2, flow meter, temperature, valve drivers" },
      { id: "web", x: 880, y: 90, w: 420, h: 84, text: "**Website**: dashboard at /, 3D twin at /twin/" },
      { id: "api", x: 880, y: 232, w: 420, h: 116, text: "**Worker API**\nchecks device and admin keys, access codes\nadds a demo cycle every 5 min" },
      { id: "db", x: 980, y: 410, w: 220, h: 156, db: true, text: "**D1 database**\nhouseholds, cartridges, readings, events, predictions" },
      { id: "hh", x: 1360, y: 90, w: 220, h: 64, text: "Household (access code)" },
      { id: "judges", x: 1360, y: 180, w: 220, h: 64, text: "Judges, teacher (demo data)" },
      { id: "you", x: 1360, y: 410, w: 220, h: 96, text: "**You**: model runner and Data hub (admin key)" },
    ],
    edges: [
      { from: "tap", to: "teeA", fs: "right", ts: "left" },
      { from: "teeA", to: "filter", fs: "right", ts: "left" },
      { from: "filter", to: "teeB", fs: "right", ts: "left" },
      { from: "teeA", to: "vb", fs: "bottom", ts: "top" },
      { from: "teeB", to: "va", fs: "bottom", ts: "top" },
      { from: "vb", to: "cell", fs: "bottom", ts: "left" },
      { from: "va", to: "cell", fs: "bottom", ts: "right" },
      { from: "cell", to: "unit", fs: "bottom", ts: "top", dash: true },
      { from: "unit", to: "api", fs: "right", ts: "left", label: "HTTPS over Wi-Fi", via: 855 },
      { from: "web", to: "api", fs: "bottom", ts: "top" },
      { from: "api", to: "db", fs: "bottom", ts: "top", both: true },
      { from: "web", to: "hh", fs: "right", ts: "left" },
      { from: "web", to: "judges", fs: "right", ts: "left" },
      { from: "you", to: "api", fs: "left", ts: "right", both: true },
    ],
  },
  {
    id: "dataflow",
    title: "Data flow: one reading's journey",
    desc: "From the photodiodes to a liters-left number on screen.",
    h: 440,
    labels: [],
    nodes: [
      { id: "s", x: 24, y: 20, w: 250, h: 116, text: "**Sensors**\ncounts for IR scatter, transmission, reference; P1, P2, flow, temperature" },
      { id: "n", x: 340, y: 20, w: 250, h: 116, text: "**Nano ESP32**\naverages 3 readings, drops bubbly ones, adds time and liters" },
      { id: "j", x: 656, y: 20, w: 250, h: 116, tone: "key", text: "**One reading (JSON)**\ncartridge, time, side, liters, scatter, P1, P2, flow, temp" },
      { id: "i", x: 972, y: 20, w: 250, h: 116, text: "**POST /api/ingest**\nwith device ID + key. No Wi-Fi? kept in flash, sent later" },
      { id: "w", x: 1288, y: 20, w: 250, h: 116, text: "**Worker**\nchecks the key and the cartridge; a re-sent reading is ignored" },
      { id: "d", x: 24, y: 220, w: 250, h: 116, db: true, text: "**D1 database**\nreadings table, one row per side" },
      { id: "r", x: 340, y: 220, w: 250, h: 116, text: "**Model runner**\ndownloads readings.csv; trains on finished cartridges" },
      { id: "e", x: 656, y: 220, w: 250, h: 116, text: "**Calibrated ensemble**\nhierarchical Bayes + gradient boosting" },
      { id: "p", x: 972, y: 220, w: 250, h: 116, text: "**POST predictions**\nliters left, likely range, chance of failing soon" },
      { id: "ui", x: 1288, y: 220, w: 250, h: 116, text: "**Dashboard + 3D twin**\nask for new data every 10 s; charts and rig update" },
    ],
    edges: [
      { from: "s", to: "n", fs: "right", ts: "left" },
      { from: "n", to: "j", fs: "right", ts: "left" },
      { from: "j", to: "i", fs: "right", ts: "left" },
      { from: "i", to: "w", fs: "right", ts: "left" },
      { from: "w", to: "d", fs: "bottom", ts: "top", via: 178 },
      { from: "d", to: "r", fs: "right", ts: "left" },
      { from: "r", to: "e", fs: "right", ts: "left" },
      { from: "e", to: "p", fs: "right", ts: "left" },
      { from: "p", to: "ui", fs: "right", ts: "left" },
      { from: "d", to: "ui", fs: "bottom", ts: "bottom", via: 395, dash: true, label: "readings, every 10 s" },
    ],
  },
  {
    id: "firmware",
    title: "Firmware cycle",
    desc: "The design for one measurement cycle. The firmware is not written yet.",
    h: 600,
    labels: [
      { x: 930, y: 490, w: 600, small: true, text: "**Blue**: the two optical reads the whole project depends on.\n**Amber**: fallback or optional step.\nRule: never read the optics while a valve is switching." },
    ],
    nodes: [
      { id: "boot", x: 24, y: 40, w: 220, h: 124, text: "**Boot**\nWi-Fi, clock (NTP), zero P1 vs P2 with no flow" },
      { id: "idle", x: 310, y: 40, w: 250, h: 124, text: "**Idle**\ncount liters from flow pulses until 5–10 L have passed" },
      { id: "sb", x: 620, y: 40, w: 250, h: 124, text: "**Sample before**\nopen valve: before; flush the cell to the drain" },
      { id: "settle", x: 930, y: 40, w: 250, h: 124, text: "**Settle**\nwait a few seconds for bubbles; no valve switching" },
      { id: "rb", x: 1240, y: 40, w: 270, h: 124, tone: "key", text: "**Read before**\nLED off/on ×3 + reference, P1, P2, flow, temp; redo if scatter jumps" },
      { id: "sa", x: 1240, y: 290, w: 270, h: 124, text: "**Sample after**\nclose before, open after; flush, then settle" },
      { id: "ra", x: 930, y: 290, w: 250, h: 124, tone: "key", text: "**Read after**\nsame readings on filtered water; close both valves" },
      { id: "comp", x: 620, y: 290, w: 250, h: 124, text: "**Compute**\nremoval = 1 − (after − stray) ÷ (before − stray)\nresistance = ΔP ÷ flow" },
      { id: "send", x: 310, y: 290, w: 250, h: 124, text: "**Send**\nPOST both readings to /api/ingest" },
      { id: "nowifi", x: 310, y: 490, w: 250, h: 92, tone: "alt", text: "**No Wi-Fi?** keep readings in flash; send with the next cycle" },
      { id: "ping", x: 620, y: 490, w: 250, h: 92, tone: "alt", text: "**Ping test** (ISEF, optional): close the outlet, record the pressure ring-down" },
    ],
    edges: [
      { from: "boot", to: "idle", fs: "right", ts: "left" },
      { from: "idle", to: "sb", fs: "right", ts: "left" },
      { from: "sb", to: "settle", fs: "right", ts: "left" },
      { from: "settle", to: "rb", fs: "right", ts: "left" },
      { from: "rb", to: "sa", fs: "bottom", ts: "top" },
      { from: "sa", to: "ra", fs: "left", ts: "right" },
      { from: "ra", to: "comp", fs: "left", ts: "right" },
      { from: "comp", to: "send", fs: "left", ts: "right" },
      { from: "send", to: "idle", fs: "top", ts: "bottom", label: "next 5–10 L" },
      { from: "send", to: "nowifi", fs: "bottom", ts: "top", dash: true },
      { from: "comp", to: "ping", fs: "bottom", ts: "top", dash: true },
    ],
  },
];
