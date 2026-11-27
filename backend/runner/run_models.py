"""Model runner: pulls data from the filter monitor API, runs liters-left, posts predictions back.

    python run_models.py --api https://filter-monitor-api.<you>.workers.dev --admin-key <ADMIN_KEY>
    python run_models.py ... --include-sim      # also predict simulated (demo) cartridges

Run it by hand, or on a schedule (Windows Task Scheduler, every hour).
Training set: cartridges with status 'stopped' or 'failed' (failed ones need failed_at_l),
              leaving out any with a caused-failure event.
Predicts:     every cartridge with status 'active'.
Uses models/src from this repository (or fm_models/src next to this folder), or pass --models-src.
The admin key can also come from the FM_ADMIN_KEY environment variable, so it is not typed each time.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import sys
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd


def call(api, key, path, payload=None, method=None):
    req = urllib.request.Request(api.rstrip("/") + path, method=method or ("POST" if payload is not None else "GET"),
                                 headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json",
                                          "User-Agent": "fm-model-runner"},
                                 data=None if payload is None else json.dumps(payload).encode())
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--api", required=True)
    ap.add_argument("--admin-key", default=os.environ.get("FM_ADMIN_KEY"))
    _root = Path(__file__).resolve().parents[2]
    _default_src = next((d for d in (_root / "models" / "src", _root / "fm_models" / "src") if d.exists()), _root / "models" / "src")
    ap.add_argument("--models-src", type=Path, default=_default_src)
    ap.add_argument("--stray", type=float, default=40.0, help="black-card stray-light counts from v1")
    ap.add_argument("--include-sim", action="store_true")
    ap.add_argument("--dry-run", action="store_true", help="print predictions, do not post them")
    a = ap.parse_args()
    if not a.admin_key:
        sys.exit("Give --admin-key or set FM_ADMIN_KEY.")
    sys.path.insert(0, str(a.models_src))
    from curves import Breakthrough                                     # noqa: E402
    from prognosis import HierBayes, GradBoost, Ensemble, Calibrated    # noqa: E402
    from liters_left import device_features, unit_from                  # noqa: E402
    from sim_data import PEN_THR                                        # noqa: E402

    carts = pd.DataFrame(json.loads(call(a.api, a.admin_key, "/api/admin/cartridges.json")))
    if not a.include_sim:
        carts = carts[carts.is_simulated == 0]
    R = pd.read_csv(io.StringIO(call(a.api, a.admin_key, "/api/admin/readings.csv")))
    R = R[R.cartridge_id.isin(carts.id)]
    feats = {cid: device_features(g, a.stray) for cid, g in R.groupby("cartridge_id")}

    # aging cartridges only: a caused failure (bypass, cut O-ring, pulse) is sudden, not wear
    done = carts[carts.status.isin(["stopped", "failed"]) & carts.id.isin(feats) & (carts.has_caused_failure == 0)]
    train = [unit_from(r.id, feats[r.id], r.failed_at_l if pd.notna(r.failed_at_l) else None) for r in done.itertuples()]
    if len(train) < 2:
        sys.exit(f"Only {len(train)} finished cartridges with readings. Need at least 2 to train.")
    n_failed = sum(u.life is not None for u in train)
    model = Calibrated(lambda: Ensemble(lambda: HierBayes(Breakthrough(PEN_THR)), lambda: GradBoost())).fit(train)
    physics = model.m.p if hasattr(model.m, "p") else model.m

    out = []
    for r in carts[carts.status == "active"].itertuples():
        f = feats.get(r.id)
        if f is None or len(f) < 3:
            continue
        h = unit_from(r.id, f, None)
        med, lo, hi = model.predict(h)
        th, _ = physics.sample(h)
        p50 = float(np.mean(physics.curve.f(th, np.array([h.x[-1], h.x[-1] + 50.0]))[:, 1] >= PEN_THR))
        out.append(dict(cartridge_id=r.id, model=model.name, model_version="fm_models 2026-11-26",
                        liters_used=float(h.x[-1]), liters_left=round(med, 1), band_lo=round(lo, 1),
                        band_hi=round(hi, 1), p_fail_next_50l=round(p50, 3),
                        current_removal=round(1 - float(np.median(h.y[-3:])), 3),
                        n_train=len(train), n_train_failed=n_failed))
    print(f"trained on {len(train)} cartridges ({n_failed} failed); {len(out)} predictions")
    for o in out:
        print(f"  {o['cartridge_id'][:8]}  used {o['liters_used']:.0f} L  left {o['liters_left']:.0f} L "
              f"[{o['band_lo']:.0f}, {o['band_hi']:.0f}]  p(fail in 50 L) {o['p_fail_next_50l']:.2f}")
    if out and not a.dry_run:
        print(call(a.api, a.admin_key, "/api/admin/predictions", out))


if __name__ == "__main__":
    main()
