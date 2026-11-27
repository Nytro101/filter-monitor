# Kept for reference: this is how seed.sql was made. It writes Postgres-style SQL to runner/seed/;
# seed.sql is that output converted for D1 (SQLite) and split into short statements.
"""Builds demo seed data (SQL) for the filter monitor database from the v0 simulator.

Demo households are marked is_demo, so the dashboard can show them without signing in.
Every cartridge is marked is_simulated. Delete them all later with:
    delete from households where is_demo;

Contents
  "Bench rig (simulated)": 8 cartridges run to 125% of rated: 4 natural, bypass, O-ring, clog, kaolin pulse
  "Sim household 1..3":   2 cartridges each, the second still in use today (so liters left is live)
  events:      install, caused failures, BOCPD alarms, removal
  predictions: calibrated ensemble liters-left, trained on 6 separate simulated cartridges
"""
from __future__ import annotations

import json
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parents[1] / "fm_models" / "src"))
from filter_sim_core import CartridgeSim, SensorParams, make_params, RATED_L   # noqa: E402
from sim_data import features, to_unit, simulate, PEN_THR                      # noqa: E402
from curves import Breakthrough                                                # noqa: E402
from prognosis import HierBayes, GradBoost, Ensemble, Calibrated               # noqa: E402
from detect import zstats, det_bocpd, BASE                                     # noqa: E402
import pandas as pd                                                            # noqa: E402

NS = uuid.UUID("0b7c3a52-5d1e-4f0e-9d7e-1f2a3b4c5d6e")
NOW = datetime(2026, 11, 26, 18, 0, tzinfo=timezone.utc)
BOCPD_THR = 0.5          # alarm level used for the demo only; the tuned value comes from real data


def u(*p):
    return str(uuid.uuid5(NS, "/".join(map(str, p))))


def q(v):
    if v is None or (isinstance(v, float) and not np.isfinite(v)):
        return "null"
    if isinstance(v, (int, np.integer)):
        return str(int(v))
    if isinstance(v, (float, np.floating)):
        return repr(round(float(v), 4))
    if isinstance(v, bool):
        return "true" if v else "false"
    return "'" + str(v).replace("'", "''") + "'"


def run_cartridge(mode, seed, run_to, start, per_day=None):
    rng = np.random.default_rng(seed)
    p = make_params(rng, mode, "aging")
    p.run_to_L = run_to * RATED_L
    sim = CartridgeSim(p, SensorParams(), rng, "aging", start, "x", "x", True)
    rows, truths, q0 = sim.run()
    R, T = pd.DataFrame(rows), pd.DataFrame(truths)
    if per_day:                                   # household use: about per_day liters a day
        R["ts"] = [(start + timedelta(days=l / per_day, seconds=20 * (s == "after"))).isoformat()
                   for l, s in zip(R.liters, R.side)]
    F = features(R, T, q0, p)
    return p, R, F


