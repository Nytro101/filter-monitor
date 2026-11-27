"""Remaining-life (prognosis) models. All share one interface:

    m = Model(...); m.fit(train_units); m.predict(history_unit) -> (median, q05, q95)

RUL is returned in x-units (grams of dust, or liters). Training units may be censored
(life None): models that need failure labels simply cannot use those units, which is
exactly the situation of a real aging run that stops at 125% of rated volume.

Models
  Timer            : population life distribution only (what "change every N gallons" does)
  RatedTimer       : manufacturer rating only (sim data)
  LinearTrend      : extrapolate the unit's own recent slope
  GradBoost        : quantile gradient boosting on hand features (PHM 2020 3rd-place style)
  Similarity       : kernel regression on curve similarity to past units (PHM 2020 style)
  OwnCurve         : physics curve fitted to this unit alone (no pooling)
  HierBayes        : physics curve with a population prior learned from past units
                     (empirical-Bayes hierarchical model, Laplace posterior, autocorrelation-
                     corrected noise). Censored units still teach the prior.
  PhysicsGP        : HierBayes + Gaussian-process residual correction (physics-guided GP:
                     physics as the GP mean, kernel hyperparameters learned from past units)
  GammaProcess     : Lawless-Crowder random-effect gamma process (monotone degradation)
"""
from __future__ import annotations

import warnings
import numpy as np
from scipy.optimize import least_squares, minimize
from scipy.special import gammaln
from scipy import stats

from units import Unit, first_crossing, summarize

warnings.filterwarnings("ignore", category=RuntimeWarning)


# ------------------------------------------------------------------ helpers
def recent_slope(x, y, frac):
    if len(x) < 3:
        return 0.0
    m = x >= x[-1] * (1 - frac)
    if m.sum() < 3:
        m = np.arange(len(x)) >= len(x) - 3
    return float(np.polyfit(x[m], y[m], 1)[0])


def eff_sigma(res):
    """Residual SD inflated for lag-1 autocorrelation (effective sample size)."""
    res = np.asarray(res)
    sd = float(np.std(res)) + 1e-9
    if len(res) < 5:
        return sd
    rho = np.corrcoef(res[:-1], res[1:])[0, 1]
    rho = float(np.clip(np.nan_to_num(rho), 0, 0.995))
    return sd * np.sqrt((1 + rho) / (1 - rho))


class Base:
    name = "base"
    needs_labels = False

    def fit(self, train: list[Unit]):
        self.train = train
        lives = [u.life for u in train if u.life is not None]
        xmax = max([u.x[-1] for u in train] + lives + [1.0])
        self.cap = 3.0 * xmax
        return self

    def grid(self, x_now, n=160):
        return x_now + np.linspace(0, self.cap, n) ** 1.0


# ------------------------------------------------------------------ baselines
class Timer(Base):
    name = "Timer (fleet life)"
    needs_labels = True

    def fit(self, train):
        super().fit(train)
        self.lives = np.array([u.life for u in train if u.life is not None])
        return self

    def predict(self, h: Unit):
        x_now = h.x[-1]
        if len(self.lives) == 0:
            return np.nan, np.nan, np.nan
        s = self.lives[self.lives > x_now] - x_now
        if len(s) == 0:
            return 0.0, 0.0, 0.0
        return summarize(s, self.cap)


class RatedTimer(Base):
    name = "Timer (rated)"

    def __init__(self, rated):
        self.rated = rated

    def predict(self, h):
        r = max(self.rated - h.x[-1], 0.0)
        return r, r, r


class LinearTrend(Base):
    name = "Own trend (linear)"

    def predict(self, h):
        x_now, y_now = h.x[-1], h.y[-1]
        s = recent_slope(h.x, h.y, 0.2)
        if s <= 0:
            return self.cap, self.cap, self.cap
        r = min((h.thr - y_now) / s, self.cap)
        return r, np.nan, np.nan


