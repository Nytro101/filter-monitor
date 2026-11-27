# FM-1 Filter Monitor: interactive 3D explorer

React + Vite + React Three Fiber + drei + postprocessing, Tailwind, shadcn-style components, Motion.

## Run locally
```
npm install
npm run dev
```

## Deploy
This folder is part of the filter-monitor backend. `npm run build` in `backend/` builds it into
`dashboard/dist/twin`, and the Cloudflare Worker serves it at `/twin/` on every push to `main`.

## Live mode
In Simulate, switch the data source to **Live data**. Readings for the chosen cartridge come from the API on the
same site (`src/sim/live.ts`), fill the panel, charts and timeline, and drive the rig: flow, removal and the IR glow
from the readings, cake size estimated from the rise in pressure drop. The dashboard opens it directly with
`/twin/?hh=<household id>&live=<cartridge id>`.

## Where things live
- `src/sim/live.ts`     live mode: API readings to the scene
- `src/data/stages.ts`  teardown steps (camera, explode, focus parts, text)
- `src/data/parts.ts`   part catalog (part numbers, roles, specs, SEFH/ISEF tier)
- `src/three/Unit.tsx`  the compact unit model (shell, ports, manifold, valves, sensors, cell, ISEF parts, pitcher bay)
- `src/three/Board.tsx` mainboard: component placement, pin map and net list (reused later for current flow)
- `src/three/paths.ts`  water channel routes
- `src/three/Flow.tsx`  water particles, measurement cycle clock, IR beam and UV effects
- `src/ui/Panels.tsx`   interface

All dimensions marked "concept" are design choices for the compact unit, not measured parts.
