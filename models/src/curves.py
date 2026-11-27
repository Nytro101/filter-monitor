"""Physics curves for the degradation channels, in a transformed parameter space
so that a multivariate normal population prior makes sense.

clog_softplus  : depth filtration -> cake filtration transition (pressure vs load).
                 y = p0 * softplus(K (x - m0) / p0) * (1 + a * s / thr)  (a: compressible cake)
                 theta = [log p0, log K, m0, log a]
breakthrough   : removal drops from eta0 to eta_end on a logistic (Bohart-Adams/Thomas/
                 Yoon-Nelson are this same curve). Signal y = 1 - removal (penetration).
                 theta = [logit pen0, logit pen_end, log V50, log w]
hermia         : resistance ratio r(V) = R/R0 for the four Hermia blocking laws
                 (cake 1+x, intermediate e^x, standard (1-x/2)^-2, complete 1/(1-x)), x = k V
"""
from __future__ import annotations

import numpy as np


def softplus(z):
    return np.where(z > 30, z, np.log1p(np.exp(np.minimum(z, 30))))


def expit(z):
    return 1.0 / (1.0 + np.exp(-z))


class Curve:
    names: list[str]
    lower: np.ndarray
    upper: np.ndarray

    def sd_max(self) -> np.ndarray:
        """Largest allowed between-unit SD of each parameter (weakly informative hyperprior)."""
        return (self.upper - self.lower) / 3.0

    def f(self, theta, x):            # vectorised over theta rows if theta is 2-D
        raise NotImplementedError

    def init(self, x, y, thr) -> np.ndarray:
        raise NotImplementedError


class ClogSoftplus(Curve):
    names = ["log_p0", "log_K", "m0", "log_a"]

    def __init__(self, thr: float):
        self.thr = thr
        self.lower = np.array([np.log(1.0), np.log(1e-3), -50.0, np.log(1e-4)])
        self.upper = np.array([np.log(2000.0), np.log(1e5), 200.0, np.log(20.0)])

    def f(self, theta, x):
        th = np.atleast_2d(theta)
        p0 = np.exp(th[:, [0]]); K = np.exp(th[:, [1]]); m0 = th[:, [2]]; a = np.exp(th[:, [3]])
        s = p0 * softplus(K * (np.asarray(x)[None, :] - m0) / p0)
        y = s * (1.0 + a * s / self.thr)
        return y[0] if np.ndim(theta) == 1 else y

    def init(self, x, y, thr):
        xm = x.max() if len(x) else 1.0
        slope = max((y[-1] - y[len(y) // 2]) / max(x[-1] - x[len(x) // 2], 1e-9), 1e-2) if len(x) > 4 else thr / xm
        return np.array([np.log(30.0), np.log(slope), 0.3 * xm, np.log(0.05)])


class Breakthrough(Curve):
    """Penetration p(V) = pen0 + (pen_end - pen0) * logistic((V - V50)/w)."""
    names = ["logit_pen0", "logit_pen_end", "log_V50", "log_w"]

    def __init__(self, thr: float, shape: str = "logistic"):
        self.thr, self.shape = thr, shape
        self.lower = np.array([-8.0, -4.0, np.log(20.0), np.log(2.0)])
        self.upper = np.array([0.0, 4.0, np.log(5000.0), np.log(2000.0)])

    def f(self, theta, x):
        th = np.atleast_2d(theta)
        p0 = expit(th[:, [0]]); pe = expit(th[:, [1]])
        V50 = np.exp(th[:, [2]]); w = np.exp(th[:, [3]])
        z = (np.asarray(x)[None, :] - V50) / w
        if self.shape == "logistic":
            g = expit(z)
        else:                            # Weibull-type (skewed) breakthrough, V50 = median point
            xx = np.maximum(np.asarray(x)[None, :], 0) / V50
            k = np.maximum(V50 / w, 1.0)
            g = 1.0 - np.exp(-np.log(2.0) * xx ** k)
        y = p0 + (pe - p0) * g
        return y[0] if np.ndim(theta) == 1 else y

    def init(self, x, y, thr):
        return np.array([np.log(0.03 / 0.97), 0.0, np.log(450.0), np.log(40.0)])

    def sd_max(self):
        # ASSUMPTION for same-model, same-batch cartridges: breakthrough point within about
        # x1.6 at one SD (log V50 sd 0.5), width within about x2 (log w sd 0.7), end
        # penetration logit sd 0.8 (a run stopped before the plateau cannot pin this down;
        # a looser prior lets many guesses level off below the 15% line and "never fail").
        # Revisit all three after the first real aging cartridges.
        return np.array([1.5, 0.8, 0.5, 0.7])


def hermia_ratio(law: str, x):
    x = np.asarray(x, float)
    if law == "cake":
        return 1.0 + x
    if law == "intermediate":
        return np.exp(np.minimum(x, 6))
    if law == "standard":
        return (1.0 - np.minimum(x / 2.0, 0.9)) ** -2
    if law == "complete":
        return 1.0 / (1.0 - np.minimum(x, 0.99))
    raise ValueError(law)
