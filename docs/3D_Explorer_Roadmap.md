# FM-1 3D Explorer: build roadmap

Started Nov 25, 2026. Quality over quantity: each run stops at a clean, usable checkpoint.

Live: https://filter-monitor-api.filtermon-sefh.workers.dev/twin/ (deploys on every push to main)
Source: folder `backend/twin` (React + Vite + React Three Fiber + drei + postprocessing, Tailwind, shadcn-style UI, Motion). Built into `backend/dashboard/dist/twin` and served by the Cloudflare Worker next to the dashboard.

## Design decisions
- Main design: compact tap-fed unit with valves (between tap and faucet carbon filter), plus a pitcher adapter bay.
- Show everything planned for SEFH plus ISEF add-ons (toggle "SEFH build" / "+ ISEF plans").
- No CAD files exist: all geometry is modeled procedurally from datasheet-scale dimensions. Values marked "concept" are design choices, not measured parts.
- Blue UI, crisp small-radius corners, Framer Motion style animation.
- Simulate mode keeps the same unit geometry and zooms out to show the rig around it.

## Hardware design fixes found while wiring the board (apply to the real build)
1. Nano ESP32 VIN is rated 6 to 21 V. Feeding it from the 5 V buck rail is out of spec. Fix: Nano VIN on the 12 V bus; the LM2596 5 V rail now feeds only the transducers, flow meter, light bar and UV LED.
2. The YF-S401 class flow meter outputs 5 V pulses; ESP32 pins are 3.3 V only. Fix: 10 k / 20 k divider (R19/R20) before interrupt pin D2.
3. Also added: 100 k gate pull-downs on every valve MOSFET (valves stay closed while the Nano boots), 100 ohm gate resistors, P2 divider also routed to Nano A1 for the kHz ping capture.

## Pin map (Nano ESP32)
A4 SDA, A5 SCL (ADS1115 0x48 optics, 0x49 sensors), D6 LED enable (PN2222A), D7/D8/D9 gates for V before / V after / ping valve, D2 flow (interrupt), D4 DS18B20, D3/D5 conductivity AC drive, D10/D11/D12 ULN2803A (light bar, UV LED, pump), A0 leak pad, A1 P2 fast capture, VIN 12 V, 3V3 out.

## Stage 1 (done Nov 25)
- App shell, blue studio scene, bloom, AO, contact shadows, camera fly-to per step.
- Compact unit: shell with real cutouts, 5 back ports, smoked lid with light bar, base with leak pad.
- Two-level acrylic manifold (upper = line water, lower = sample and drain), tees A and B.
- Valves, transducers, flow meter, DS18B20, conductivity pins, salt septum, shared optical cell, ISEF parts, pitcher bay.
- 13-step teardown tour, part inspector, explode, X-ray, flow toggle.

## Stage 2 (done Nov 25): Circuit mode
- Electrical model driven by the measurement cycle; current particles on traces and cables; 9 circuit steps; live SVG schematics; multimeter; slow motion.

## Stage 3 (done Nov 25): accurate wiring, deep explode, Inspect mode
- PCB design file (src/pcb/design.ts): 70+ parts with datasheet pinouts, 50+ named nets, pin-to-pin routing, real pad geometry, GND to the L2 plane through vias.
- Wiring harness: one wire per connector pin to the real terminal. Wires stretch with every explode level.
- Four explode levels: Closed, Opened, All parts, Layers (4-layer PCB).
- Inspect mode: search parts, nets and pins; pinout cards with live voltage; net highlighting; zoom to sub-millimeter with a live scale bar.

## Stage 4 (done Nov 25): Simulate mode
- New "Simulate" tab. Camera zooms out; the unit stays the same, shell goes X-ray.
- Rig around it: chrome tap with faucet adapter, hoses to the unit ports, clear faucet-filter housing with carbon block, kaolin cake that grows with captured load, both O-rings, tees and a bypass loop with a ball valve, saddle stands, outlet bucket that fills, drain line.
- Water particles run the whole path: tap, unit inlet, V before sample, out to the filter, through the block, back, V after sample, bucket.
- Driven by the v0 simulator core (JS port of filter_sim.py, src/sim/core.ts). One measurement cycle per 10 s animation cycle; speeds Pause, Slow, 1x, 4x, 15x, and End.
- Break it: open the bypass valve, cut the O-ring, kaolin pulse. Active tests (ISEF): salt pulse, ping test (illustration, not measured).
- Panel: what the monitor says (from sensor data only: median removal under 85% or flow under 50% means replace), figures, charts, truth view, live tags.
- Scenarios: natural aging, fast clogging, bypass, O-ring cut, kaolin pulse at a random liter.

## Stage 5 (done Nov 27): Live data mode
- Simulate has a data-source switch: Simulator / Live data (src/sim/live.ts).
- Live: pick a household and cartridge; readings from the API (same site) fill the panel, charts, timeline and events. Polls every 10 s.
- Rig driven by measurements: flow, removal (IR scatter before/after), pressures, liters. Cake size is an estimate from the rise in pressure drop. Bypass, O-ring and kaolin show only when logged as caused-failure events.
- Truth view and fault injection are simulator-only. Leaving live restores the simulator run exactly.
- Dashboard button "Open this cartridge in the 3D twin" links to /twin/?hh=<household>&live=<cartridge>.

## Numbers to replace with measurements
- Valve coil current (250 mA assumed), photodiode currents (120 uA transmission assumed), scatter gain, divider ratios, Nano and WiFi current, Rf / Cf values (to tune in v1).
- Simulator parameters (rated 380 L, eta curve, cake law, leak fractions) are model guesses until bench data replaces them. Ping trace shape is illustrative.
- Live mode's cake estimate (pressure-drop rise / 2.5) is a display rule; check against a real cartridge.

## Next runs
6. Sensing explainers: one interactive view per method (transmission, scatter, reference, pressure/resistance, flow, temperature, salt pulse, ping, fines vs clay; ISEF: fluorescence, chemiresistor, holography, biofilm, acoustic).
7. Pitcher mode in depth: pump-driven cycle, reservoir and filtered chamber sampling, also in Simulate.
8. Polish: performance tiers, loading screen, presenter mode, judge-facing copy review.