def features(h: Unit):
    x, y = h.x, h.y
    x_now, y_now = x[-1], y[-1]
    f = [x_now, y_now, y_now / h.thr, recent_slope(x, y, 0.1), recent_slope(x, y, 0.3),
         np.interp(0.5 * x_now, x, y)]
    f += [v for k, v in sorted(h.cov.items()) if isinstance(v, (int, float)) and not k.startswith("true")]
    return np.array(f, float)


class GradBoost(Base):
    name = "Gradient boosting"
    needs_labels = True

    def __init__(self, cuts=25, seed=0):
        self.cuts, self.seed = cuts, seed

    def fit(self, train):
        super().fit(train)
        from sklearn.ensemble import HistGradientBoostingRegressor
        rng = np.random.default_rng(self.seed)
        X, Y = [], []
        for u in train:
            if u.life is None:
                continue
            for c in rng.uniform(0.05, 1.0, self.cuts):
                hx = u.upto(c * u.life)
                if len(hx.x) < 4:
                    continue
                X.append(features(hx)); Y.append(u.life - hx.x[-1])
        self.ok = len(X) >= 20
        if not self.ok:
            return self
        X, Y = np.array(X), np.array(Y)
        kw = dict(max_iter=200, learning_rate=0.05, max_leaf_nodes=15, min_samples_leaf=5)
        self.m = {q: HistGradientBoostingRegressor(loss="quantile", quantile=q, **kw).fit(X, Y)
                  for q in (0.05, 0.5, 0.95)}
        return self

    def predict(self, h):
        if not self.ok:
            return np.nan, np.nan, np.nan
        f = features(h)[None]
        p = {q: float(max(m.predict(f)[0], 0)) for q, m in self.m.items()}
        lo, hi = min(p[0.05], p[0.5]), max(p[0.95], p[0.5])
        return p[0.5], lo, hi


class Similarity(Base):
    name = "Similarity (kernel)"
    needs_labels = True

    def predict(self, h):
        x_now = h.x[-1]
        d, r = [], []
        w_recent = np.where(h.x >= 0.7 * x_now, 3.0, 1.0)
        for u in self.train:
            if u.life is None or u.life <= x_now or len(u.x) < 3:
                continue
            yu = np.interp(h.x, u.x, u.y)
            d.append(np.sqrt(np.average((yu - h.y) ** 2, weights=w_recent)))
            r.append(u.life - x_now)
        if not d:
            labeled = [u for u in self.train if u.life is not None]
            return (np.nan, np.nan, np.nan) if not labeled else (0.0, 0.0, 0.0)
        d, r = np.array(d), np.array(r)
        bw = max(np.median(d), 1e-6)
        w = np.exp(-0.5 * (d / bw) ** 2) + 1e-12
        o = np.argsort(r)
        cw = np.cumsum(w[o]) / w.sum()
        q = lambda p: float(r[o][np.searchsorted(cw, p)])
        return q(0.5), q(0.05), q(0.95)


# ------------------------------------------------------------------ physics curve models
class _CurveMixin:
    def _fit_unit(self, u: Unit, prior=None, theta0=None):
        """MAP fit. prior = (mu, Linv) with Linv = chol(Sigma)^-1."""
        c = self.curve
        th0 = c.init(u.x, u.y, u.thr) if theta0 is None else theta0
        th0 = np.clip(th0, c.lower + 1e-6, c.upper - 1e-6)
        sig = getattr(self, "sigma", None) or max(np.std(u.y) * 0.05, 1e-6)

        def resid(t):
            r = (c.f(t, u.x) - u.y) / sig
            if prior is not None:
                r = np.r_[r, prior[1] @ (t - prior[0])]
            return r

        res = least_squares(resid, th0, bounds=(c.lower, c.upper), max_nfev=400)
        return res

    def _paths(self, thetas, xg):
        return self.curve.f(thetas, xg)