def main():
    # model for demo predictions: trained on 6 cartridges that are NOT in the database
    train = []
    s = 424242
    while len(train) < 6:
        df, _ = simulate("natural", s); s += 1
        train.append(to_unit(df, f"tr{s}", cut_L=1.25 * RATED_L))
    model = Calibrated(lambda: Ensemble(lambda: HierBayes(Breakthrough(PEN_THR)), lambda: GradBoost())).fit(train)

    H, D, C, RD, EV, PR = [], [], [], [], [], []
    plan = [("Bench rig (simulated)", "SIM-BENCH",
             [(m, 10 + i, 1.25, datetime(2026, 11, 2, 9, tzinfo=timezone.utc) + timedelta(days=2 * i), None)
              for i, m in enumerate(["natural", "natural", "natural", "natural", "bypass", "oring", "clog", "kaolin_pulse"])])]
    for h in range(3):
        per_day = [9.0, 14.0, 11.0][h]
        first_start = NOW - timedelta(days=(RATED_L * 1.1 + [120, 200, 60][h]) / per_day)
        second_start = first_start + timedelta(days=RATED_L * 1.1 / per_day)
        used_now = (NOW - second_start).days * per_day
        plan.append((f"Sim household {h + 1}", f"SIM-H{h + 1}",
                     [("natural", 100 + 2 * h, 1.1, first_start, per_day),
                      ("natural", 101 + 2 * h, used_now / RATED_L, second_start, per_day)]))

    for hname, dlabel, carts in plan:
        hid, did = u("h", hname), u("d", dlabel)
        H.append(f"({q(hid)}, {q(hname)}, true)")
        D.append(f"({q(did)}, {q(hid)}, {q(dlabel)}, 'sim-0.1')")
        prev_end = None
        for k, (mode, seed, run_to, start, per_day) in enumerate(carts):
            cid = u("c", dlabel, k)
            if per_day and prev_end is not None:          # next cartridge goes in half a day after removal
                start = prev_end + timedelta(hours=12)
                run_to = max((NOW - start).total_seconds() / 86400 * per_day / RATED_L, 0.1)
            p, R, F = run_cartridge(mode, seed, run_to, start, per_day)
            active = per_day is not None and k == len(carts) - 1
            eol = None
            i = np.nonzero(F.true_removal.to_numpy() < 0.85)[0]
            if mode == "natural" and i.size:
                eol = float(F.liters.iloc[i[0]])
            status = "active" if active else ("failed" if (eol is not None or mode != "natural") else "stopped")
            removed = None if active else R.ts.iloc[-1]
            prev_end = datetime.fromisoformat(R.ts.iloc[-1])
            C.append(f"({q(cid)}, {q(did)}, 'Faucet carbon block (simulated)', {RATED_L}, {q(R.ts.iloc[0])}, "
                     f"{q(removed)}, {q(status)}, {q(eol)}, true, {q('mode: ' + mode)})")
            for r in R.itertuples():
                extra = json.dumps({"fluor_365": None if pd.isna(r.fluor_365) else float(r.fluor_365)})
                RD.append(f"({q(cid)}, {q(r.ts)}, {q(r.side)}, {q(r.liters)}, {q(r.ir_trans)}, {q(r.ir_scatter)}, "
                          f"{q(r.ir_ref)}, {q(r.scatter_rsd)}, {q(r.p1)}, {q(r.p2)}, {q(r.flow)}, {q(r.temp)}, "
                          f"{q(extra)}::jsonb)")
            after_ts = R[R.side == "after"].ts.reset_index(drop=True)
            EV.append(f"({q(cid)}, {q(R.ts.iloc[0])}, 'install', {q(json.dumps({'what': 'cartridge installed'}))}::jsonb)")
            if p.fail_at_L is not None:
                j = int(np.argmax(F.liters.to_numpy() >= p.fail_at_L))
                what = {"bypass": "bypass valve opened", "oring": "O-ring cut",
                        "kaolin_pulse": "kaolin pulse"}[mode]
                EV.append(f"({q(cid)}, {q(after_ts[j])}, 'caused_failure', "
                          f"{q(json.dumps({'what': what, 'liters': round(float(F.liters[j]), 1)}))}::jsonb)")
            bp = det_bocpd(zstats(F))
            hit = np.nonzero((bp > BOCPD_THR) & (np.arange(len(bp)) > BASE))[0]
            if hit.size:
                j = int(hit[0])
                EV.append(f"({q(cid)}, {q(after_ts[j])}, 'alert', "
                          f"{q(json.dumps({'detector': 'BOCPD', 'liters': round(float(F.liters[j]), 1), 'p_change': round(float(bp[j]), 3)}))}::jsonb)")
            if not active:
                EV.append(f"({q(cid)}, {q(R.ts.iloc[-1])}, 'remove', {q(json.dumps({'what': 'cartridge removed'}))}::jsonb)")
            # liters-left predictions every 4th cycle (natural cartridges only)
            if mode == "natural":
                unit = to_unit(F, cid)
                for j in range(6, len(F), 4):
                    h_ = unit.upto(float(F.liters[j])) if unit.life is None or F.liters[j] <= unit.life else None
                    if h_ is None or len(h_.x) < 3:
                        continue
                    med, lo, hi = model.predict(h_)
                    PR.append(f"({q(cid)}, {q(after_ts[j])}, {q(model.name)}, 'sim-demo-2026-11-26', "
                              f"{q(F.liters[j])}, {q(med)}, {q(lo)}, {q(hi)}, null, "
                              f"{q(1 - float(np.median(h_.y[-3:])))}, {len(train)}, "
                              f"{sum(t.life is not None for t in train)})")

    out = HERE / "seed"
    out.mkdir(exist_ok=True)
    (out / "01_households_devices_cartridges.sql").write_text(
        "insert into public.households (id, name, is_demo) values\n" + ",\n".join(H) + ";\n"
        "insert into public.devices (id, household_id, label, firmware) values\n" + ",\n".join(D) + ";\n"
        "insert into public.cartridges (id, device_id, model, rated_l, installed_at, removed_at, status, "
        "failed_at_l, is_simulated, notes) values\n" + ",\n".join(C) + ";\n")
    chunk = 700
    for n, i in enumerate(range(0, len(RD), chunk)):
        (out / f"02_readings_{n:02d}.sql").write_text(
            "insert into public.readings (cartridge_id, ts, side, liters, ir_trans, ir_scatter, ir_ref, "
            "scatter_rsd, p1, p2, flow, temp, extra) values\n" + ",\n".join(RD[i:i + chunk]) + ";\n")
    (out / "03_events_predictions.sql").write_text(
        "insert into public.events (cartridge_id, ts, type, detail) values\n" + ",\n".join(EV) + ";\n"
        "insert into public.predictions (cartridge_id, ts, model, model_version, liters_used, liters_left, "
        "band_lo, band_hi, p_fail_next_50l, current_removal, n_train, n_train_failed) values\n"
        + ",\n".join(PR) + ";\n")
    print(f"households {len(H)}, devices {len(D)}, cartridges {len(C)}, readings {len(RD)}, "
          f"events {len(EV)}, predictions {len(PR)}")


if __name__ == "__main__":
    main()
