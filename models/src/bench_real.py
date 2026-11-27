"""Real-data benchmark (clogging channel) on the public filter clogging data set.

Scenarios
  small6      : train on 6 run-to-failure filters (our cartridge count), test on others
  small6_cens : train on 6 filters whose tests stopped at 70% of life (no failures seen),
                like an aging run that ends at 125% of rated volume before the filter fails
  loo49       : leave-one-filter-out with all other 49 filters (lots of data)
  official    : the data set's own test split, one prediction per filter at its last reading

Usage: python bench_real.py [--reps 30] [--fast]
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import Parallel, delayed

sys.path.insert(0, str(Path(__file__).parent))
from real_data import load_train_uncensored, load_test, THR       # noqa: E402
from curves import ClogSoftplus                                   # noqa: E402
from prognosis import (Timer, LinearTrend, GradBoost, Similarity, OwnCurve,   # noqa: E402
                       HierBayes, PhysicsGP, GammaProcess, Calibrated, Ensemble)
from bench import evaluate, score                                 # noqa: E402

OUT = Path(__file__).resolve().parents[1] / "results"


COV = ("flow", "g_per_s")      # known at install: flow rate and dust feed (our analogue: flow, influent turbidity)


def factory(seed=0, calibrated=True):
    def f():
        c = ClogSoftplus(THR)
        ms = [Timer(), LinearTrend(), GradBoost(seed=seed), Similarity(), OwnCurve(c, seed=seed),
              HierBayes(c, seed=seed), HierBayes(c, seed=seed, cov_keys=COV),
              PhysicsGP(c, seed=seed), PhysicsGP(c, seed=seed, cov_keys=COV), GammaProcess(seed=seed)]
        ms.append(Ensemble(lambda: HierBayes(ClogSoftplus(THR), seed=seed), lambda: GradBoost(seed=seed)))
        if calibrated:
            ms.append(Calibrated(lambda: Ensemble(lambda: HierBayes(ClogSoftplus(THR), seed=seed),
                                                  lambda: GradBoost(seed=seed))))
            ms += [Calibrated(lambda: GradBoost(seed=seed)),
                   Calibrated(lambda: HierBayes(ClogSoftplus(THR), seed=seed)),
                   Calibrated(lambda: PhysicsGP(ClogSoftplus(THR), seed=seed))]
        return ms
    return f


def run_small(U, rep, censor):
    rng = np.random.default_rng(1000 + rep)
    idx = rng.permutation(len(U))
    tr = [U[i] for i in idx[:6]]
    te = [U[i] for i in idx[6:16]]
    if censor:
        tr = [u.censor_at(0.7 * u.life) for u in tr]
    return evaluate(factory(rep), tr, te, "small6_cens" if censor else "small6", rep)


def run_loo(U, i):
    tr = U[:i] + U[i + 1:]
    return evaluate(factory(i, calibrated=False), tr, [U[i]], "loo49", i)


def run_official(U, T, n_train, rep):
    rng = np.random.default_rng(2000 + rep)
    tr = U if n_train >= len(U) else [U[i] for i in rng.permutation(len(U))[:n_train]]
    rows = []
    for m in factory(rep, calibrated=n_train < 20)():
        m.fit(tr)
        for t in T:
            med, lo, hi = m.predict(t)
            true_x = t.cov["true_rul_s"] / t.to_report
            rows.append(dict(scenario=f"official_train{n_train}", rep=rep, model=m.name, unit=t.uid,
                             group=t.group, checkpoint=np.nan, life=t.x[-1] + true_x, true_rul=true_x,
                             pred=med, lo=lo, hi=hi, to_report=t.to_report, n_train=len(tr),
                             n_train_failed=len(tr)))
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--reps", type=int, default=30)
    ap.add_argument("--jobs", type=int, default=2)
    a = ap.parse_args()
    U, T = load_train_uncensored(), load_test()
    P = Parallel(n_jobs=a.jobs, verbose=0)
    rows = []
    for censor in (False, True):
        for r in P(delayed(run_small)(U, k, censor) for k in range(a.reps)):
            rows += r
    for r in P(delayed(run_loo)(U, i) for i in range(len(U))):
        rows += r
    for r in P(delayed(run_official)(U, T, n, k) for n, k in [(50, 0)] + [(6, k) for k in range(10)]):
        rows += r
    df = pd.DataFrame(rows)
    OUT.mkdir(exist_ok=True)
    df.to_csv(OUT / "real_predictions.csv", index=False)
    s = score(df)
    s.to_csv(OUT / "real_scores.csv")
    # official split: also RMSE in seconds for comparison with published numbers
    o = df[df.scenario.str.startswith("official")].copy()
    o["err_s"] = (o.pred - o.true_rul) * o.to_report
    rm = o.groupby(["scenario", "model"]).err_s.apply(lambda e: float(np.sqrt(np.nanmean(e ** 2)))).round(1)
    rm.to_csv(OUT / "real_official_rmse_s.csv")
    pd.set_option("display.width", 200)
    print(s.to_string())
    print(rm.to_string())


if __name__ == "__main__":
    main()
