"""Loader for the public filter clogging data set used as the real-data benchmark.

Hagmeyer, Mauthe, Dutt, Zeiler (2021), "Preventive to Predictive Maintenance",
Hochschule Esslingen; see Hagmeyer et al., IJPHM 12(2), doi:10.36001/ijphm.2021.v12i2.3087.
Non-woven filter mats loaded with ISO 12103-1 A2/A3/A4 dust in air. Failure at 600 Pa.
Copy obtained from github.com/thatboypage/industrial-filter-predictive-maintenance (MIT).
Confirm the data licence on the original Kaggle page ("Prognostics @ HSE") before publishing.

This is an AIR filter, so it only stands in for the clogging (pressure) channel of the
water filter monitor. It does not say anything about particle or organics breakthrough.
"""
from __future__ import annotations

from pathlib import Path
import numpy as np
import pandas as pd

from units import Unit

ROOT = Path(__file__).resolve().parents[1] / "data_real"
RHO = {"A2": 0.900, "A3": 1.025, "A4": 1.200}   # g/cm3 bulk density (data set description)
THR = 600.0


def _dust(s: str) -> str:
    return "A2" if "A2" in s else "A3" if "A3" in s else "A4"


def _units(df: pd.DataFrame, has_rul: bool, step: int, prefix: str) -> list[Unit]:
    out = []
    for no, r in df.groupby("Data_No"):
        r = r.sort_values("Time")
        r = r[r.Flow_rate > 1.0]                       # drop start-up rows (pump off)
        dust = _dust(r.Dust.iloc[0])
        feed = float(r.Dust_feed.iloc[0])              # mm3/s
        g_per_s = feed * RHO[dust] / 1000.0            # g/s
        t = r.Time.to_numpy()
        t = t - t[0]
        y = r.Differential_pressure.to_numpy()
        x = g_per_s * t                                # grams of dust fed
        life = None
        cross = np.nonzero(y >= THR)[0]                # find failure at full resolution
        if cross.size:
            c = cross[0]
            life = float(x[c])
            keep = np.r_[np.arange(0, c, step), c]
        else:
            keep = np.r_[np.arange(0, len(x) - 1, step), len(x) - 1]
        x, y = x[keep], y[keep]
        cov = dict(dust=dust, feed=feed, flow=float(np.median(r.Flow_rate)), g_per_s=g_per_s)
        if has_rul:
            cov["true_rul_s"] = float(r.RUL.iloc[-1])
        out.append(Unit(f"{prefix}{no}", x, y, THR, life, cov, 1.0 / g_per_s, dust))
    return out


def load_train_uncensored(step: int = 10) -> list[Unit]:
    """50 run-to-failure filters. step=10 keeps 1 reading per second."""
    df = pd.read_csv(ROOT / "Train_data_uncensored.csv")
    return _units(df, False, step, "tr")


def load_test(step: int = 10) -> list[Unit]:
    """50 filters observed up to a random point, with the true RUL in seconds."""
    df = pd.read_csv(ROOT / "Test_data.csv")
    return _units(df, True, step, "te")
