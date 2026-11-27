"""Figures for the model report. Run after bench_real.py, bench_sim.py, detect.py, diagnose.py."""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

sys.path.insert(0, str(Path(__file__).parent))
from real_data import load_train_uncensored, THR          # noqa: E402
from curves import ClogSoftplus, Breakthrough             # noqa: E402
from prognosis import HierBayes, GradBoost, Calibrated, Ensemble    # noqa: E402
from sim_data import simulate, to_unit, PEN_THR, RATED_L  # noqa: E402
from bench import score                                   # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
RES, FIG = ROOT / "results", ROOT / "figures"
FIG.mkdir(exist_ok=True)
plt.rcParams.update({"font.size": 10, "axes.spines.top": False, "axes.spines.right": False})
C = {"HB": "#1f6feb", "GB": "#d97706", "T": "#6b7280", "GP": "#059669", "S": "#9333ea"}

MAIN = ["Timer (fleet life)", "Timer (rated)", "Similarity (kernel)", "Gradient boosting",
        "Hierarchical Bayes physics", "Hierarchical Bayes physics + covariates",
        "Physics-guided GP", "Gamma process (random effect)",
        "Ensemble (Hier. Bayes + boosting) (calibrated)"]
SHORT = {"Timer (fleet life)": "Timer (fleet)", "Timer (rated)": "Timer (rated)",
         "Similarity (kernel)": "Similarity", "Gradient boosting": "Grad. boosting",
         "Hierarchical Bayes physics": "Hier. Bayes", "Hierarchical Bayes physics + covariates": "Hier. Bayes + cov",
         "Ensemble (Hier. Bayes + boosting) (calibrated)": "Ensemble (calibrated)",
         "Physics-guided GP": "Physics GP", "Physics-guided GP + covariates": "Physics GP + cov",
         "Gamma process (random effect)": "Gamma process"}


def mae_bars(scores, scenarios, labels, fname, title):
    s = scores.reset_index()
    fig, ax = plt.subplots(figsize=(9, 3.8))
    models = [m for m in MAIN if m in set(s.model)]
    w = 0.8 / len(scenarios)
    for k, sc in enumerate(scenarios):
        sub = [s[(s.scenario == sc) & (s.model == m)] for m in models]
        v = [r.MAE_pct_life.mean() if len(r) else np.nan for r in sub]
        xs = np.arange(len(models)) + k * w
        ax.bar(xs, np.nan_to_num(v, nan=0), w, label=labels[k])
        for x, val, r in zip(xs, v, sub):
            if np.isnan(val):
                ax.text(x, 1, "can't run" if len(r) else "not tested", ha="center", va="bottom",
                        fontsize=6.5, rotation=90)
            elif val > 40:
                ax.text(x, 39, f"{val:.0f}", ha="center", va="top", fontsize=6.5, rotation=90, color="white")
    ax.set_xticks(np.arange(len(models)) + 0.4 - w / 2)
    ax.set_xticklabels([SHORT[m] for m in models], rotation=25, ha="right")
    ax.set_ylabel("mean abs. error, % of filter life")
    ax.set_ylim(0, 40)
    ax.set_title(title)
    ax.legend(frameon=False, fontsize=8)
    fig.tight_layout(); fig.savefig(FIG / fname, dpi=150); plt.close(fig)


def coverage_plot(scores, scenario, fname, title):
    s = scores.reset_index()
    s = s[(s.scenario == scenario) & s.cover90.notna()]
    fig, ax = plt.subplots(figsize=(6, 4))
    for _, r in s.iterrows():
        if r.model.startswith("Own") or "this unit" in r.model or "Gamma" in r.model:
            continue
        col = C["S"] if "Ensemble" in r.model else C["HB"] if "Bayes" in r.model else C["GB"] if "boost" in r.model else C["GP"] if "GP" in r.model else C["T"]
        mk = "*" if "calibrated" in r.model else "o"
        ax.scatter(r.width_pct, r.cover90, c=col, marker=mk, s=120 if mk == "*" else 50)
        ax.annotate(r.model.replace("physics", "").replace("(random effect)", "")[:34], (r.width_pct, r.cover90),
                    fontsize=6.5, xytext=(4, 2), textcoords="offset points")
    ax.axhline(0.9, ls="--", c="k", lw=0.8)
    ax.set_xscale("log")
    ax.set_xlabel("median 90% band width, % of life (smaller is better)")
    ax.set_ylabel("share of true values inside 90% band")
    ax.set_title(title, fontsize=10)
    fig.tight_layout(); fig.savefig(FIG / fname, dpi=150); plt.close(fig)


