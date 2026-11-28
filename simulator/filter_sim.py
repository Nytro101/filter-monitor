#!/usr/bin/env python3
"""
filter_sim.py : simulated data for the filter monitor (v0).

What it simulates
  A faucet-mount activated carbon block (rated about 100 gal = 380 L) aging on
  Houston-like chloraminated tap water, read by the planned tap rig:
    tap > P1 > tee A > filter > tee B > P2 > flow meter > outlet
    tee A / tee B > V_before / V_after > one shared IR cell > drain
  Sensors: SFH 4550 860 nm LED, BPW34 straight-through (ir_trans), BPW34 at
  90 deg (ir_scatter), BPW34 LED reference (ir_ref), ADS1115 counts (LED on
  minus LED off), P1/P2 transducers (psi), Hall flow meter (L/min), DS18B20.
  Optional 365 nm fluorescence channel goes in `extra`.

Failure modes
  natural       : slow particle breakthrough + organics breakthrough + clogging
  clog          : fast clogging from a heavy particle load
  bypass        : caused failure, bypass valve opened at a known liter
  oring         : caused failure, cut O-ring (small leak path) at a known liter
  kaolin_pulse  : caused failure, 15 L influent kaolin pulse at a known liter

Outputs (CSV, ready to seed Supabase)
  households.csv, devices.csv, cartridges.csv, readings.csv, events.csv
  truth.csv   : hidden ground truth per reading (state, true removal, liters left)
  params.json : the random parameters behind each cartridge

  Keep truth.csv away from model inputs. Use it only as labels.

RULE: simulated data is for building software and pre-training only.
Never report accuracy on it. Reported accuracy comes from real cartridges,
leave-one-cartridge-out.

Usage
  python filter_sim.py fleet  --n 8 --schedule aging --out sim_out --seed 1
  python filter_sim.py fleet  --n 6 --schedule household --households 3 --out sim_home
  python filter_sim.py plot   --dir sim_out --cartridge 0
  python filter_sim.py stream --mode natural --speed 3600     (JSON lines, like firmware)

Every number marked ASSUMPTION is a placeholder until v1/v1b measure the real value.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
import uuid
from dataclasses import dataclass, asdict, field
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:
    import numpy as np
    import pandas as pd
except ImportError:
    sys.exit("Missing libraries. Run this once, then try again:\n  pip install numpy pandas matplotlib")

NS = uuid.UUID("6b1f3c2e-0d4a-4c2b-9a51-7f0e5a1d2c33")   # fixed namespace -> reproducible ids
RATED_L = 380.0
MODES = ["natural", "clog", "bypass", "oring", "kaolin_pulse"]
DEFAULT_FLEET = ["natural", "natural", "natural", "natural",
                 "bypass", "oring", "clog", "kaolin_pulse"]


def uid(*parts) -> str:
    return str(uuid.uuid5(NS, "/".join(str(p) for p in parts)))


def logistic(x):
    return 1.0 / (1.0 + math.exp(-max(min(x, 60), -60)))


# ---------------------------------------------------------------- parameters
@dataclass
class SensorParams:
    # optics (ADS1115 GAIN_ONE, 0.125 mV per count, rail ~ 32767; clip risk above ~26000)
    G_trans: float = 21000.0      # ASSUMPTION clean-water transmission delta counts
    G_scat: float = 400.0         # ASSUMPTION scatter counts per NTU (clay)
    G_ref: float = 15000.0        # ASSUMPTION reference PD counts
    stray: float = 40.0           # ASSUMPTION stray light counts on scatter PD
    led_tc: float = -0.005        # LED output per deg C (about 0.5%/degC, Kelley 2014)
    led_aging_per_L: float = -2e-5
    n_sub: int = 24               # sub-reads per reading (matches firmware fwAvg)
    noise_trans: float = 3.0      # counts, per sub-read
    noise_scat: float = 2.0
    noise_ref: float = 3.0
    rel_noise_scat: float = 0.01
    spike_rate_per_ntu: float = 0.3   # large-particle spikes per sub-read per NTU
    spike_size: float = 30.0          # counts, exponential mean
    p_bubble: float = 0.02            # chance a reading has a bubble
    foul_per_L: float = 2e-4          # window fouling (shared, cancels in ratio)
    k_ext_clay: float = 0.003         # ASSUMPTION extinction per NTU, 10 mm path
    k_ext_fines: float = 0.02         # carbon fines absorb more than clay
    scat_fines: float = 0.4           # fines scatter less per NTU-equivalent
    # fluorescence (optional channel)
    G_fluor: float = 1.0
    fluor_bg: float = 20.0
    noise_fluor: float = 3.0
    ksv_cl: float = 0.08              # ASSUMPTION chloramine quenching per ppm (Stern-Volmer)
    # pressure / flow / temperature
    p_noise: float = 0.15             # psi
    p_offset_sd: float = 0.5          # psi, per transducer, before auto-zero
    flow_kerr_sd: float = 0.05        # Hall meter k-factor error
    flow_noise: float = 0.02          # L/min
    temp_offset_sd: float = 0.3       # deg C


@dataclass
class CartridgeParams:
    mode: str
    rated_L: float = RATED_L
    run_to_L: float = 1.25 * RATED_L
    # hydraulics
    p_supply: float = 55.0            # psi, typical house pressure
    q_clean: float = 1.9              # L/min, about 0.5 gpm faucet filter
    dp_clean: float = 5.0             # ASSUMPTION psi at q_clean (disputed 1-3 vs 15-25; measure in v1b)
    hermia_law: str = "cake"          # cake | intermediate | standard | complete
    K_load: float = 0.002             # resistance growth per NTU*L captured
    K_vol: float = 0.0008             # resistance growth per liter (organics/biofilm)
    # particles
    eta0: float = 0.97
    eta_end: float = 0.5
    V50_part: float = 1.4 * RATED_L
    w_part: float = 0.08 * RATED_L
    fines0: float = 0.5               # NTU of carbon fines in first liters
    fines_tau: float = 6.0            # liters
    # organics (Wu 2017: TOC breakthrough after ~2 weeks, ~30% net removal)
    F_in: float = 800.0               # fluorescence counts, influent
    eta_org0: float = 0.85
    eta_org_end: float = 0.3
    V50_org: float = 110.0
    w_org: float = 20.0
    # chloramine (Wu 2017: below detection until ~day 49 of 67)
    cl_in_mean: float = 2.8           # ppm, City of Houston 2025 average
    V50_cl: float = 1.05 * RATED_L
    w_cl: float = 0.05 * RATED_L
    # influent
    turb_median: float = 0.12         # NTU, Houston: 95% of samples <= 0.3
    turb_sigma: float = 0.45
    challenge_ntu: float = 1.0        # kaolin added per 10 L batch (aging runs)
    # caused failures
    fail_at_L: float | None = None
    bypass_frac: float = 0.0          # initial flow fraction through the leak path
    pulse_ntu: float = 0.0
    pulse_L: float = 15.0


def make_params(rng: np.random.Generator, mode: str, schedule: str) -> CartridgeParams:
    p = CartridgeParams(mode=mode)
    # cartridge-to-cartridge spread (same model, same batch)
    p.dp_clean = float(np.exp(rng.uniform(np.log(2), np.log(20))))   # wide on purpose
    p.q_clean = float(rng.normal(1.9, 0.1))
    p.hermia_law = str(rng.choice(["cake", "intermediate", "standard", "complete"],
                                  p=[0.4, 0.3, 0.2, 0.1]))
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
        # heavy particle load; pick K_load so flow halves at a target volume
        p.challenge_ntu = max(p.challenge_ntu, 1.0) * float(rng.uniform(1.5, 2.5))
        V_target = float(rng.uniform(0.6, 1.0) * RATED_L)
        R_f0 = p.dp_clean / p.q_clean
        R_sys = (p.p_supply - p.dp_clean) / p.q_clean
        r_needed = R_sys / R_f0 + 2.0                    # R_f = R_sys + 2 R_f0 halves flow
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
    """Resistance multiplier vs blocking progress x (phenomenological, constant-flux form)."""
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
    """Blocking progress x that gives resistance multiplier r (capped by each law)."""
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
    """Water viscosity relative to 20 C (about -2.4% per deg C)."""
    return math.exp(-0.0237 * (T - 20.0))


# ---------------------------------------------------------------- simulator
class CartridgeSim:
    def __init__(self, p: CartridgeParams, s: SensorParams, rng: np.random.Generator,
                 schedule: str, start: datetime, cartridge_id: str, device_id: str,
                 fluor: bool = True):
        self.p, self.s, self.rng = p, s, rng
        self.schedule, self.t, self.cid, self.did = schedule, start, cartridge_id, device_id
        self.fluor = fluor
        # fixed hydraulic resistances from clean-filter spec (psi per L/min)
        self.R_f0 = p.dp_clean / p.q_clean
        self.R_sys = (p.p_supply - p.dp_clean) / p.q_clean
        self.R_up = 0.1 * self.R_sys          # piping between tap and P1
        self.R_b = None                       # leak path, fixed at onset
        # per-unit sensor errors
        self.off1 = rng.normal(0, s.p_offset_sd)
        self.off2 = rng.normal(0, s.p_offset_sd)
        self.kerr = rng.normal(0, s.flow_kerr_sd)
        self.toff = rng.normal(0, s.temp_offset_sd)
        self.V = 0.0          # true liters
        self.Vm = 0.0         # metered liters
        self.M = 0.0          # captured particle load (NTU*L)
        self.batch = -1
        self.batch_dose = 0.0
        self.T_base = rng.normal(21.0, 1.0)   # Houston tap in Dec, ASSUMPTION
        self.events: list[dict] = []
        self.fail_logged = False

    # --- environment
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
        b = int(self.V // 10)                 # 10 L batches with a recorded kaolin dose
        if b != self.batch:
            self.batch = b
            self.batch_dose = p.challenge_ntu * rng.uniform(0.85, 1.15) if p.challenge_ntu else 0.0
        turb = rng.lognormal(math.log(p.turb_median), p.turb_sigma)
        if rng.random() < 0.01:               # occasional main-break / storm spike
            turb *= rng.uniform(3, 8)
        turb += self.batch_dose
        pulse = (p.pulse_ntu > 0 and p.fail_at_L is not None
                 and p.fail_at_L <= self.V < p.fail_at_L + p.pulse_L)
        if pulse:
            turb += p.pulse_ntu
        F = max(rng.normal(p.F_in, 0.05 * p.F_in), 0)
        cl = float(np.clip(rng.normal(p.cl_in_mean, 0.5), 0.5, 4.8))
        return turb, F, cl, pulse

    # --- filter physics at current V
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
        eta = p.eta0 - (p.eta0 - p.eta_end) * logistic((self.V - p.V50_part) / p.w_part)
        eta_org = p.eta_org0 - (p.eta_org0 - p.eta_org_end) * logistic((self.V - p.V50_org) / p.w_org)
        eta_cl = 0.99 * (1 - logistic((self.V - p.V50_cl) / p.w_cl))
        fines = p.fines0 * math.exp(-self.V / p.fines_tau)
        return dict(mu=mu, r=r, R_f=R_f, R_eff=R_eff, f=f, leak=leak,
                    eta=eta, eta_org=eta_org, eta_cl=eta_cl, fines=fines)

    # --- one optical read of the shared cell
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
        tr = np.clip(tr, -32768, 26200)       # ADC / op-amp rail
        ref = s.G_ref * led + rng.normal(0, s.noise_ref)
        out = dict(ir_trans=int(round(tr.mean())), ir_scatter=int(round(sc.mean())),
                   ir_ref=int(round(ref)),
                   scatter_rsd=round(float(sc.std(ddof=1) / max(sc.mean(), 1e-6)), 4))
        extra = {}
        if self.fluor:
            Fm = F / (1 + s.ksv_cl * cl)
            extra["fluor_365"] = round(s.G_fluor * Fm + s.fluor_bg + rng.normal(0, s.noise_fluor), 1)
        return out, extra, bubble

    # --- one full cycle: before read, after read, then advance
    def cycle(self):
        p, s, rng = self.p, self.s, self.rng
        P_s, T = self.supply_and_temp()
        turb_in, F_in, cl_in, pulse = self.influent()
        st = self.filter_state(T)
        if st["leak"] or pulse:
            if not self.fail_logged:
                kind = {"bypass": "bypass valve opened", "oring": "O-ring cut",
                        "kaolin_pulse": f"kaolin pulse {p.pulse_ntu:.0f} NTU for {p.pulse_L:.0f} L"}[p.mode]
                self.events.append(dict(id=uid(self.cid, "fail"), cartridge_id=self.cid,
                                        ts=self.t.isoformat(), type="caused_failure",
                                        detail=json.dumps({"what": kind, "liters": round(self.Vm, 1)})))
                self.fail_logged = True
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
            rid = uid(self.cid, side, round(self.V, 3))
            rows.append(dict(
                id=rid, cartridge_id=self.cid, ts=ts.isoformat(), side=side,
                liters=round(self.Vm, 2), **optics,
                p1=round(p1 + self.off1 + rng.normal(0, s.p_noise), 2),
                p2=round(p2 + self.off2 + rng.normal(0, s.p_noise), 2),
                flow=round(max(Q * (1 + self.kerr) + rng.normal(0, s.flow_noise), 0), 3),
                temp=round(round((T + self.toff) / 0.0625) * 0.0625, 4),
                extra=json.dumps(extra)))
            truths.append(dict(
                reading_id=rid, cartridge_id=self.cid, side=side, true_liters=round(self.V, 2),
                true_turb_ntu=round(clay + fines, 4), true_clay_ntu=round(clay, 4),
                true_fines_ntu=round(fines, 4), true_fluor=round(F, 1), true_chloramine_ppm=round(cl, 3),
                true_dp_psi=round(p1 - p2, 3), true_flow=round(Q, 3), resistance_factor=round(st["r"], 3),
                captured_load=round(self.M, 2), bypass_frac=round(f, 4), bubble=bubble, pulse=pulse,
                true_removal_particle=round(1 - pass_part, 4),
                true_removal_org=round((1 - f) * st["eta_org"], 4),
                true_removal_cl=round((1 - f) * st["eta_cl"], 4)))

        # advance: capture particles, move liters and time
        dV = rng.uniform(5, 10)
        self.M += turb_in * (1 - f) * eta * dV
        self.V += dV
        self.Vm += dV * (1 + self.kerr)
        if self.schedule == "aging":
            self.t += timedelta(minutes=dV / Q + 1.0)
        else:
            per_day = max(rng.normal(12, 4), 3)
            self.t += timedelta(days=dV / per_day)
        return rows, truths, Q

    def run(self):
        rows, truths, q0 = [], [], None
        while self.V < self.p.run_to_L:
            r, t, Q = self.cycle()
            q0 = q0 or Q
            rows += r
            truths += t
            if Q < 0.3 * q0:      # flow nearly gone: user would give up
                self.events.append(dict(id=uid(self.cid, "stop"), cartridge_id=self.cid,
                                        ts=self.t.isoformat(), type="note",
                                        detail=json.dumps({"what": "run stopped, flow below 30% of initial"})))
                break
        label_truth(truths, q0, self.p.rated_L)
        return rows, truths


def label_truth(truths: list[dict], q0: float, rated_L: float):
    """State per reading and liters left to end of life.

    End of life = first cycle where particle removal < 85% (NSF 42 particulate),
    flow < 50% of initial, or a leak path is open. If never reached, liters_left
    is empty and censored = True (do not treat as a label value)."""
    after = [t for t in truths if t["side"] == "after"]
    eol = None
    for t in after:
        if t["true_removal_particle"] < 0.85 or t["true_flow"] < 0.5 * q0 or t["bypass_frac"] > 0:
            eol = t["true_liters"]
            break
    for t in truths:
        if t["bypass_frac"] > 0:
            state = "bypass"
        elif t["true_removal_particle"] < 0.85:
            state = "particle_breakthrough"
        elif t["resistance_factor"] > 2.0:
            state = "clogging"
        elif t["true_removal_org"] < 0.5:
            state = "organics_breakthrough"
        else:
            state = "healthy"
        t["state"] = state
        t["eol_liters"] = eol
        t["censored"] = eol is None
        t["liters_left"] = None if eol is None else round(max(eol - t["true_liters"], 0), 2)
        t["pct_of_rated"] = round(100 * t["true_liters"] / rated_L, 1)


# ---------------------------------------------------------------- fleet
def fleet(n: int, schedule: str, households: int, out: Path, seed: int,
          modes: list[str] | None, fluor: bool):
    rng = np.random.default_rng(seed)
    s = SensorParams()
    out.mkdir(parents=True, exist_ok=True)
    modes = modes or [DEFAULT_FLEET[i % len(DEFAULT_FLEET)] for i in range(n)]
    start0 = datetime(2026, 12, 1, 9, 0, tzinfo=timezone.utc)

    hh, dev = [], []
    for h in range(households):
        hid = uid("household", seed, h)
        hh.append(dict(id=hid, name=("Bench rig" if schedule == "aging" and households == 1
                                     else f"Sim household {h + 1}"), owner=f"sim-owner-{h + 1}"))
        dev.append(dict(id=uid("device", seed, h), household_id=hid, label=f"SIM-{h + 1:02d}",
                        firmware="sim-0.1"))

    carts, readings, truths, events, params = [], [], [], [], {}
    next_start = {d["id"]: start0 for d in dev}
    for i, mode in enumerate(modes):
        d = dev[i % len(dev)]
        cid = uid("cartridge", seed, i)
        p = make_params(rng, mode, schedule)
        sim = CartridgeSim(p, s, rng, schedule, next_start[d["id"]], cid, d["id"], fluor)
        rows, tr = sim.run()
        installed, removed = rows[0]["ts"], rows[-1]["ts"]
        events.append(dict(id=uid(cid, "install"), cartridge_id=cid, ts=installed,
                                        type="note", detail=json.dumps({"what": "cartridge installed"})))
        events += sim.events
        carts.append(dict(id=cid, device_id=d["id"], model="Faucet carbon block (sim)",
                          rated_L=p.rated_L, installed_at=installed, removed_at=removed))
        readings += rows
        truths += tr
        params[cid] = dict(index=i, device=d["label"], **asdict(p))
        next_start[d["id"]] = sim.t + timedelta(hours=2 if schedule == "aging" else 24)

    pd.DataFrame(hh).to_csv(out / "households.csv", index=False)
    pd.DataFrame(dev).to_csv(out / "devices.csv", index=False)
    pd.DataFrame(carts).to_csv(out / "cartridges.csv", index=False)
    pd.DataFrame(readings).to_csv(out / "readings.csv", index=False)
    pd.DataFrame(events).to_csv(out / "events.csv", index=False)
    pd.DataFrame(truths).to_csv(out / "truth.csv", index=False)
    (out / "params.json").write_text(json.dumps(
        dict(seed=seed, schedule=schedule, sensor=asdict(s), cartridges=params), indent=2))
    print(f"wrote {len(carts)} cartridges, {len(readings)} readings to {out}/")
    for c in carts:
        pr = params[c["id"]]
        tt = [t for t in truths if t["cartridge_id"] == c["id"]]
        eol = tt[0]["eol_liters"]
        print(f"  #{pr['index']} {pr['mode']:<13} dp_clean={pr['dp_clean']:5.1f} psi  "
              f"law={pr['hermia_law']:<12} EOL={'censored' if eol is None else f'{eol:.0f} L'}")


# ---------------------------------------------------------------- plot
def plot(d: Path, idx: int, png: Path | None):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    R = pd.read_csv(d / "readings.csv")
    T = pd.read_csv(d / "truth.csv")
    C = pd.read_csv(d / "cartridges.csv")
    P = json.loads((d / "params.json").read_text())["cartridges"]
    cid = C.iloc[idx]["id"]
    pr = P[cid]
    r = R[R.cartridge_id == cid].copy()
    r["fluor"] = r["extra"].apply(lambda e: json.loads(e).get("fluor_365", np.nan))
    b, a = r[r.side == "before"].reset_index(drop=True), r[r.side == "after"].reset_index(drop=True)
    t = T[(T.cartridge_id == cid) & (T.side == "after")].reset_index(drop=True)
    x = a.liters
    stray = 40
    rem_sc = 1 - (a.ir_scatter - stray) / (b.ir_scatter - stray).clip(lower=1)

    fig, ax = plt.subplots(3, 2, figsize=(12, 10), sharex=True)
    fig.suptitle(f"Cartridge #{idx}  mode={pr['mode']}  law={pr['hermia_law']}  "
                 f"dp_clean={pr['dp_clean']:.1f} psi   (SIMULATED)", fontsize=12)
    ax[0, 0].plot(b.liters, b.ir_scatter, ".", label="before", alpha=.7)
    ax[0, 0].plot(x, a.ir_scatter, ".", label="after", alpha=.7)
    ax[0, 0].set_yscale("log"); ax[0, 0].set_ylabel("IR scatter (counts)"); ax[0, 0].legend()
    ax[0, 1].plot(x, 100 * rem_sc.clip(-0.2, 1.05), ".", label="from scatter (naive)", alpha=.6)
    ax[0, 1].plot(x, 100 * t.true_removal_particle, "-", label="true", lw=2)
    ax[0, 1].axhline(85, ls=":", c="k"); ax[0, 1].set_ylabel("particle removal %"); ax[0, 1].legend()
    ax[1, 0].plot(x, a.p1 - a.p2, ".", label="P1 - P2 (psi)")
    ax2 = ax[1, 0].twinx(); ax2.plot(x, a.flow, ".", c="tab:green", label="flow"); ax2.set_ylabel("flow (L/min)")
    ax[1, 0].set_ylabel("pressure drop (psi)")
    ax[1, 1].plot(x, a.ir_ref, ".", label="ir_ref"); ax[1, 1].set_ylabel("LED reference (counts)")
    ax3 = ax[1, 1].twinx(); ax3.plot(x, a.temp, ".", c="tab:red"); ax3.set_ylabel("temp (C)")
    ax[2, 0].plot(b.liters, b.scatter_rsd, ".", label="before", alpha=.7)
    ax[2, 0].plot(x, a.scatter_rsd, ".", label="after", alpha=.7)
    ax[2, 0].set_ylabel("scatter RSD"); ax[2, 0].legend(); ax[2, 0].set_xlabel("metered liters")
    ax[2, 1].plot(b.liters, b.fluor, ".", label="before")
    ax[2, 1].plot(x, a.fluor, ".", label="after"); ax[2, 1].set_ylabel("365 nm fluorescence")
    ax[2, 1].legend(); ax[2, 1].set_xlabel("metered liters")
    eol = t.eol_liters.iloc[0]
    for row in ax:
        for axx in row:
            axx.axvline(RATED_L, c="grey", ls="--", lw=1)
            if not pd.isna(eol):
                axx.axvline(eol, c="crimson", ls="-", lw=1)
    ax[0, 0].text(RATED_L, ax[0, 0].get_ylim()[1], " rated", va="top", fontsize=8, c="grey")
    fig.tight_layout()
    png = png or d / f"cartridge_{idx}.png"
    fig.savefig(png, dpi=110)
    print(f"saved {png}")


# ---------------------------------------------------------------- stream
def stream(mode: str, schedule: str, speed: float, seed: int, fluor: bool):
    """Print one JSON object per reading, paced like the device (speed = time multiplier)."""
    rng = np.random.default_rng(seed)
    p = make_params(rng, mode, schedule)
    start = datetime.now(timezone.utc)
    sim = CartridgeSim(p, SensorParams(), rng, schedule, start, uid("stream", seed), uid("stream-dev", seed), fluor)
    last = sim.t
    while sim.V < p.run_to_L:
        rows, _, _ = sim.cycle()
        wait = (sim.t - last).total_seconds() / speed
        last = sim.t
        for r in rows:
            r = dict(r, device_id=sim.did, extra=json.loads(r["extra"]))
            print(json.dumps(r), flush=True)
        time.sleep(min(wait, 5.0))


# ---------------------------------------------------------------- cli
def demo():
    """No arguments: bench fleet + household fleet + one plot per bench cartridge."""
    fleet(8, "aging", 1, Path("sim_out"), 1, None, True)
    fleet(6, "household", 3, Path("sim_home"), 2, None, True)
    for i in range(8):
        plot(Path("sim_out"), i, None)
    print("\nDone. Open the sim_out folder for the CSVs and cartridge_*.png plots.")
    print("More options: python filter_sim.py --help")


def main(argv=None):
    if (argv if argv is not None else sys.argv[1:]) == []:
        return demo()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("fleet", help="simulate many cartridges to CSV")
    f.add_argument("--n", type=int, default=8)
    f.add_argument("--schedule", choices=["aging", "household"], default="aging")
    f.add_argument("--households", type=int, default=None)
    f.add_argument("--modes", nargs="*", choices=MODES)
    f.add_argument("--out", type=Path, default=Path("sim_out"))
    f.add_argument("--seed", type=int, default=1)
    f.add_argument("--no-fluor", action="store_true")
    pl = sub.add_parser("plot", help="plot one cartridge")
    pl.add_argument("--dir", type=Path, default=Path("sim_out"))
    pl.add_argument("--cartridge", type=int, default=0)
    pl.add_argument("--png", type=Path)
    s = sub.add_parser("stream", help="print live JSON readings")
    s.add_argument("--mode", choices=MODES, default="natural")
    s.add_argument("--schedule", choices=["aging", "household"], default="aging")
    s.add_argument("--speed", type=float, default=600)
    s.add_argument("--seed", type=int, default=1)
    s.add_argument("--no-fluor", action="store_true")
    a = ap.parse_args(argv)
    if a.cmd == "fleet":
        hh = a.households or (1 if a.schedule == "aging" else 3)
        fleet(a.n, a.schedule, hh, a.out, a.seed, a.modes, not a.no_fluor)
    elif a.cmd == "plot":
        plot(a.dir, a.cartridge, a.png)
    else:
        try:
            stream(a.mode, a.schedule, a.speed, a.seed, not a.no_fluor)
        except (KeyboardInterrupt, BrokenPipeError):
            sys.stderr.close()


if __name__ == "__main__":
    main()
