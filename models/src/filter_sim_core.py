"""Physics core copied unchanged from the project's v0 simulator (claude/v0/filter_sim.py,
Nov 25, 2026): parameters, Hermia clogging, breakthrough, sensor model, truth labels.
CLI, plotting and streaming are left out. If the team's simulator has changed since,
replace this file with the new filter_sim.py (the classes and names used here are
SensorParams, CartridgeParams, make_params, CartridgeSim, RATED_L).

RULE: simulated data is for building software and choosing methods only.
Never report accuracy on it.
"""
from __future__ import annotations

import json
import math
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

import numpy as np

NS = uuid.UUID("6b1f3c2e-0d4a-4c2b-9a51-7f0e5a1d2c33")
RATED_L = 380.0


def uid(*parts) -> str:
    return str(uuid.uuid5(NS, "/".join(str(p) for p in parts)))


def logistic(x):
    return 1.0 / (1.0 + math.exp(-max(min(x, 60), -60)))


@dataclass
class SensorParams:
    G_trans: float = 21000.0
    G_scat: float = 400.0
    G_ref: float = 15000.0
    stray: float = 40.0
    led_tc: float = -0.005
    led_aging_per_L: float = -2e-5
    n_sub: int = 24
    noise_trans: float = 3.0
    noise_scat: float = 2.0
    noise_ref: float = 3.0
    rel_noise_scat: float = 0.01
    spike_rate_per_ntu: float = 0.3
    spike_size: float = 30.0
    p_bubble: float = 0.02
    foul_per_L: float = 2e-4
    k_ext_clay: float = 0.003
    k_ext_fines: float = 0.02
    scat_fines: float = 0.4
    G_fluor: float = 1.0
    fluor_bg: float = 20.0
    noise_fluor: float = 3.0
    ksv_cl: float = 0.08
    p_noise: float = 0.15
    p_offset_sd: float = 0.5
    flow_kerr_sd: float = 0.05
    flow_noise: float = 0.02
    temp_offset_sd: float = 0.3


@dataclass
class CartridgeParams:
    mode: str
    rated_L: float = RATED_L
    run_to_L: float = 1.25 * RATED_L
    p_supply: float = 55.0
    q_clean: float = 1.9
    dp_clean: float = 5.0
    hermia_law: str = "cake"
    K_load: float = 0.002
    K_vol: float = 0.0008
    eta0: float = 0.97
    eta_end: float = 0.5
    V50_part: float = 1.4 * RATED_L
    w_part: float = 0.08 * RATED_L
    fines0: float = 0.5
    fines_tau: float = 6.0
    F_in: float = 800.0
    eta_org0: float = 0.85
    eta_org_end: float = 0.3
    V50_org: float = 110.0
    w_org: float = 20.0
    cl_in_mean: float = 2.8
    V50_cl: float = 1.05 * RATED_L
    w_cl: float = 0.05 * RATED_L
    turb_median: float = 0.12
    turb_sigma: float = 0.45
    challenge_ntu: float = 1.0
    fail_at_L: float | None = None
    bypass_frac: float = 0.0
    pulse_ntu: float = 0.0
    pulse_L: float = 15.0


