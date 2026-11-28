# Filter monitor simulator (v0)

Fake but physically plausible data for building the dashboard, database and models before the rig exists.
Simulated data is for development and pre-training only. Never report accuracy on it.

The 3D twin uses a JavaScript port of this file (`backend/twin/src/sim/core.ts`), and the models use a Python
port of its physics (`models/src/filter_sim_core.py`). The demo data in the database came from it.

## Quick start
```
pip install -r requirements.txt
python filter_sim.py
```
That one command builds a bench fleet (`sim_out`), a household fleet (`sim_home`) and a plot per cartridge.

## More commands
```
# 8 bench aging cartridges (4 natural, bypass, O-ring, clog, kaolin pulse)
python filter_sim.py fleet --n 8 --schedule aging --out sim_out --seed 1

# household usage, 3 homes, for the multi-user dashboard
python filter_sim.py fleet --n 6 --schedule household --households 3 --out sim_home --seed 2

# plot one cartridge (index 0 to n-1)
python filter_sim.py plot --dir sim_out --cartridge 4

# live JSON readings, like the ESP32 will send (speed = time multiplier)
python filter_sim.py stream --mode bypass --speed 3600
```

## Output files
| File | What it is |
|---|---|
| households.csv, devices.csv, cartridges.csv, readings.csv, events.csv | Match the database tables. |
| truth.csv | Hidden labels per reading: state, true removal, true dP, bypass fraction, bubble flag, liters left. Labels only, never model inputs. |
| params.json | The random settings behind each cartridge. |

`liters_left` is empty and `censored = True` when a cartridge never reached end of life in the run.
End of life = particle removal below 85%, or flow below 50% of initial, or a leak path open.

## What it models
- Influent: Houston-like turbidity (median 0.12 NTU, rare spikes), 10 L batches with a kaolin dose, chloramine about 2.8 ppm.
- Filter: Hermia-style clogging, logistic particle breakthrough, carbon fines in the first liters, organics breakthrough near 100 L and chloramine breakthrough near rated volume (shapes from Wu 2017), bypass as a parallel leak path.
- Sensors: LED temperature drift and aging, shared window fouling, 24 sub-reads per reading, large-particle spikes, bubbles, ADC rail clipping, pressure offsets, flow meter k-factor error, DS18B20 resolution, chloramine quenching of 365 nm fluorescence.

## Placeholders to replace with real numbers
Everything marked `ASSUMPTION` in `SensorParams` and `CartridgeParams`, mainly `dp_clean` (fix after v1b),
`G_scat`, `noise_scat`, `stray` (from v1 blanks and calibration) and `ksv_cl` (after the dechlorination test).
