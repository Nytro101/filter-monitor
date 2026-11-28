# Filter monitor backend (Cloudflare)

One Cloudflare Worker (`src/index.ts`) in front of a D1 database (`filter-monitor`).
The tables are already created in your Cloudflare account. Free plan, never pauses.

```
ESP32 --POST /api/ingest--> Worker --> D1 database <-- run_models.py (liters left)
                              ^
                 dashboard and 3D twin (GET, poll every 10 s)
```

## Deploy (once, about 5 minutes, PowerShell)
Needs Node.js 20+ (nodejs.org). In this folder:
```
npm install
npx wrangler login                 # browser opens, click Allow
npm run db:seed                    # loads the demo data (simulated, marked is_demo)
npx wrangler secret put ADMIN_KEY  # paste a long random string, see below
npm run deploy                     # prints your API address, https://filter-monitor-api.<name>.workers.dev
```
Make the admin key in PowerShell and keep it somewhere safe (not in the dashboard, not in GitHub):
```
[guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
```
Check it works: open `https://filter-monitor-api.<name>.workers.dev/api/households` in a browser.
You should see the 4 simulated households.

If `npm run db:seed` is run twice it fails on duplicate ids; that is harmless.

## Who can see and change what
| Who | How | Can |
|---|---|---|
| Anyone | nothing | Read demo households (for judging and replay) |
| A household | header `x-access-code` | Read its own data, add notes and caused-failure marks |
| A device | headers `x-device-id`, `x-device-key` | Post readings for its own cartridges |
| You | header `Authorization: Bearer <ADMIN_KEY>` | Create households, devices and cartridges, post predictions and alarms, export data |

Only SHA-256 hashes of access codes and device keys are stored. Each one is shown once, when made.

## Setting up the real rig (Dec)
PowerShell, with `$api` and `$admin` set to your address and admin key:
```
$h = @{ Authorization = "Bearer $admin" }
irm -Method Post "$api/api/admin/households" -Headers $h -Body '{"name":"Bench rig"}'
#   -> id and access_code (write the code down)
irm -Method Post "$api/api/admin/devices" -Headers $h -Body '{"household_id":"<id>","label":"RIG-1","firmware":"0.1"}'
#   -> id and device_key (put both in the firmware secrets file)
irm -Method Post "$api/api/admin/cartridges" -Headers $h -Body '{"device_id":"<device id>","model":"<brand> faucet carbon block","rated_l":380}'
#   -> cartridge id (one per cartridge; the firmware sends readings with it)
irm -Method Patch "$api/api/admin/cartridges/<cartridge id>" -Headers $h -Body '{"status":"failed","failed_at_l":431,"removed_at":"2027-01-03T18:00:00Z"}'
#   -> when a cartridge is finished: status stopped or failed, and the liters at failure
```

## Sending readings from the ESP32 (Arduino, sketch)
```cpp
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include "secrets.h"   // WIFI_SSID, WIFI_PASS, API_URL, DEVICE_ID, DEVICE_KEY, CARTRIDGE_ID  (never commit this file)

bool sendReading(const char* side, float liters, int irTrans, int irScatter, int irRef,
                 float rsd, float p1, float p2, float flow, float tempC, const char* isoTime) {
  JsonDocument doc;
  doc["cartridge_id"] = CARTRIDGE_ID;  doc["ts"] = isoTime;   doc["side"] = side;
  doc["liters"] = liters;   doc["ir_trans"] = irTrans;  doc["ir_scatter"] = irScatter;
  doc["ir_ref"] = irRef;    doc["scatter_rsd"] = rsd;   doc["p1"] = p1;  doc["p2"] = p2;
  doc["flow"] = flow;       doc["temp"] = tempC;
  String body;  serializeJson(doc, body);
  HTTPClient http;
  http.begin(String(API_URL) + "/api/ingest");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-id", DEVICE_ID);
  http.addHeader("x-device-key", DEVICE_KEY);
  int code = http.POST(body);
  http.end();
  return code == 200;     // if false, keep the reading in flash and send it later (a list is fine)
}
```
The time comes from NTP (`configTime(0, 0, "pool.ntp.org")`). Re-sending the same reading is safe:
duplicates (same cartridge, time and side) are ignored.