def band_narrowing_real(fname):
    U = load_train_uncensored()
    rng = np.random.default_rng(7)
    idx = rng.permutation(len(U))
    tr = [U[i] for i in idx[:6]]
    u = U[idx[10]]
    hb = Calibrated(lambda: Ensemble(lambda: HierBayes(ClogSoftplus(THR)), lambda: GradBoost())).fit(tr)
    gb = GradBoost().fit(tr)
    fr = np.linspace(0.08, 0.97, 30)
    P, G = [], []
    for f in fr:
        h = u.upto(f * u.life)
        P.append(hb.predict(h)); G.append(gb.predict(h))
    P, G = np.array(P), np.array(G)
    x = fr * u.life * u.to_report
    true = (u.life - fr * u.life) * u.to_report
    fig, ax = plt.subplots(1, 2, figsize=(10, 3.8))
    ax[0].plot(u.x * u.to_report, u.y, c="k"); ax[0].axhline(THR, ls="--", c="crimson", lw=1)
    ax[0].set_xlabel("time (s)"); ax[0].set_ylabel("pressure drop (Pa)"); ax[0].set_title("Real filter (held out)")
    ax[1].plot(x, true, c="k", lw=2, label="true time left")
    ax[1].fill_between(x, P[:, 1] * u.to_report, P[:, 2] * u.to_report, color=C["HB"], alpha=.25,
                       label="ensemble 90% band (calibrated)")
    ax[1].plot(x, P[:, 0] * u.to_report, c=C["HB"], label="ensemble")
    ax[1].plot(x, G[:, 0] * u.to_report, c=C["GB"], ls="--", label="Grad. boosting")
    ax[1].set_xlabel("time used so far (s)"); ax[1].set_ylabel("predicted time left (s)")
    ax[1].set_title("Trained on 6 other filters"); ax[1].legend(frameon=False, fontsize=8)
    fig.tight_layout(); fig.savefig(FIG / fname, dpi=150); plt.close(fig)


def band_narrowing_sim(fname):
    tr = []
    s = 7000
    while len(tr) < 6:
        df, _ = simulate("natural", s); s += 1
        tr.append(to_unit(df, f"t{s}", cut_L=1.25 * RATED_L))
    while True:
        df, _ = simulate("natural", s); s += 1
        u = to_unit(df, "test")
        if u.life is not None:
            break
    hb = Calibrated(lambda: Ensemble(lambda: HierBayes(Breakthrough(PEN_THR)), lambda: GradBoost())).fit(tr)
    fr = np.linspace(0.08, 0.97, 30)
    P = np.array([hb.predict(u.upto(f * u.life)) for f in fr])
    x = fr * u.life
    fig, ax = plt.subplots(1, 2, figsize=(10, 3.8))
    ax[0].plot(df.liters, df.pen, ".", ms=3, c="k", label="measured")
    ax[0].plot(df.liters, 1 - df.true_removal, c="crimson", lw=1, label="true")
    ax[0].axhline(PEN_THR, ls="--", c="crimson", lw=0.8); ax[0].axvline(RATED_L, c="grey", ls=":")
    ax[0].set_xlim(0, u.life * 1.3); ax[0].set_ylim(0, 0.6)
    ax[0].set_xlabel("liters"); ax[0].set_ylabel("particle penetration (1 - removal)")
    ax[0].set_title("Simulated cartridge (SIMULATED)"); ax[0].legend(frameon=False, fontsize=8)
    ax[1].plot(x, u.life - x, c="k", lw=2, label="true liters left")
    ax[1].fill_between(x, P[:, 1], P[:, 2], color=C["HB"], alpha=.25, label="90% band")
    ax[1].plot(x, P[:, 0], c=C["HB"], label="ensemble (calibrated)")
    ax[1].plot(x, np.maximum(RATED_L - x, 0), c=C["T"], ls=":", label="rated-gallons timer")
    ax[1].set_xlabel("liters used"); ax[1].set_ylabel("predicted liters left")
    ax[1].set_title("Trained on 6 cartridges stopped at 125%"); ax[1].legend(frameon=False, fontsize=8)
    fig.tight_layout(); fig.savefig(FIG / fname, dpi=150); plt.close(fig)


