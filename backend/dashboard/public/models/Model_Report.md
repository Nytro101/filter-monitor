# Filter Monitor: Model Selection Report

Date: November 26, 2026. Code: `fm_models` folder (README inside). Every number below was produced by the scripts in that folder and can be rerun.

Rule from the master plan: simulator scores are for choosing methods. They are not results. Real accuracy has to come from real cartridges, leave-one-cartridge-out.

---

## 1. Answer

**Use a calibrated ensemble: the hierarchical Bayesian physics model averaged with gradient boosting.**

- It had the lowest error with 6 training filters on real filter data and in every simulated version of the planned experiment.
- Its 90% bands held the true value 88 to 89% of the time. Gradient boosting alone managed only about 60%.
- When no training cartridge has failed yet, it falls back to the physics model alone, which still works. Gradient boosting, the timer and the similarity method cannot run at all in that case.

The gain over the best single model is small, about 0.5 to 1% of filter life, but it showed up in almost every test (paired bootstrap, Section 4). The bigger reason to use it is honest uncertainty bands.

Three things that sounded good and did not help (Section 5): a Gaussian-process residual layer, covariates in the prior, and a gamma process.

---

## 2. What was tested

### Data
| Data | What it is | Used for |
|---|---|---|
| Real: public filter clogging data set (Hagmeyer et al. 2021, Hochschule Esslingen) | 50 run-to-failure filters plus a 50-filter test split; pressure drop, flow, dust feed; failure at 600 Pa | Clogging (pressure) channel. Real data, but they are **air filters**, so it says nothing about particle or organics breakthrough |
| Simulated: v0 simulator physics (Nov 25 version) | Faucet carbon block on Houston-like water; noisy IR scatter, pressure, flow | Particle-breakthrough channel (liters until removal drops below 85%), detection, diagnosis |

### Models (liters left)
| Model | Idea |
|---|---|
| Timer (rated) | 380 L minus liters used. What filters do today |
| Timer (fleet) | Typical life of the training cartridges |
| Similarity | Weighted average of past cartridges whose curves looked like this one (PHM 2020 style) |
| Gradient boosting | Quantile gradient boosting on current level, slopes and covariates (PHM 2020 3rd place style) |
| Own curve | Physics curve fitted to this cartridge only, no sharing |
| **Hierarchical Bayes** | Physics curve (logistic breakthrough, or depth-to-cake clogging curve). Every cartridge has its own parameters drawn from a shared population. The population is learned by EM, so cartridges that stopped before failing still count. Noise is corrected for autocorrelation |
| Physics-guided GP | Hierarchical Bayes plus a Gaussian process on the leftover error, with settings learned from past cartridges |
| Gamma process | Random-effect gamma process (Lawless and Crowder 2004) for steadily rising signals |
| **Ensemble** | Mean of the Hierarchical Bayes and gradient boosting medians; band spans both |
| Calibrated | Any model whose band is widened or narrowed so it covers 90% in a leave-one-out run on the training cartridges only |

### Scoring
Each prediction is made at 25, 50, 75 and 90% of the cartridge's true life. Scores:
- **Error:** mean absolute error as % of the cartridge's whole life.
- **Coverage:** share of true values inside the 90% band (target 0.90).
- **Band width:** median width of the 90% band, as % of life.
- **Late:** share of predictions that say more than 10% of life is left beyond the truth. Late is the unsafe direction.

The training cartridges are never in the test set.

---

## 3. Results: liters left

### 3.1 Real filter data (clogging channel)

Training on 6 filters, 30 random draws, 10 held-out filters each:

| Model | Error, % of life | Coverage (target 0.90) | Band width | Late |
|---|---|---|---|---|
| Timer (fleet) | 26.2 | 0.65 | 50% | 0.47 |
| Similarity | 22.3 | 0.62 | 47% | 0.44 |
| Gradient boosting | 9.6 | 0.59 | 24% | 0.16 |
| Hierarchical Bayes | 9.1 | 0.84 | 44% | 0.13 |
| Physics-guided GP | 9.1 | 0.85 | 44% | 0.13 |
| Gamma process | 17.8 | 0.66 | 34% | 0.51 |
| **Ensemble (calibrated)** | **8.6** | **0.89** | **37%** | **0.13** |