class OwnCurve(Base, _CurveMixin):
    name = "Physics curve, this unit only"

    def __init__(self, curve, n=300, seed=0):
        self.curve, self.n, self.rng = curve, n, np.random.default_rng(seed)

    def predict(self, h):
        if len(h.x) < len(self.curve.names) + 2:
            return np.nan, np.nan, np.nan
        self.sigma = None
        res = self._fit_unit(h)
        r = res.fun * (max(np.std(h.y) * 0.05, 1e-6))
        sig = eff_sigma(r)
        J = res.jac * (max(np.std(h.y) * 0.05, 1e-6)) / sig
        cov = np.linalg.pinv(J.T @ J + 1e-6 * np.eye(J.shape[1]))
        th = self.rng.multivariate_normal(res.x, cov, self.n, check_valid="ignore")
        th = np.clip(th, self.curve.lower, self.curve.upper)
        xg = self.grid(h.x[-1])
        t = first_crossing(xg, self._paths(th, xg), h.thr) - h.x[-1]
        return summarize(t, self.cap)


class HierBayes(Base, _CurveMixin):
    name = "Hierarchical Bayes physics"

    def __init__(self, curve, n=400, shrink=0.3, seed=0, cov_keys=(), ridge=2.0):
        self.curve, self.n, self.shrink = curve, n, shrink
        self.rng = np.random.default_rng(seed)
        self.cov_keys, self.ridge = tuple(cov_keys), ridge
        if self.cov_keys:
            self.name = self.name + " + covariates"

    def _z(self, u):
        return np.array([np.log(max(float(u.cov[k]), 1e-12)) for k in self.cov_keys], float)

    def _prior_mean(self, u):
        if not self.cov_keys:
            return self.mu
        return self.mu + self.B @ ((self._z(u) - self.zm) / self.zs)

    def fit(self, train, n_iter=8):
        """Empirical-Bayes hierarchical fit by EM with Laplace approximations.
        E-step: each unit's posterior (mean m_j, covariance C_j) under the current prior.
        M-step: mu = mean(m_j), Sigma = mean(C_j + (m_j - mu)(m_j - mu)^T).
        A unit that has not failed yet leaves its breakthrough parameters uncertain (large C_j),
        so it widens the prior instead of dragging the mean to an extreme value.
        The starting prior is the curve's physics default (built around the rated volume)."""
        super().fit(train)
        c = self.curve
        span = c.upper - c.lower
        mu = np.clip(np.mean([c.init(u.x, u.y, u.thr) for u in train], axis=0), c.lower, c.upper)
        S_max = np.diag(c.sd_max() ** 2)
        S = S_max.copy()
        floor = np.diag((span * 0.01) ** 2)
        # starting noise: robust scale of first differences
        self.sigma = float(np.median([1.4826 * np.median(np.abs(np.diff(u.y))) / np.sqrt(2) + 1e-9
                                      for u in train if len(u.y) > 3]))
        self.cov_ready = False
        for it in range(n_iter):
            Linv = np.linalg.inv(np.linalg.cholesky(S))
            ms, Cs, res_all = [], [], []
            for u in train:
                mu_u = self._prior_mean(u) if self.cov_ready else mu
                r = self._fit_unit(u, prior=(mu_u, Linv), theta0=mu_u)
                rr = c.f(r.x, u.x) - u.y
                sig_u = max(eff_sigma(rr) if len(rr) > 5 else self.sigma, self.sigma)
                J = r.jac.copy()
                J[: len(u.x)] *= self.sigma / sig_u
                ms.append(r.x)
                Cs.append(np.linalg.pinv(J.T @ J))
                res_all.append(rr)
            ms = np.array(ms)
            mu = ms.mean(axis=0)
            if self.cov_keys:                  # ridge regression of the prior mean on covariates
                Z = np.array([self._z(u) for u in train])
                self.zm, self.zs = Z.mean(0), Z.std(0) + 1e-9
                Zs = (Z - self.zm) / self.zs
                self.B = np.linalg.solve(Zs.T @ Zs + self.ridge * np.eye(Zs.shape[1]), Zs.T @ (ms - mu)).T
                dev = ms - Zs @ self.B.T
                self.mu = mu
                self.cov_ready = True
            else:
                dev = ms - mu
            S = np.mean([C + np.outer(d, d) for C, d in zip(Cs, dev)], axis=0)
            S = (1 - self.shrink) * S + self.shrink * np.diag(np.diag(S))
            S = S + floor
            d_ = np.sqrt(np.diag(S)); d_max = np.sqrt(np.diag(S_max))
            scale = np.minimum(1.0, d_max / d_)
            S = S * np.outer(scale, scale)
            self.sigma = float(np.median([eff_sigma(r) for r in res_all if len(r) > 5]))
        self.mu = mu
        S = S * (len(train) + 1) / max(len(train) - 1, 1)      # small-sample inflation
        self.S = S
        self.Linv = np.linalg.inv(np.linalg.cholesky(S))
        self.train_res = res_all
        self.theta_train = ms
        return self

    def posterior(self, h):
        c = self.curve
        mu = self._prior_mean(h)
        if len(h.x) == 0:
            return mu, self.S
        res = self._fit_unit(h, prior=(mu, self.Linv), theta0=mu)
        # autocorrelation-corrected noise for this unit's own data
        r = c.f(res.x, h.x) - h.y
        sig_u = max(eff_sigma(r) if len(r) > 5 else self.sigma, self.sigma)
        scale = self.sigma / sig_u
        J = res.jac.copy()
        J[: len(h.x)] *= scale
        cov = np.linalg.pinv(J.T @ J)
        return res.x, cov

    def sample(self, h):
        m, cov = self.posterior(h)
        th = self.rng.multivariate_normal(m, cov, self.n, check_valid="ignore")
        return np.clip(th, self.curve.lower, self.curve.upper), m

    def predict(self, h):
        th, _ = self.sample(h)
        xg = self.grid(h.x[-1])
        paths = self._paths(th, xg)
        t = first_crossing(xg, paths, h.thr) - h.x[-1]
        return summarize(t, self.cap)