def detect_fig(fname):
    d = pd.read_csv(RES / "detect_scores.csv", index_col=0)
    fig, ax = plt.subplots(1, 2, figsize=(9, 3.4))
    order = d.sort_values("detect_within_30L_oring").index
    ax[0].barh(order, d.loc[order, "detect_within_30L_oring"], color=C["HB"])
    ax[0].set_xlabel("cut O-ring caught within 30 L"); ax[0].set_xlim(0, 1)
    ax[1].barh(order, d.loc[order, "false_alarm_rate_healthy"], color=C["T"])
    ax[1].set_xlabel("healthy cartridges with a false alarm"); ax[1].set_xlim(0, 0.3)
    fig.suptitle("Sudden-failure detectors, tuned to the same false-alarm target (SIMULATED)", fontsize=10)
    fig.tight_layout(); fig.savefig(FIG / fname, dpi=150); plt.close(fig)


def diag_fig(fname):
    cms = np.load(RES / "diagnose_confusion.npy", allow_pickle=True).item()
    imp = pd.read_csv(RES / "diagnose_group_importance.csv")
    labels = ["healthy", "organics", "particle", "clogged", "bypass"]
    fig, ax = plt.subplots(1, 3, figsize=(13, 3.8), gridspec_kw=dict(width_ratios=[1, 1, 1.1]))
    for k, reg in enumerate(["plan", "big"]):
        cm = cms[f"{reg}|Random forest"].astype(float)
        cm = cm / cm.sum(1, keepdims=True)
        ax[k].imshow(cm, cmap="Blues", vmin=0, vmax=1)
        for i in range(5):
            for j in range(5):
                ax[k].text(j, i, f"{cm[i, j]:.2f}", ha="center", va="center", fontsize=7,
                           color="white" if cm[i, j] > .6 else "k")
        ax[k].set_xticks(range(5)); ax[k].set_xticklabels(labels, rotation=30, fontsize=7)
        ax[k].set_yticks(range(5)); ax[k].set_yticklabels(labels, fontsize=7)
        ax[k].set_xlabel("predicted"); ax[k].set_ylabel("true")
        ax[k].set_title({"plan": "Trained on planned 7 cartridges", "big": "Trained on 70 cartridges"}[reg], fontsize=9)
    r = imp[(imp.model == "Random forest")].set_index("regime").drop(columns="model").T
    r.plot.barh(ax=ax[2], color=[C["T"], C["HB"]])
    ax[2].set_xlabel("drop in macro F1 when sensor group is shuffled"); ax[2].legend(frameon=False, fontsize=8)
    ax[2].set_title("Which sensors the classifier relies on", fontsize=9)
    fig.suptitle("Failure-type classifier, random forest (SIMULATED)", fontsize=10)
    fig.tight_layout(); fig.savefig(FIG / fname, dpi=150); plt.close(fig)


if __name__ == "__main__":
    rs = pd.read_csv(RES / "real_scores.csv", index_col=[0, 1])
    mae_bars(rs, ["small6", "small6_cens", "loo49"],
             ["6 filters, all run to failure", "6 filters, stopped at 70% of life", "49 filters"],
             "real_mae.png", "Real filter clogging data: error in time-left prediction")
    coverage_plot(rs, "small6", "real_coverage.png", "Real data, 6 training filters: honest uncertainty?")
    band_narrowing_real("real_band.png")
    ss_path = RES / "sim_scores.csv"
    if ss_path.exists():
        ss = pd.read_csv(ss_path, index_col=[0, 1])
        mae_bars(ss, ["plan6", "full6", "skewed_plan6", "many30"],
                 ["6 carts stopped at 125% (plan)", "6 carts run to failure", "plan, wrong curve shape",
                  "30 carts run to failure"], "sim_mae.png",
                 "Simulated particle breakthrough: error in liters-left (SIMULATED)")
        coverage_plot(ss, "plan6", "sim_coverage.png", "Simulated, planned experiment (SIMULATED)")
    band_narrowing_sim("sim_band.png")
    detect_fig("detect.png")
    diag_fig("diagnose.png")
    print("figures in", FIG)