Same 6 filters, but every training run stopped at 70% of its life (no failures seen):
- Hierarchical Bayes, and so the ensemble: **10.3%** error, coverage 0.79.
- Gradient boosting, timer and similarity: **cannot run**.

Official test split, error in seconds (RMSE):

| Training filters | Gradient boosting | Hierarchical Bayes | Ensemble |
|---|---|---|---|
| 6 (10 draws) | 15.1 s | 12.0 s | **10.8 s** |
| all 50 | 10.4 s | 10.7 s | **9.8 s** |

With 49 training filters, gradient boosting had the lowest error (6.2% vs ensemble 6.7%), but its bands covered only 0.79. More data helps the ML side. You will have about 6 cartridges, not 49.

Figures: `real_mae.png`, `real_coverage.png`, `real_band.png`.

### 3.2 Simulated cartridges (particle breakthrough), development only

15 repeats, 15 held-out cartridges each. "Plan" means 6 training cartridges aged to 125% of rated, as in master plan v4.

| Model | Plan | Plan, wrong curve shape | 6 run to failure | 30 run to failure |
|---|---|---|---|---|
| Timer (rated) | 16.1 | 13.6 | 16.0 | 17.0 |
| Gradient boosting | 9.8 | 9.2 | 9.6 | 8.0 |
| Hierarchical Bayes | 10.1 | 10.7 | 8.7 | 7.9 |
| **Ensemble (calibrated)** | **9.2** | **8.9** | **8.7** | not run |

Values are error as % of life. The ensemble's coverage in these scenarios was 0.85 to 0.90. Gradient boosting's was 0.54 to 0.72.

"Wrong curve shape" means the simulator used a skewed breakthrough curve while every model still assumed a logistic one. The physics models lost a little accuracy and stayed usable.

The rated timer was always early, by about 16% of life on average. In this simulator, that is the filter life a timer throws away.

Figures: `sim_mae.png`, `sim_coverage.png`, `sim_band.png`.

---

## 4. Is the ensemble really better?

Paired bootstrap over repeats, with the same cartridges and checkpoints for every model. Values are how much lower the ensemble's error is, in % of life:

| Test | vs gradient boosting | vs Hierarchical Bayes |
|---|---|---|
| Real, 6 filters | 1.0 (0.6 to 1.4) | 0.5 (0.1 to 0.9) |
| Sim, plan | 1.0 (0.0 to 2.1) | 1.0 (0.1 to 2.0) |
| Sim, wrong shape | 0.3 (-0.4 to 1.2) | 1.8 (0.7 to 3.4) |
| Sim, 6 to failure | 1.0 (0.6 to 1.3) | 0.1 (-0.4 to 0.6) |

The ranges are 95% intervals. The gain is small and mostly reliable. Present it as "as accurate or slightly better, with honest bands".

---

## 5. What did not help (worth one line on the poster)

- **Gaussian-process residual layer:** no measurable gain over plain Hierarchical Bayes. The physics curve already captures the trend, and the GP correction fades within a short distance.
- **Covariates in the prior** (flow, dust feed): made things worse with 6 filters (error 18.8% vs 9.1%). Too many parameters for too few cartridges.
- **Gamma process:** fine in theory for steady pressure rise, but 18% error on real data and unusable on the noisy breakthrough signal.
- **Own-curve fit without sharing:** errors over 100% early in life. Sharing information between cartridges is what makes the physics model work.

---

## 6. Detection of sudden failures (simulated)

Every detector was tuned so at most 10% of healthy cartridges raise a false alarm, then tested on fresh cartridges (40 healthy, 25 bypass, 25 cut O-ring).