class PhysicsGP(HierBayes):
    name = "Physics-guided GP"

    def fit(self, train):
        super().fit(train)
        # learn residual GP hyperparameters (RBF + white) from past units' residuals
        amps, ells, nois = [], [], []
        for u, r in zip(train, self.train_res):
            if len(r) < 10:
                continue
            xs, rs = self._thin(u.x, r)
            p = self._gp_mle(xs, rs, scale=max(u.x[-1], 1e-6))
            if p is not None:
                amps.append(p[0]); ells.append(p[1] / max(u.x[-1], 1e-6)); nois.append(p[2])
        self.amp = float(np.median(amps)) if amps else self.sigma
        self.ell_frac = float(np.median(ells)) if ells else 0.1
        self.noise = float(np.median(nois)) if nois else self.sigma * 0.3
        return self

    @staticmethod
    def _thin(x, r, k=80):
        i = np.unique(np.linspace(0, len(x) - 1, min(k, len(x))).astype(int))
        return x[i], r[i]

    @staticmethod
    def _k(a, b, amp, ell):
        return amp ** 2 * np.exp(-0.5 * ((a[:, None] - b[None, :]) / ell) ** 2)

    def _gp_mle(self, x, r, scale):
        def nll(p):
            amp, ell, no = np.exp(p)
            K = self._k(x, x, amp, ell) + (no ** 2 + 1e-9) * np.eye(len(x))
            try:
                L = np.linalg.cholesky(K)
            except np.linalg.LinAlgError:
                return 1e10
            a = np.linalg.solve(L, r)
            return 0.5 * a @ a + np.log(np.diag(L)).sum()
        sd = np.std(r) + 1e-9
        best = None
        for e0 in (0.03, 0.1, 0.3):
            o = minimize(nll, np.log([sd, e0 * scale, sd * 0.3]), method="Nelder-Mead",
                         options=dict(maxiter=300, xatol=1e-3, fatol=1e-3))
            if best is None or o.fun < best.fun:
                best = o
        return np.exp(best.x) if best is not None and np.isfinite(best.fun) else None

    def predict(self, h):
        th, m = self.sample(h)
        xg = self.grid(h.x[-1])
        paths = self._paths(th, xg)
        if len(h.x) >= 5:
            ell = self.ell_frac * max(h.x[-1], 1e-6)
            xs, rs = self._thin(h.x, h.y - self.curve.f(m, h.x))
            Kss = self._k(xs, xs, self.amp, ell) + (self.noise ** 2 + 1e-9) * np.eye(len(xs))
            Ksg = self._k(xs, xg, self.amp, ell)
            Kgg = self._k(xg, xg, self.amp, ell)
            L = np.linalg.cholesky(Kss)
            A = np.linalg.solve(L, Ksg)
            mean = A.T @ np.linalg.solve(L, rs)
            cov = Kgg - A.T @ A + 1e-8 * np.eye(len(xg))
            # residual paths (eigendecomposition is robust for near-singular cov)
            w, V = np.linalg.eigh(cov)
            Z = self.rng.standard_normal((len(th), len(xg)))
            paths = paths + mean[None] + (Z * np.sqrt(np.clip(w, 0, None))) @ V.T
        t = first_crossing(xg, paths, h.thr) - h.x[-1]
        return summarize(t, self.cap)


