# FM-1 Filter Monitor

A low-cost household water-filter end-of-life monitor (Regeneron ISEF, Embedded Systems). It measures
particle breakthrough during filter aging instead of replacing filters on a timer or a rated-gallon claim.

| Folder | What it is |
|---|---|
| `backend/` | Cloudflare Worker API, D1 database schema, model runner, and the live dashboard (`backend/dashboard`) |
| `models/` | Liters-left prognosis, change detection and diagnosis models, benchmarks, figures and the model report |
| `simulator/` | The v0 data simulator (`filter_sim.py`): fake but physically plausible cartridges, with hidden truth labels |
| `prototype/` | The base optics 3D build guide, its source, and the parts-list scripts |
| `docs/` | 3D twin roadmap, `reference/` PDFs (Oct 28 dossier, Nov 5 analysis report), `history/` (HANDOFF, Nov 2). The master plan lives in the Claude project. |

## Deploying
Pushing to `main` deploys the website automatically (Cloudflare Workers Builds: root directory `backend`,
build command `npm run build`, deploy command `npx wrangler deploy`). Secrets (the admin key) live in
Cloudflare, never in this repository.

## Data honesty
Everything in the demo households is simulated (v0 simulator) and is labeled as such in the database and on the
dashboard. `models/data_real` is a public air-filter clogging dataset used only to test the methods.

Live site: https://filter-monitor-api.filtermon-sefh.workers.dev/