| Detector | False alarms, healthy | Bypass caught within 30 L | Cut O-ring caught within 30 L | Median delay, O-ring |
|---|---|---|---|---|
| Shewhart (3-sigma type) | 0.05 | 1.00 | 0.40 | 8 L |
| CUSUM | 0.13 | 1.00 | 0.12 | 56 L |
| EWMA | 0.13 | 1.00 | 0.36 | 22 L |
| T2 (multivariate) | 0.03 | 1.00 | 0.16 | 21 L |
| **BOCPD** | **0.05** | **1.00** | **0.80** | **10 L** |

All detectors catch a full bypass within one or two cycles. **BOCPD** (Bayesian online changepoint detection) was the only one that reliably caught the small O-ring leak. Use it as the alarm layer, with Shewhart as a simple backup that can run on the ESP32. Figure: `detect.png`.

---

## 7. Failure-type diagnosis (simulated)

The classifier is trained on whole cartridges and tested on 38 unseen ones.

| Training set | Best model | Macro F1 | Weakest class |
|---|---|---|---|
| Planned (4 natural + 1 bypass + 1 O-ring + 1 clog) | Random forest | 0.79 | Clogged, F1 0.57 (often called "organics") |
| 70 cartridges | Random forest | 0.94 | Particle breakthrough, F1 0.85 |

Sensor groups, by how much shuffling each one hurts the planned-size model (drop in F1): optics 0.30, fluorescence 0.25, pressure and flow 0.18, liters 0.06. Every sensor group carries weight, which supports the ablation study in the plan.

One clogging cartridge is not enough to learn clogging. Figure: `diagnose.png`.

---

## 8. What this means for the experiment plan

1. **Run at least 2 of the 4 aging cartridges until they actually fail.** In the simulator, about 40% of cartridges had not failed by 125% of rated. The physics model can learn from stopped cartridges; gradient boosting and the timer cannot. Stopping everything at 125% throws away the ML half of the ensemble.
2. **Do at least 2 caused failures of each type.** With one clogged cartridge, the classifier mixes clogging up with organics breakthrough.
3. **Feed in the v1 numbers.** Blank noise, stray light and the clean pressure drop replace simulator guesses. Three prior limits in `curves.py` are marked ASSUMPTION: breakthrough point spread, curve width spread, and end penetration. Check them against the first real cartridges.
4. **Pre-register now.** The model (calibrated ensemble), alarm (BOCPD), classifier (random forest), baselines (rated timer, fleet timer, gradient boosting alone) and scores (Section 2) are fixed as of today. Write that date in the logbook before v4.
5. **Report on the poster:** error in % of life, 90% coverage, late rate and liters wasted by the rated timer. Use only real cartridges, leave-one-cartridge-out.

---

## 9. Limits

- The real data set is air filters with dust. It supports the clogging model only.
- The simulator uses a logistic breakthrough curve, which flatters the physics model. The wrong-shape test reduces this concern but does not remove it.
- Everything ran with roughly 6 training units. With 4 to 6 real cartridges, expect wider bands than in these tests.
- Particle penetration that levels off below 15% means a cartridge never "fails" by the particle rule. If real cartridges do that, the end-of-life rule has to come from pressure, organics or bypass instead.
- Data licence for the public set: confirm on its Kaggle page ("Prognostics @ HSE") before publishing anything built on it.

## Sources
- Hagmeyer S., Mauthe F., Zeiler P. (2021). Creation of publicly available data sets for prognostics and diagnostics. IJPHM 12(2), doi:10.36001/ijphm.2021.v12i2.3087.
- Ince K., Sirkeci E., Genç Y. (2020). RUL prediction for experimental filtration system: a data challenge. PHM Society European Conference 5(1), doi:10.36001/phme.2020.v5i1.1317.
- Baraldi P., Mangili F., Zio E. Gaussian process regression for filter clogging prognostics (seawater filters).
- Pfingstl S., Zimmermann M. On integrating prior knowledge into Gaussian processes for prognostic health monitoring. arXiv:2206.08600.
- Lawless J., Crowder M. (2004). Covariates and random effects in a gamma process model. Lifetime Data Analysis 10.
- Adams R., MacKay D. (2007). Bayesian online changepoint detection. arXiv:0710.3742.
