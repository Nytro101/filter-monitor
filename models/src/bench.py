"""Shared benchmark loop: train on some units, predict held-out units at checkpoints."""
from __future__ import annotations

import time
import numpy as np
import pandas as pd

from units import Unit

CHECKPOINTS = (0.25, 0.5, 0.75, 0.9)


def evaluate(models_factory, train: list[Unit], test: list[Unit], scenario: str, rep: int,
             checkpoints=CHECKPOINTS) -> list[dict]:
    """models_factory() -> list of fresh model objects. Test units must have a known life."""
    rows = []
    for m in models_factory():
        t0 = time.time()
        try:
            m.fit(train)
            fit_ok = True
        except Exception as e:           # a model that cannot train here is a result too
            fit_ok = False
            err = repr(e)[:80]
        for u in test:
            if u.life is None:
                continue
            for cp in checkpoints:
                h = u.upto(cp * u.life)
                true = u.life - h.x[-1]
                if fit_ok and len(h.x) >= 2:
                    try:
                        med, lo, hi = m.predict(h)
                    except Exception:
                        med = lo = hi = np.nan
                else:
                    med = lo = hi = np.nan
                rows.append(dict(scenario=scenario, rep=rep, model=m.name, unit=u.uid, group=u.group,
                                 checkpoint=cp, life=u.life, true_rul=true, pred=med, lo=lo, hi=hi,
                                 to_report=u.to_report, n_train=len(train),
                                 n_train_failed=sum(t.life is not None for t in train)))
        rows[-1]["fit_seconds"] = time.time() - t0
    return rows


def score(df: pd.DataFrame, by=("scenario", "model")) -> pd.DataFrame:
    d = df.copy()
    d["err_pct"] = 100 * (d.pred - d.true_rul) / d.life
    d["abs_pct"] = d.err_pct.abs()
    has_int = d.lo.notna() & d.hi.notna() & (d.hi > d.lo)
    d["covered"] = np.where(has_int, (d.lo <= d.true_rul) & (d.true_rul <= d.hi), np.nan)
    d["width_pct"] = np.where(has_int, 100 * (d.hi - d.lo) / d.life, np.nan)
    d["late"] = (d.err_pct > 10).astype(float).where(d.pred.notna())       # says >10% life more than truth
    d["lo_unsafe"] = np.where(has_int, d.lo > d.true_rul, np.nan)          # even the cautious bound is late
    d["ran"] = d.pred.notna().astype(float)
    g = d.groupby(list(by))
    out = pd.DataFrame(dict(
        MAE_pct_life=g.abs_pct.mean(),
        median_AE_pct=g.abs_pct.median(),
        bias_pct=g.err_pct.mean(),
        cover90=g.covered.mean(),
        width_pct=g.width_pct.median(),
        late_rate=g.late.mean(),
        lowbound_late=g.lo_unsafe.mean(),
        ran=g.ran.mean(),
        n=g.size()))
    return out.round(3)
