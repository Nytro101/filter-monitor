"""Common data structure for degradation channels.

A Unit is one filter (or one cartridge channel). Every model sees only:
  x : usage axis (liters, or dust mass), increasing
  y : degradation signal (pressure drop, resistance ratio, 1 - removal ...)
  thr : failure threshold on y (failure when y >= thr)
  life : x at first crossing, or None if never seen (censored)
  cov : dict of covariates known at install time (flow, dust type, ...)
  to_time : factor to turn x into the reporting unit (seconds or liters)
"""
from __future__ import annotations

from dataclasses import dataclass, field
import numpy as np


@dataclass
class Unit:
    uid: str
    x: np.ndarray
    y: np.ndarray
    thr: float
    life: float | None
    cov: dict = field(default_factory=dict)
    to_report: float = 1.0          # multiply x-units by this to get report units
    group: str = ""

    def upto(self, x_now: float) -> "Unit":
        """History observed up to x_now (what the device knows at that moment)."""
        m = self.x <= x_now
        return Unit(self.uid, self.x[m], self.y[m], self.thr, None, self.cov, self.to_report, self.group)

    def censor_at(self, x_cut: float) -> "Unit":
        """Training unit whose test stopped at x_cut (life known only if failed before)."""
        m = self.x <= x_cut
        life = self.life if (self.life is not None and self.life <= x_cut) else None
        return Unit(self.uid, self.x[m], self.y[m], self.thr, life, self.cov, self.to_report, self.group)


def first_crossing(xgrid: np.ndarray, paths: np.ndarray, thr: float) -> np.ndarray:
    """paths: (n_samples, n_grid). Returns x of first crossing; inf if never."""
    hit = paths >= thr
    any_hit = hit.any(axis=1)
    idx = hit.argmax(axis=1)
    out = np.full(paths.shape[0], np.inf)
    out[any_hit] = xgrid[idx[any_hit]]
    return out


def summarize(rul_samples: np.ndarray, cap: float) -> tuple[float, float, float]:
    """Median and 90% interval of RUL samples; inf (never crossing) capped."""
    s = np.minimum(np.asarray(rul_samples, float), cap)
    s = s[np.isfinite(s)]
    if len(s) == 0:
        return cap, cap, cap
    return float(np.median(s)), float(np.quantile(s, 0.05)), float(np.quantile(s, 0.95))
