"""Failure-type classification per cycle (which way is the filter failing right now?).

Classes: healthy, organics_breakthrough, particle_breakthrough, clogged, bypass
(kaolin pulse cycles are an influent event and are labelled from the before channel).
Features are the device features at the current cycle plus short changes (sim_data.py).

Two training regimes
  plan     : the planned experiment, 4 natural + 1 bypass + 1 O-ring + 1 clog cartridge
  big      : 40 natural + 10 of each caused failure (what more cartridges would buy)
Tested on a separate fleet of fresh cartridges (whole cartridges never seen in training).
Grouped permutation importance by sensor: shuffles a whole sensor group at once
(per the SHAP-for-time-series caveat in the plan: group by sensor, not by feature).
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import f1_score, confusion_matrix, balanced_accuracy_score

sys.path.insert(0, str(Path(__file__).parent))
from sim_data import simulate          # noqa: E402

GROUPS = {
    "optics (IR scatter)": ["pen", "d_pen", "rsd_after", "rsd_before", "scat_before"],
    "pressure + flow": ["r_ratio", "d_r_ratio", "flow_ratio", "d_flow_ratio"],
    "fluorescence 365 nm": ["fluor_rem", "d_fluor_rem"],
    "liters": ["liters"],
}
FEATS = [f for g in GROUPS.values() for f in g]
CLASSES = ["healthy", "organics_breakthrough", "particle_breakthrough", "clogged", "bypass"]


def make(seed0, n):
    dfs = []
    k = 0
    for mode, m in n.items():
        for i in range(m):
            df, _ = simulate(mode, seed0 + 10000 * list(n).index(mode) + i, run_to_mult=1.5)
            df["cart"] = f"{mode}{seed0}_{i}"
            dfs.append(df)
            k += 1
    d = pd.concat(dfs, ignore_index=True)
    d = d[d.state != "particle_pulse"]
    return d


def models():
    return {
        "Logistic regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, C=1.0,
                                                                                    class_weight="balanced")),
        "Random forest": RandomForestClassifier(300, min_samples_leaf=3, class_weight="balanced",
                                                random_state=0, n_jobs=1),
        "Gradient boosting": HistGradientBoostingClassifier(max_iter=200, learning_rate=0.05,
                                                            class_weight="balanced", random_state=0),
    }


def group_importance(m, X, y, rng, reps=3):
    base = f1_score(y, m.predict(X), average="macro", labels=CLASSES, zero_division=0)
    out = {}
    for g, cols in GROUPS.items():
        drops = []
        for _ in range(reps):
            Xp = X.copy()
            idx = rng.permutation(len(Xp))
            Xp[cols] = X[cols].to_numpy()[idx]
            drops.append(base - f1_score(y, m.predict(Xp), average="macro", labels=CLASSES, zero_division=0))
        out[g] = float(np.mean(drops))
    return out


def run():
    test = make(900000, {"natural": 20, "bypass": 6, "oring": 6, "clog": 6})
    regimes = {"plan": {"natural": 4, "bypass": 1, "oring": 1, "clog": 1},
               "big": {"natural": 40, "bypass": 10, "oring": 10, "clog": 10}}
    rows, imps, cms = [], [], {}
    rng = np.random.default_rng(0)
    for reg, n in regimes.items():
        reps = 5 if reg == "plan" else 1
        for rep in range(reps):
            tr = make(1000 * (rep + 1) + (0 if reg == "plan" else 500000), n)
            for name, m in models().items():
                m.fit(tr[FEATS], tr.state)
                p = m.predict(test[FEATS])
                rows.append(dict(regime=reg, rep=rep, model=name,
                                 macro_F1=f1_score(test.state, p, average="macro", labels=CLASSES, zero_division=0),
                                 balanced_acc=balanced_accuracy_score(test.state, p),
                                 **{f"F1_{c}": f1_score(test.state, p, labels=[c], average="macro", zero_division=0)
                                    for c in CLASSES}))
                if rep == 0:
                    imps.append(dict(regime=reg, model=name, **group_importance(m, test[FEATS], test.state, rng)))
                    cms[(reg, name)] = confusion_matrix(test.state, p, labels=CLASSES)
    return pd.DataFrame(rows), pd.DataFrame(imps), cms


if __name__ == "__main__":
    out = Path(__file__).resolve().parents[1] / "results"
    r, imp, cms = run()
    s = r.groupby(["regime", "model"]).mean(numeric_only=True).drop(columns="rep").round(3)
    s.to_csv(out / "diagnose_scores.csv")
    imp.round(3).to_csv(out / "diagnose_group_importance.csv", index=False)
    np.save(out / "diagnose_confusion.npy", {f"{k[0]}|{k[1]}": v for k, v in cms.items()}, allow_pickle=True)
    pd.set_option("display.width", 220)
    print(s.to_string()); print(imp.round(3).to_string())
