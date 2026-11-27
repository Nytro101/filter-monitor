"""Liters-left for real cartridges, straight from the Supabase export (readings.csv, cartridges.csv).

    python liters_left.py --readings readings.csv \
        --finished <cartridge ids used for training> --out liters_left.json

What it does
  1. Turns before/after readings into device features (penetration, resistance ratio ...).
  2. Fits the chosen model on the finished cartridges (failed or stopped; censoring is handled).
  3. Predicts liters left (median and 90% band) for every other cartridge, plus the
     probability that it fails within the next 50 L. Output is JSON for the dashboard.

Default model: calibrated ensemble of the hierarchical-Bayes physics model and gradient
boosting (see the model report). With 0 failed training cartridges it falls back to the
physics model alone, because boosting needs failures to learn from.

Columns expected in readings.csv (master plan 5.4): cartridge_id, ts, side, liters,
ir_scatter, ir_ref, p1, p2, flow, temp. The stray-light value comes from your v1 black-card test.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
from units import Unit                                             # noqa: E402
from curves import Breakthrough                                    # noqa: E402
from prognosis import HierBayes, GradBoost, Ensemble, Calibrated   # noqa: E402
from sim_data import hampel, PEN_THR                               # noqa: E402
from filter_sim_core import mu_ratio                               # noqa: E402


def device_features(R: pd.DataFrame, stray: float) -> pd.DataFrame:
    R = R.sort_values("ts")
    b = R[R.side == "before"].reset_index(drop=True)
    a = R[R.side == "after"].reset_index(drop=True)
    n = min(len(a), len(b))
    a, b = a.iloc[:n], b.iloc[:n]
    ref0 = float(np.median(a.ir_ref[:3]))
    st = stray * a.ir_ref / ref0
    pen = (a.ir_scatter - st) / (b.ir_scatter - st).clip(lower=5)
    pen = hampel(pen.clip(-0.2, 1.5).to_numpy())
    mu = np.array([mu_ratio(t) for t in a.temp])
    Rh = (a.p1 - a.p2) / a.flow.clip(lower=1e-3) / mu
    return pd.DataFrame(dict(liters=a.liters.to_numpy(), pen=pen, r_ratio=(Rh / np.median(Rh[:3])).to_numpy()))


def unit_from(cid, f: pd.DataFrame, failed_at: float | None) -> Unit:
    return Unit(str(cid), f.liters.to_numpy(float), f.pen.to_numpy(float), PEN_THR, failed_at, {}, 1.0)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--readings", type=Path, required=True)
    ap.add_argument("--cartridges", type=Path, help="optional, not used yet (rated volume per cartridge later)")
    ap.add_argument("--finished", nargs="+", required=True, help="cartridge ids to train on")
    ap.add_argument("--failed-at", nargs="*", default=[],
                    help="id=liters for training cartridges that reached end of life (85%% removal); "
                         "others are treated as stopped without failing")
    ap.add_argument("--stray", type=float, default=40.0, help="stray-light counts from the black-card test")
    ap.add_argument("--out", type=Path, default=Path("liters_left.json"))
    a = ap.parse_args()
    R = pd.read_csv(a.readings)
    fails = {k: float(v) for k, v in (s.split("=") for s in a.failed_at)}
    feats = {cid: device_features(g, a.stray) for cid, g in R.groupby("cartridge_id")}
    train = [unit_from(c, feats[c], fails.get(c)) for c in a.finished if c in feats]
    if len(train) < 2:
        sys.exit("Need at least 2 finished cartridges to train.")
    n_failed = sum(u.life is not None for u in train)
    model = Calibrated(lambda: Ensemble(lambda: HierBayes(Breakthrough(PEN_THR)), lambda: GradBoost()))
    model.fit(train)
    out = dict(model=model.name, n_train=len(train), n_train_failed=n_failed, cartridges={})
    for cid, f in feats.items():
        if cid in a.finished or len(f) < 3:
            continue
        h = unit_from(cid, f, None)
        med, lo, hi = model.predict(h)
        # probability of failing within the next 50 L, from the physics posterior
        p = model.m.p if hasattr(model.m, "p") else model.m
        th, _ = p.sample(h)
        xg = h.x[-1] + np.array([0.0, 50.0])
        p50 = float(np.mean(p.curve.f(th, xg)[:, 1] >= PEN_THR))
        out["cartridges"][str(cid)] = dict(liters_used=float(h.x[-1]), liters_left=round(med, 1),
                                           band90=[round(lo, 1), round(hi, 1)],
                                           p_fail_next_50L=round(p50, 3),
                                           current_removal=round(1 - float(np.median(h.y[-3:])), 3))
    a.out.write_text(json.dumps(out, indent=2))
    print(json.dumps(out, indent=2)[:2000])


if __name__ == "__main__":
    main()
