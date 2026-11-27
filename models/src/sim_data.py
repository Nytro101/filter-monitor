"""Simulated cartridges -> the per-cycle features the device would compute -> Units.

Device-side features per cycle (before/after pair), all computable on the ESP32:
  pen        : particle penetration = (after scatter - stray) / (before scatter - stray),
               stray rescaled by the LED reference, Hampel-filtered for bubbles
  r_ratio    : hydraulic resistance (P1-P2)/flow, viscosity-corrected to 20 C, / its start value
  flow_ratio : flow / start flow
  fluor_rem  : 1 - after/before fluorescence (background-subtracted)
  rsd_after  : scatter RSD of the after sample
  d_*        : change since previous cycle
Truth (labels only): true removal, state, end of life.
"""
from __future__ import annotations

import math
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
from filter_sim_core import (SensorParams, CartridgeSim, make_params, RATED_L, uid,  # noqa: E402
                             mu_ratio)
from units import Unit                                                                # noqa: E402

PEN_THR = 0.15          # end of life: particle removal below 85% (NSF/ANSI 42 particulate class)


class SkewedSim(CartridgeSim):
    """Same cartridge, but particle breakthrough follows a skewed (Weibull-type) curve with a
    long early tail. The models still assume a logistic curve: this tests misspecification."""

    def particle_eta(self):
        p = self.p
        k = max(0.72 * p.V50_part / p.w_part, 1.5) * 0.6        # flatter, earlier onset
        g = 1.0 - math.exp(-math.log(2.0) * (max(self.V, 0) / p.V50_part) ** k)
        return p.eta0 - (p.eta0 - p.eta_end) * g


def hampel(y, k=3, n_sig=3.0):
    y = np.asarray(y, float).copy()
    out = y.copy()
    for i in range(len(y)):
        lo, hi = max(0, i - k), min(len(y), i + k + 1)
        w = y[lo:hi]
        med = np.median(w)
        mad = 1.4826 * np.median(np.abs(w - med)) + 1e-9
        if abs(y[i] - med) > n_sig * mad:
            out[i] = med
    return out


def simulate(mode: str, seed: int, run_to_mult: float = 2.0, shape: str = "logistic",
             stop_on_eol: bool = False):
    rng = np.random.default_rng(seed)
    p = make_params(rng, mode, "aging")
    p.run_to_L = run_to_mult * RATED_L
    cls = SkewedSim if shape == "skewed" else CartridgeSim
    sim = cls(p, SensorParams(), rng, "aging", datetime(2026, 12, 1, tzinfo=timezone.utc),
              uid("c", seed, mode, shape), uid("d", seed), True)
    rows, truths, q0 = sim.run()
    R = pd.DataFrame(rows)
    T = pd.DataFrame(truths)
    return features(R, T, q0, p), p


def features(R: pd.DataFrame, T: pd.DataFrame, q0: float, p) -> pd.DataFrame:
    s = SensorParams()
    b = R[R.side == "before"].reset_index(drop=True)
    a = R[R.side == "after"].reset_index(drop=True)
    ta = T[T.side == "after"].reset_index(drop=True)
    ref0 = float(np.median(a.ir_ref[:3]))
    stray = s.stray * a.ir_ref / ref0                       # calibrated with a black card, LED-scaled
    pen = (a.ir_scatter - stray) / (b.ir_scatter - stray).clip(lower=5)
    pen = hampel(pen.clip(-0.2, 1.5).to_numpy())
    mu = np.array([mu_ratio(t) for t in a.temp])
    R_h = (a.p1 - a.p2) / a.flow.clip(lower=1e-3) / mu
    r_ratio = R_h / np.median(R_h[:3])
    flow_ratio = a.flow / np.median(a.flow[:3])
    fb = b.fluor_365 - s.fluor_bg
    fa = a.fluor_365 - s.fluor_bg
    fluor_rem = 1 - fa / fb.clip(lower=1)
    df = pd.DataFrame(dict(
        liters=a.liters, pen=pen, r_ratio=r_ratio, flow_ratio=flow_ratio, fluor_rem=fluor_rem,
        rsd_after=a.scatter_rsd, rsd_before=b.scatter_rsd, scat_before=b.ir_scatter,
        p1=a.p1, temp=a.temp))
    for c in ("pen", "r_ratio", "flow_ratio", "fluor_rem", "rsd_after"):
        df["d_" + c] = df[c].diff().fillna(0.0)
    # truth
    df["true_liters"] = ta.true_liters
    df["true_removal"] = ta.true_removal_particle
    df["true_removal_org"] = ta.true_removal_org
    df["bypass_frac"] = ta.bypass_frac
    df["pulse"] = ta.pulse
    df["resistance_factor"] = ta.resistance_factor
    df["true_flow_ratio"] = ta.true_flow / q0
    state = np.where(ta.bypass_frac > 0, "bypass",
             np.where(ta.pulse, "particle_pulse",
             np.where(ta.true_removal_particle < 0.85, "particle_breakthrough",
             np.where(ta.true_flow / q0 < 0.5, "clogged",
             np.where(ta.true_removal_org < 0.5, "organics_breakthrough", "healthy")))))
    df["state"] = state
    df["mode"] = p.mode
    df["fail_at_L"] = p.fail_at_L if p.fail_at_L is not None else np.nan
    return df


def eol_particle(df: pd.DataFrame) -> float | None:
    """Metered liters at which true particle removal first drops below 85%."""
    i = np.nonzero(df.true_removal.to_numpy() < 1 - PEN_THR)[0]
    if not i.size:
        return None
    j = i[0]
    if j == 0:
        return float(df.liters.iloc[0])
    x0, x1 = df.liters.iloc[j - 1], df.liters.iloc[j]
    y0, y1 = 1 - df.true_removal.iloc[j - 1], 1 - df.true_removal.iloc[j]
    return float(x0 + (PEN_THR - y0) / max(y1 - y0, 1e-9) * (x1 - x0))


def to_unit(df: pd.DataFrame, name: str, cut_L: float | None = None) -> Unit:
    """Breakthrough channel as a Unit. cut_L = liters where the test stopped."""
    life = eol_particle(df)
    d = df if cut_L is None else df[df.liters <= cut_L]
    if cut_L is not None and life is not None and life > cut_L:
        life = None
    if life is not None:
        d = d[d.liters <= life + 10]
    return Unit(name, d.liters.to_numpy(float), d.pen.to_numpy(float), PEN_THR, life,
                cov={}, to_report=1.0)
