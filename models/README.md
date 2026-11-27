# Filter monitor models (v0.5)

Prognosis (liters left), sudden-failure detection and failure-type diagnosis for the
filter monitor, with a benchmark on real filter data and on the v0 simulator.
See the model report for results and the recommendation.

RULE (from the master plan): simulator scores are for choosing methods only. Never report
them as accuracy. Reported accuracy comes from real cartridges, leave-one-cartridge-out.

## Install
```
pip install -r requirements.txt
```
Python 3.10 or newer. Everything runs on a laptop; nothing needs a GPU.

## Use on real cartridges
```
cd src
python liters_left.py --readings readings.csv --finished <ids of finished cartridges> ^
    --failed-at <id>=<liters> --stray 40 --out liters_left.json
```
`readings.csv` is the Supabase `readings` table export. `--failed-at` lists training
cartridges that reached end of life (particle removal below 85%) and the liter count when
they did; finished cartridges not listed are treated as stopped without failing.
`--stray` is your black-card stray-light count from v1. Output: liters left, 90% band and
the chance of failing in the next 50 L, per cartridge, as JSON for the dashboard.

## Rerun the benchmarks
```
cd src
python bench_real.py --reps 30     # real filter clogging data, about 30 min on 2 cores
python bench_sim.py --reps 15      # simulated particle breakthrough, about 20 min
python detect.py                   # sudden failures, 1 min
python diagnose.py                 # failure-type classifier, 2 min
python figures.py                  # figures/ from the results/ files
```

## Files
| File | What it is |
|---|---|
| `src/prognosis.py` | All liters-left models: timers, linear trend, gradient boosting, similarity, own-curve fit, hierarchical Bayes (EM), physics-guided GP, gamma process, ensemble, interval calibration |
| `src/curves.py` | Physics curves: clogging (softplus depth-to-cake), logistic breakthrough, Hermia laws. Prior limits marked ASSUMPTION |
| `src/units.py`, `src/bench.py` | Data structure, benchmark loop and scores |
| `src/real_data.py`, `data_real/` | Public filter clogging data set (Hagmeyer et al. 2021, air filters, 600 Pa failure) |
| `src/filter_sim_core.py`, `src/sim_data.py` | Physics core of the v0 simulator and the device features (penetration, resistance ratio ...) |
| `src/detect.py` | Shewhart, CUSUM, EWMA, T2 and BOCPD detectors at a matched false-alarm rate |
| `src/diagnose.py` | Logistic regression, random forest and gradient boosting classifiers with sensor-group importance |
| `src/liters_left.py` | Command-line tool for real data |
| `results/`, `figures/` | Benchmark outputs |

## Data credit
Data set "Preventive to Predictive Maintenance" by Hagmeyer S., Mauthe F., Dutt M., Zeiler P.
(Hochschule Esslingen), described in: Hagmeyer S., Mauthe F., Zeiler P. (2021). Creation of publicly available data sets for
prognostics and diagnostics addressing data scenarios relevant to industrial applications.
IJPHM 12(2). doi:10.36001/ijphm.2021.v12i2.3087. Copy taken from
github.com/thatboypage/industrial-filter-predictive-maintenance (MIT). Confirm the data
licence on the original Kaggle page before you publish anything built on it.