# ------------------------------------------------------------------ gamma process
class GammaProcess(Base):
    """Y(x) - Y(0) is a gamma process with shape v(x) = c * x^b and unit rate eta ~ Gamma(delta, gamma).
    Lawless & Crowder (2004) random-effects gamma process. Fitted by marginal likelihood."""
    name = "Gamma process (random effect)"

    def __init__(self, n_inc=30, n=400, seed=0):
        self.n_inc, self.n, self.rng = n_inc, n, np.random.default_rng(seed)

    def _incs(self, u: Unit):
        if len(u.x) < 3:
            return None
        xg = np.linspace(u.x[0], u.x[-1], self.n_inc + 1)
        yg = np.maximum.accumulate(np.interp(xg, u.x, u.y))
        d = np.maximum(np.diff(yg), 1e-3 * (u.thr / self.n_inc))
        return xg, d

    def fit(self, train):
        super().fit(train)
        data = [self._incs(u) for u in train]
        data = [d for d in data if d is not None]
        xs = max(u.x[-1] for u in train)
        self.xs = xs

        def nll(p):
            lc, b, ld, lg = p
            c, dl, gm = np.exp(lc), np.exp(ld), np.exp(lg)
            tot = 0.0
            for xg, d in data:
                v = c * (xg / xs) ** b
                a = np.maximum(np.diff(v), 1e-12)
                A, D = a.sum(), d.sum()
                tot += ((a - 1) * np.log(d) - gammaln(a)).sum()
                tot += dl * np.log(gm) + gammaln(dl + A) - gammaln(dl) - (dl + A) * np.log(gm + D)
            return -tot
        best = None
        for b0 in (1.0, 2.0, 3.0):
            o = minimize(nll, [np.log(5.0), b0, np.log(5.0), np.log(0.05)], method="Nelder-Mead",
                         options=dict(maxiter=3000, xatol=1e-4, fatol=1e-4))
            if best is None or o.fun < best.fun:
                best = o
        lc, self.b, ld, lg = best.x
        self.c, self.delta, self.gam = np.exp(lc), np.exp(ld), np.exp(lg)
        return self

    def v(self, x):
        return self.c * (np.maximum(x, 0) / self.xs) ** self.b

    def predict(self, h):
        x_now = h.x[-1]
        inc = self._incs(h)
        A = self.v(x_now) - self.v(h.x[0]) if inc is not None else 0.0
        D = max(h.y[-1] - h.y[0], 0.0) if inc is not None else 0.0
        eta = self.rng.gamma(self.delta + A, 1.0 / (self.gam + D), self.n)
        need = max(h.thr - h.y[-1], 1e-6)
        xg = self.grid(x_now)
        dv = np.maximum(self.v(xg) - self.v(x_now), 1e-12)
        # P(cross by x | eta) = P(Gamma(dv, eta) >= need); sample a crossing time per eta
        sf = stats.gamma.sf(need, a=dv[None, :], scale=1.0 / eta[:, None])
        u01 = self.rng.uniform(size=(len(eta), 1))
        t = first_crossing(xg, (sf >= u01).astype(float), 0.5) - x_now
        return summarize(t, self.cap)