def make_params(rng: np.random.Generator, mode: str, schedule: str) -> CartridgeParams:
    p = CartridgeParams(mode=mode)
    p.dp_clean = float(np.exp(rng.uniform(np.log(2), np.log(20))))
    p.q_clean = float(rng.normal(1.9, 0.1))
    p.hermia_law = str(rng.choice(["cake", "intermediate", "standard", "complete"], p=[0.4, 0.3, 0.2, 0.1]))
    p.K_load = float(rng.lognormal(np.log(0.002), 0.3))
    p.K_vol = float(rng.lognormal(np.log(0.0008), 0.3))
    p.eta0 = float(rng.uniform(0.95, 0.985))
    p.eta_end = float(rng.uniform(0.35, 0.6))
    p.V50_part = float(rng.uniform(1.1, 1.6) * RATED_L)
    p.w_part = float(rng.uniform(0.05, 0.12) * RATED_L)
    p.fines0 = float(rng.uniform(0.2, 0.8))
    p.F_in = float(rng.normal(800, 80))
    p.V50_org = float(rng.uniform(80, 140))
    p.w_org = float(rng.uniform(12, 30))
    p.eta_org_end = float(rng.uniform(0.2, 0.4))
    p.V50_cl = float(rng.uniform(0.95, 1.15) * RATED_L)
    p.challenge_ntu = float(rng.uniform(0.8, 1.2)) if schedule == "aging" else 0.0
    if mode == "clog":
        p.challenge_ntu = max(p.challenge_ntu, 1.0) * float(rng.uniform(1.5, 2.5))
        V_target = float(rng.uniform(0.6, 1.0) * RATED_L)
        R_f0 = p.dp_clean / p.q_clean
        R_sys = (p.p_supply - p.dp_clean) / p.q_clean
        r_needed = R_sys / R_f0 + 2.0
        x_needed = hermia_inverse(p.hermia_law, r_needed) - p.K_vol * V_target
        M_target = (p.turb_median * 1.1 + p.challenge_ntu) * p.eta0 * V_target
        p.K_load = max(x_needed, 0.05) / M_target
    elif mode == "bypass":
        p.fail_at_L = float(rng.uniform(0.35, 0.65) * RATED_L)
        p.bypass_frac = float(rng.uniform(0.3, 0.5))
    elif mode == "oring":
        p.fail_at_L = float(rng.uniform(0.35, 0.65) * RATED_L)
        p.bypass_frac = float(rng.uniform(0.05, 0.15))
    elif mode == "kaolin_pulse":
        p.fail_at_L = float(rng.uniform(0.35, 0.65) * RATED_L)
        p.pulse_ntu = float(rng.uniform(15, 25))
    elif mode != "natural":
        raise ValueError(f"unknown mode {mode}")
    return p


def hermia_factor(law: str, x: float) -> float:
    if law == "cake":
        return 1.0 + x
    if law == "intermediate":
        return math.exp(min(x, 6))
    if law == "standard":
        return (1.0 - min(x / 2.0, 0.9)) ** -2
    if law == "complete":
        return 1.0 / (1.0 - min(x, 0.99))
    raise ValueError(law)


def hermia_inverse(law: str, r: float) -> float:
    if law == "cake":
        return r - 1.0
    if law == "intermediate":
        return min(math.log(r), 6)
    if law == "standard":
        return min(2.0 * (1.0 - r ** -0.5), 1.8)
    if law == "complete":
        return min(1.0 - 1.0 / r, 0.95)
    raise ValueError(law)


def mu_ratio(T: float) -> float:
    return math.exp(-0.0237 * (T - 20.0))