## Liters left
```
cd runner
python run_models.py --api https://filter-monitor-api.<name>.workers.dev --admin-key <ADMIN_KEY>
```
It downloads the readings, trains on finished aging cartridges (leaving out caused failures),
predicts the active ones and posts the results. Add `--include-sim` to run it on the demo data,
`--dry-run` to only print. Uses the `models/` folder of this repository. Set `FM_ADMIN_KEY` in your
environment to avoid typing the key.

## The live dashboard
Deploys itself: Cloudflare Workers Builds watches the `main` branch of this repository (root directory `backend`),
runs `npm run build` and then `npx wrangler deploy` on every push.

A React app in `dashboard/` (Vite, Tailwind, shadcn/ui, Framer Motion, three.js 3D charts, Recharts). `npm run build`
puts it in `dashboard/dist`, and Cloudflare serves it at the Worker's main address. Anything that is not a file
(all of `/api/...`) goes to the Worker. Light and dark mode: the button at the top right.

Commands (run inside this folder):
| Command | What it does |
|---|---|
| `npm run ship` | Builds the dashboard and deploys (use after editing files yourself) |
| `npm run dev` then `npm run dash` | Local API on :8787, dashboard with live reload on :5173 |

### Stray light
The dashboard computes removal as 1 − (after − stray) ÷ (before − stray) on IR scatter. Stray is 40 counts for simulated
cartridges and 0 for real ones until it is measured with blank readings in v1; set it in `dashboard/src/lib/api.ts` (`strayFor`).

### Demo stream
`src/demo.ts` runs every 5 minutes (cron in `wrangler.toml`) and adds simulated cycles to the demo households only:
readings, predictions, alerts, the odd caused bypass, and a new cartridge when one wears out. Run it at once from
`POST /api/admin/demo-tick`. To stop it, delete the `[triggers]` block in `wrangler.toml` and push.

### Pages
- **Live data** (`/#live`): households, cartridges, charts, 3D chart of every cartridge.
- **Models** (`/#models`): model benchmark charts, a live scorecard of predictions vs what actually happened, and the model report.
  The benchmark tables come from the database (newest upload of each); any table not uploaded yet falls back to `models/results`.
- **Data hub** (`/#hub`, needs the admin key): add households, devices and cartridges; finish a cartridge with the liters it
  failed at; log a bench reading by hand; drag in a CSV of readings; log caused failures and notes; upload model result CSVs.
- **Docs** (`/#docs`): the three system diagrams (architecture, data flow, firmware cycle; drawn from
  `dashboard/src/lib/diagrams.ts`), the 3D twin roadmap, the simulator and prototype notes.
- **3D build guide** (`/guide/`): the base optics build guide from `prototype/`, copied in at build time.
- **3D twin** (`/twin/`).

After a new benchmark run you can also upload the results from Terminal:
`python runner/push_scores.py --api https://filter-monitor-api.<name>.workers.dev --admin-key <KEY> --run "Jan 12 real cartridges"`

To add a shadcn component later: `cd dashboard && npx shadcn@latest add dialog` (components.json is set up).

## For your own dashboard or the 3D twin
- List: `GET /api/households` (send `x-access-code` to include a real household)
- Page: `GET /api/households/<id>` gives devices and cartridges with their last reading and latest prediction
- Charts: `GET /api/cartridges/<id>/readings`, `/events`, `/predictions`
- Live: every 10 s call `GET /api/households/<id>/updates?since=<server_time from the last answer>`
  and add what comes back. Use `server_time`, not the browser clock.

## Free plan limits (Nov 2026)
D1: 10 databases, 500 MB each, plus daily row read and write limits. Workers: 100,000 requests a day.
This project uses a tiny part of that. If a dashboard is left open on many screens, raise the poll interval.

## Files
| File | What it is |
|---|---|
| `src/index.ts` | The Worker (all routes and access checks) |
| `dashboard/` | The live dashboard (React app, served at `/`) |
| `scripts/update.sh` | Used by `npm run update` |
| `schema.sql` | Tables, already applied to the `filter-monitor` database |
| `seed.sql` | Demo data from the v0 simulator; remove with `DELETE FROM households WHERE is_demo = 1;` |
| `wrangler.toml` | Worker settings and the database link |
| `runner/run_models.py` | Liters-left model runner |
| `runner/push_scores.py` | Uploads models/results tables to the Models page |
