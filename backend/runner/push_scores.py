#!/usr/bin/env python3
"""Upload the model benchmark tables (models/results/*.csv) to the website's Models page.

  python push_scores.py --api https://filter-monitor-api.<name>.workers.dev --admin-key <KEY> --run "Jan 12 real cartridges"

The newest upload of each table is what the Models page shows. Same as dragging the CSVs into the Data Hub.
"""
import argparse, csv, json, os, sys, urllib.request
from pathlib import Path

TABLES = {"liters_left_real": "real_scores.csv", "liters_left_sim": "sim_scores.csv", "detect": "detect_scores.csv",
          "diagnose": "diagnose_scores.csv", "sensor_importance": "diagnose_group_importance.csv"}

def num(v):
    try:
        return float(v) if v not in ("", None) else None
    except ValueError:
        return v

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", required=True)
    ap.add_argument("--admin-key", default=os.environ.get("FM_ADMIN_KEY"))
    ap.add_argument("--results", type=Path, default=Path(__file__).resolve().parents[2] / "models" / "results")
    ap.add_argument("--run", default=None, help="a name for this run, shown on the Models page")
    ap.add_argument("--note", default=None)
    a = ap.parse_args()
    if not a.admin_key:
        sys.exit("give --admin-key or set FM_ADMIN_KEY")
    for table, fname in TABLES.items():
        f = a.results / fname
        if not f.exists():
            print(f"skip {fname} (not found)"); continue
        rows = [{k: num(v) for k, v in r.items()} for r in csv.DictReader(f.open())]
        body = json.dumps({"table": table, "run": a.run, "note": a.note, "rows": rows}).encode()
        req = urllib.request.Request(a.api.rstrip("/") + "/api/admin/model-scores", data=body, method="POST",
                                     headers={"Content-Type": "application/json", "Authorization": f"Bearer {a.admin_key}"})
        with urllib.request.urlopen(req) as r:
            print(f"{table}: {len(rows)} rows -> {json.loads(r.read())}")

if __name__ == "__main__":
    main()