class CartridgeSim:
    def __init__(self, p: CartridgeParams, s: SensorParams, rng: np.random.Generator,
                 schedule: str, start: datetime, cartridge_id: str, device_id: str, fluor: bool = True):
        self.p, self.s, self.rng = p, s, rng
        self.schedule, self.t, self.cid, self.did = schedule, start, cartridge_id, device_id
        self.fluor = fluor
        self.R_f0 = p.dp_clean / p.q_clean
        self.R_sys = (p.p_supply - p.dp_clean) / p.q_clean
        self.R_up = 0.1 * self.R_sys
        self.R_b = None
        self.off1 = rng.normal(0, s.p_offset_sd)
        self.off2 = rng.normal(0, s.p_offset_sd)
        self.kerr = rng.normal(0, s.flow_kerr_sd)
        self.toff = rng.normal(0, s.temp_offset_sd)
        self.V = 0.0
        self.Vm = 0.0
        self.M = 0.0
        self.batch = -1
        self.batch_dose = 0.0
        self.T_base = rng.normal(21.0, 1.0)
        self.events: list[dict] = []
        self.fail_logged = False

    def supply_and_temp(self):
        hours = self.t.hour + self.t.minute / 60
        if self.schedule == "household":
            P = self.p.p_supply + 3 * math.sin(2 * math.pi * (hours - 4) / 24) + self.rng.normal(0, 1)
            T = self.T_base + 0.8 * math.sin(2 * math.pi * (hours - 15) / 24) + self.rng.normal(0, 0.1)
        else:
            P = self.p.p_supply + self.rng.normal(0, 0.8)
            T = self.T_base + 0.3 * math.sin(self.V / 60) + self.rng.normal(0, 0.05)
        return P, T

    def influent(self):
        p, rng = self.p, self.rng
        b = int(self.V // 10)
        if b != self.batch:
            self.batch = b
            self.batch_dose = p.challenge_ntu * rng.uniform(0.85, 1.15) if p.challenge_ntu else 0.0
        turb = rng.lognormal(math.log(p.turb_median), p.turb_sigma)
        if rng.random() < 0.01:
            turb *= rng.uniform(3, 8)
        turb += self.batch_dose
        pulse = (p.pulse_ntu > 0 and p.fail_at_L is not None and p.fail_at_L <= self.V < p.fail_at_L + p.pulse_L)
        if pulse:
            turb += p.pulse_ntu
        F = max(rng.normal(p.F_in, 0.05 * p.F_in), 0)
        cl = float(np.clip(rng.normal(p.cl_in_mean, 0.5), 0.5, 4.8))
        return turb, F, cl, pulse

    def particle_eta(self):          # overridden by the skewed-curve variant
        p = self.p
        return p.eta0 - (p.eta0 - p.eta_end) * logistic((self.V - p.V50_part) / p.w_part)

    def filter_state(self, T):
        p = self.p
        mu = mu_ratio(T)
        x = p.K_load * self.M + p.K_vol * self.V
        r = hermia_factor(p.hermia_law, x)
        R_f = self.R_f0 * r * mu
        leak = p.bypass_frac > 0 and p.fail_at_L is not None and self.V >= p.fail_at_L
        if leak and self.R_b is None:
            f0 = p.bypass_frac
            self.R_b = R_f * (1 - f0) / f0
        R_eff = R_f if not leak else 1.0 / (1.0 / R_f + 1.0 / (self.R_b * mu))
        f = (R_eff / (self.R_b * mu)) if leak else 0.0
        eta = self.particle_eta()
        eta_org = p.eta_org0 - (p.eta_org0 - p.eta_org_end) * logistic((self.V - p.V50_org) / p.w_org)
        eta_cl = 0.99 * (1 - logistic((self.V - p.V50_cl) / p.w_cl))
        fines = p.fines0 * math.exp(-self.V / p.fines_tau)
        return dict(mu=mu, r=r, R_f=R_f, R_eff=R_eff, f=f, leak=leak, eta=eta, eta_org=eta_org,
                    eta_cl=eta_cl, fines=fines)

    def read_cell(self, clay, fines, F, cl, T):
        s, rng = self.s, self.rng
        led = (1 + s.led_tc * ((T + 3.0) - 25.0)) * (1 + s.led_aging_per_L * self.V)
        w = math.exp(-s.foul_per_L * self.V)
        ext = s.k_ext_clay * clay + s.k_ext_fines * fines
        trans_t = s.G_trans * led * w * math.exp(-ext)
        scat_t = s.G_scat * led * w * (clay + s.scat_fines * fines) + s.stray * led * (1 + 2 * (1 - w))
        n = s.n_sub
        tr = trans_t + rng.normal(0, s.noise_trans, n)
        sc = scat_t * (1 + rng.normal(0, s.rel_noise_scat, n)) + rng.normal(0, s.noise_scat, n)
        k = rng.poisson(s.spike_rate_per_ntu * clay, n)
        sc += np.array([rng.exponential(s.spike_size, kk).sum() if kk else 0.0 for kk in k]) * led * w
        bubble = rng.random() < s.p_bubble
        if bubble:
            i0 = rng.integers(0, n - 3)
            L = rng.integers(3, 9)
            sc[i0:i0 + L] += rng.uniform(300, 1500, len(sc[i0:i0 + L]))
            tr[i0:i0 + L] -= rng.uniform(500, 3000, len(tr[i0:i0 + L]))
        tr = np.clip(tr, -32768, 26200)
        ref = s.G_ref * led + rng.normal(0, s.noise_ref)
        out = dict(ir_trans=int(round(tr.mean())), ir_scatter=int(round(sc.mean())), ir_ref=int(round(ref)),
                   scatter_rsd=round(float(sc.std(ddof=1) / max(sc.mean(), 1e-6)), 4))
        extra = {}
        if self.fluor:
            Fm = F / (1 + s.ksv_cl * cl)
            extra["fluor_365"] = round(s.G_fluor * Fm + s.fluor_bg + rng.normal(0, s.noise_fluor), 1)
        return out, extra, bubble

    def cycle(self):
        p, s, rng = self.p, self.s, self.rng
        P_s, T = self.supply_and_temp()
        turb_in, F_in, cl_in, pulse = self.influent()
        st = self.filter_state(T)
        Q = P_s / (self.R_sys * st["mu"] + st["R_eff"])
        p1 = P_s - Q * self.R_up * st["mu"]
        p2 = p1 - Q * st["R_eff"]
        f, eta = st["f"], st["eta"]
        pass_part = (1 - f) * (1 - eta) + f
        clay_after = turb_in * pass_part
        fines_after = st["fines"] * (1 - f)
        F_after = F_in * ((1 - f) * (1 - st["eta_org"]) + f)
        cl_after = cl_in * ((1 - f) * (1 - st["eta_cl"]) + f)
        rows, truths = [], []
        for side, clay, fines, F, cl, dt in (("before", turb_in, 0.0, F_in, cl_in, 0),
                                              ("after", clay_after, fines_after, F_after, cl_after, 20)):
            ts = self.t + timedelta(seconds=dt)
            optics, extra, bubble = self.read_cell(clay, fines, F, cl, T)
            rows.append(dict(cartridge_id=self.cid, ts=ts.isoformat(), side=side, liters=round(self.Vm, 2),
                             **optics,
                             p1=round(p1 + self.off1 + rng.normal(0, s.p_noise), 2),
                             p2=round(p2 + self.off2 + rng.normal(0, s.p_noise), 2),
                             flow=round(max(Q * (1 + self.kerr) + rng.normal(0, s.flow_noise), 0), 3),
                             temp=round(round((T + self.toff) / 0.0625) * 0.0625, 4),
                             fluor_365=extra.get("fluor_365", np.nan)))
            truths.append(dict(cartridge_id=self.cid, side=side, true_liters=round(self.V, 2),
                               true_flow=round(Q, 3), resistance_factor=round(st["r"], 3),
                               bypass_frac=round(f, 4), bubble=bubble, pulse=pulse,
                               true_removal_particle=round(1 - pass_part, 4),
                               true_removal_org=round((1 - f) * st["eta_org"], 4),
                               true_removal_cl=round((1 - f) * st["eta_cl"], 4)))
        dV = rng.uniform(5, 10)
        self.M += turb_in * (1 - f) * eta * dV
        self.V += dV
        self.Vm += dV * (1 + self.kerr)
        self.t += timedelta(minutes=dV / Q + 1.0)
        return rows, truths, Q

    def run(self):
        rows, truths, q0 = [], [], None
        while self.V < self.p.run_to_L:
            r, t, Q = self.cycle()
            q0 = q0 or Q
            rows += r
            truths += t
            if Q < 0.3 * q0:
                break
        return rows, truths, q0