# ------------------------------------------------------------------ interval calibration
class Calibrated(Base):
    """Wraps a model and widens (or narrows) its interval so that, in an inner
    leave-one-unit-out run on the TRAINING units only, the 90% band covers 90%.
    Scales the two half-widths around the median (lower end floored at 0). Uses censored units too: a censored
    unit is scored at checkpoints before its last reading, against the known fact
    that it survived at least that long (only lower-side misses can be counted)."""

    def __init__(self, inner_factory, target=0.9, checkpoints=(0.25, 0.5, 0.75, 0.9)):
        self.inner_factory, self.target, self.cps = inner_factory, target, checkpoints
        self.name = inner_factory().name + " (calibrated)"

    def fit(self, train):
        super().fit(train)
        z = []          # standardized log errors, one side each
        for i, u in enumerate(train):
            if u.life is None:
                continue
            m = self.inner_factory().fit(train[:i] + train[i + 1:])
            for cp in self.cps:
                h = u.upto(cp * u.life)
                if len(h.x) < 2:
                    continue
                med, lo, hi = m.predict(h)
                true = u.life - h.x[-1]
                if not np.all(np.isfinite([med, lo, hi])) or true <= 0:
                    continue
                s = (hi - med) if true >= med else (med - lo)
                z.append(abs(true - med) / max(s, 1e-6 * max(u.life, 1e-9)))
        # k = factor so that the share of |z| <= k equals the target
        self.k = float(np.quantile(z, self.target)) if len(z) >= 5 else 1.5
        self.k = float(np.clip(self.k, 0.5, 6.0))
        self.m = self.inner_factory().fit(train)
        return self

    def predict(self, h):
        med, lo, hi = self.m.predict(h)
        if not np.all(np.isfinite([med, lo, hi])):
            return med, lo, hi
        lo2 = max(med - self.k * (med - lo), 0.0)
        hi2 = min(med + self.k * (hi - med), self.cap)
        return med, lo2, hi2


# ------------------------------------------------------------------ physics + ML ensemble
class Ensemble(Base):
    """Average of the hierarchical-Bayes physics model and gradient boosting.
    Median = mean of the two medians; band = from the lower of the two low ends to the higher
    of the two high ends. Falls back to the physics model when no training unit has failed
    (gradient boosting needs failure labels)."""
    name = "Ensemble (Hier. Bayes + boosting)"

    def __init__(self, physics_factory, ml_factory):
        self.pf, self.mf = physics_factory, ml_factory

    def fit(self, train):
        super().fit(train)
        self.p = self.pf().fit(train)
        self.m = self.mf().fit(train)
        return self

    def predict(self, h):
        a = self.p.predict(h)
        b = self.m.predict(h)
        if not np.all(np.isfinite(b)):
            return a
        return 0.5 * (a[0] + b[0]), min(a[1], b[1]), max(a[2], b[2])
