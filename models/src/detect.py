"""Sudden-failure detection (bypass, cut O-ring) on simulated cartridges.

Each cartridge is self-referencing: noise scale comes from its own first 15 cycles.
Step statistic per channel:  z_c(t) = (x_c(t) - median(x_c[t-6 .. t-1])) / s_c
Channels: penetration (up = bad), log resistance ratio (down = leak path), log flow ratio (up).

Detectors (thresholds tuned on separate training cartridges to a matched false-alarm rate:
at most 10% of healthy cartridges raise any alarm before end of life)
  Shewhart   : max |z| over channels
  CUSUM      : one-sided CUSUM on each channel's z (direction of failure), max over channels
  EWMA       : exponentially weighted z, max over channels
  T2         : sum of z^2 over channels (multivariate, Hotelling-type with diagonal covariance)
  BOCPD      : Bayesian online changepoint detection (Adams & MacKay 2007), Gaussian model,
               alarm on P(changepoint within the last 2 cycles), max over channels
Score: detection rate within 30 L, delay in liters, false-alarm rate on fresh healthy cartridges.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats

sys.path.insert(0, str(Path(__file__).parent))
from sim_data import simulate, eol_particle            # noqa: E402

CH = [("pen", +1, False), ("r_ratio", -1, True), ("flow_ratio", +1, True)]
BASE, WIN = 15, 6


def zstats(df):
    Z = []
    for col, sign, logit in CH:
        x = df[col].to_numpy(float)
        x = np.log(np.clip(x, 1e-3, None)) if logit else x
        ref = np.array([np.median(x[max(0, t - WIN):t]) if t > 0 else x[0] for t in range(len(x))])
        d = x - ref
        s = 1.4826 * np.median(np.abs(d[1:BASE] - np.median(d[1:BASE]))) + 1e-6
        Z.append(sign * d / s)
    return np.array(Z)                     # (channels, cycles), positive = toward failure


def det_shewhart(Z):
    return np.max(np.abs(Z), axis=0)


def det_cusum(Z, k=0.5):
    S = np.zeros_like(Z)
    for t in range(1, Z.shape[1]):
        S[:, t] = np.maximum(0, S[:, t - 1] + Z[:, t] - k)
    return S.max(axis=0)


def det_ewma(Z, lam=0.3):
    E = np.zeros_like(Z)
    for t in range(1, Z.shape[1]):
        E[:, t] = lam * Z[:, t] + (1 - lam) * E[:, t - 1]
    return E.max(axis=0)


def det_t2(Z):
    return (np.clip(Z, -50, 50) ** 2).sum(axis=0)


def bocpd(x, hazard=1 / 150, mu0=0.0, k0=0.1, sig=1.0):
    """Gaussian with known noise sig and Normal prior on the mean. Returns P(r_t <= 1)."""
    T = len(x)
    R = np.zeros(T + 1); R[0] = 1.0
    mus, ks = np.array([mu0]), np.array([k0])
    out = np.zeros(T)
    for t in range(T):
        pv = sig ** 2 * (1 + 1 / ks)
        pred = stats.norm.pdf(x[t], mus, np.sqrt(pv))
        rr = R[: t + 1]
        growth = rr * pred * (1 - hazard)
        cp = (rr * pred * hazard).sum()
        newR = np.r_[cp, growth]
        newR /= newR.sum() + 1e-300
        R = newR
        mus = np.r_[mu0, (ks * mus + x[t]) / (ks + 1)]
        ks = np.r_[k0, ks + 1]
        out[t] = R[:2].sum() if t > BASE else 0.0
    return out


def det_bocpd(Z):
    return np.max([bocpd(np.clip(z, -30, 30)) for z in Z], axis=0)


DETECTORS = dict(Shewhart=det_shewhart, CUSUM=det_cusum, EWMA=det_ewma, T2=det_t2, BOCPD=det_bocpd)


def fleet(seed0, n_nat, n_by, n_or):
    out = []
    for i in range(n_nat):
        df, p = simulate("natural", seed0 + i, run_to_mult=1.5)
        out.append(("natural", df))
    for i in range(n_by):
        out.append(("bypass", simulate("bypass", seed0 + 1000 + i, run_to_mult=1.0)[0]))
    for i in range(n_or):
        out.append(("oring", simulate("oring", seed0 + 2000 + i, run_to_mult=1.0)[0]))
    return out


def stat_series(df, name):
    return DETECTORS[name](zstats(df))


def healthy_part(df):
    eol = eol_particle(df)
    m = df.state.isin(["healthy", "organics_breakthrough"]).to_numpy().copy()
    if eol is not None:
        m &= (df.liters < eol).to_numpy()
    return m


def tune(train, name, fa=0.10):
    peaks = []
    for mode, df in train:
        if mode != "natural":
            continue
        s = stat_series(df, name)
        m = healthy_part(df)
        m[:BASE + 1] = False
        peaks.append(s[m].max() if m.any() else 0.0)
    return float(np.quantile(peaks, 1 - fa)) * 1.0001


def run(seed_train=1, seed_test=50000, n_nat=40, n_fail=25):
    train = fleet(seed_train, n_nat, 0, 0)
    test = fleet(seed_test, n_nat, n_fail, n_fail)
    rows = []
    for name in DETECTORS:
        thr = tune(train, name)
        for mode, df in test:
            s = stat_series(df, name)
            alarm = np.nonzero((s > thr) & (np.arange(len(s)) > BASE))[0]
            if mode == "natural":
                m = healthy_part(df)
                fa = bool(np.any((s > thr) & m & (np.arange(len(s)) > BASE)))
                rows.append(dict(detector=name, mode=mode, false_alarm=fa))
            else:
                onset = df.fail_at_L.iloc[0]
                after = alarm[df.liters.to_numpy()[alarm] >= onset] if alarm.size else alarm
                early = alarm[df.liters.to_numpy()[alarm] < onset] if alarm.size else alarm
                delay = float(df.liters.iloc[after[0]] - onset) if after.size else np.nan
                rows.append(dict(detector=name, mode=mode, false_alarm=bool(early.size),
                                 detected=bool(after.size) and delay <= 30, delay_L=delay))
    return pd.DataFrame(rows)


def summarize(r):
    nat = r[r["mode"] == "natural"].groupby("detector").false_alarm.mean().rename("false_alarm_rate_healthy")
    f = r[r["mode"] != "natural"]
    g = f.groupby(["detector", "mode"])
    s = pd.DataFrame(dict(detect_within_30L=g.detected.mean(), median_delay_L=g.delay_L.median()))
    s = s.unstack("mode")
    s.columns = [f"{a}_{b}" for a, b in s.columns]
    return pd.concat([nat, s], axis=1).round(3)


if __name__ == "__main__":
    out = Path(__file__).resolve().parents[1] / "results"
    r = run()
    r.to_csv(out / "detect_raw.csv", index=False)
    s = summarize(r)
    s.to_csv(out / "detect_scores.csv")
    print(s.to_string())
