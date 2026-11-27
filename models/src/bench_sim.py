"""Simulated benchmark for the particle-breakthrough channel (liters left until removal < 85%).

Development only: the simulator itself uses a logistic curve, which flatters the physics
models. The "skewed" scenario breaks that assumption on purpose.

Scenarios (each repeated --reps times with fresh cartridges)
  plan6        : 6 training cartridges whose aging stopped at 125% of rated (as in the plan)
  full6        : 6 training cartridges run to 200% of rated (all fail)
  skewed_plan6 : like plan6, but true curves are skewed; models still assume logistic
  many30       : 30 training cartridges run to 200%: does ML catch up with lots of data?
Test cartridges: 15 fresh natural cartridges per rep, run until they fail.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import Parallel, delayed

sys.path.insert(0, str(Path(__file__).parent))
from sim_data import simulate, to_unit, PEN_THR, RATED_L                       # noqa: E402
from curves import Breakthrough                                                 # noqa: E402
from prognosis import (RatedTimer, Timer, LinearTrend, GradBoost, Similarity,   # noqa: E402
                       OwnCurve, HierBayes, PhysicsGP, GammaProcess, Calibrated, Ensemble)
from bench import evaluate, score                                               # noqa: E402

OUT = Path(__file__).resolve().parents[1] / "results"


def factory(seed, calibrated=True):
    def f():
        c = Breakthrough(PEN_THR)
        ms = [RatedTimer(RATED_L), Timer(), LinearTrend(), GradBoost(seed=seed), Similarity(),
              OwnCurve(c, seed=seed), HierBayes(c, seed=seed), PhysicsGP(c, seed=seed),
              GammaProcess(seed=seed)]
        ms.append(Ensemble(lambda: HierBayes(Breakthrough(PEN_THR), seed=seed), lambda: GradBoost(seed=seed)))
        if calibrated:
            ms.append(Calibrated(lambda: Ensemble(lambda: HierBayes(Breakthrough(PEN_THR), seed=seed),
                                                  lambda: GradBoost(seed=seed))))
            ms += [Calibrated(lambda: GradBoost(seed=seed)),
                   Calibrated(lambda: HierBayes(Breakthrough(PEN_THR), seed=seed)),
                   Calibrated(lambda: PhysicsGP(Breakthrough(PEN_THR), seed=seed))]
        return ms
    return f


def cartridges(start_seed, n, shape, run_to, need_fail):
    out, s = [], start_seed
    while len(out) < n:
        df, _ = simulate("natural", s, run_to_mult=run_to, shape=shape)
        u = to_unit(df, f"{shape}{s}", cut_L=None)
        s += 1
        if need_fail and u.life is None:
            continue
        out.append((df, u))
    return out


def one(scn, rep, n_test=15):
    shape = "skewed" if scn.startswith("skewed") else "logistic"
    n_train = 30 if scn == "many30" else 6
    base = 100000 * (1 + ["plan6", "full6", "skewed_plan6", "many30"].index(scn)) + 1000 * rep
    tr = cartridges(base, n_train, shape, 2.0, need_fail=False)
    if scn in ("plan6", "skewed_plan6"):
        train = [to_unit(df, u.uid, cut_L=1.25 * RATED_L) for df, u in tr]
    else:
        train = [u for _, u in tr]
    test = [u for _, u in cartridges(base + 500, n_test, shape, 2.0, need_fail=True)]
    return evaluate(factory(rep, calibrated=n_train <= 6), train, test, scn, rep)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--reps", type=int, default=15)
    ap.add_argument("--jobs", type=int, default=2)
    a = ap.parse_args()
    jobs = [(s, r) for s in ("plan6", "full6", "skewed_plan6") for r in range(a.reps)]
    jobs += [("many30", r) for r in range(max(a.reps // 3, 2))]
    rows = []
    for r in Parallel(n_jobs=a.jobs)(delayed(one)(s, r) for s, r in jobs):
        rows += r
    df = pd.DataFrame(rows)
    OUT.mkdir(exist_ok=True)
    df.to_csv(OUT / "sim_predictions.csv", index=False)
    s = score(df)
    s.to_csv(OUT / "sim_scores.csv")
    pd.set_option("display.width", 200)
    print(s.to_string())


if __name__ == "__main__":
    main()
