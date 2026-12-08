"""
Train the lap-time model from the race snapshot (races/*.json.gz).

Lap times vary hugely between tracks, so the model predicts the DELTA from each
race's baseline (5th-percentile lap) and learns tyre-degradation patterns that
carry across tracks. At prediction time the current race's baseline is added back.

    python snapshot.py      # make sure the snapshot is current
    python train_model.py   # writes lap_time_model.json
"""
import numpy as np
import xgboost as xgb

from main import COMPOUNDS, MIN_RACING_LAP, load_races

MAX_LAP = 200  # seconds; slower laps are red-flag / suspended laps
# Only "clean" racing laps teach tyre wear: within 107% of the race baseline drops out-laps
# (they hold the pit-lane time), most in-laps, safety-car laps and traffic-wrecked laps.
# Pit-stop time is added separately by the simulator, measured per race.
CLEAN_LAP_RATIO = 1.07


def build_dataset():
    X, y = [], []
    for races in load_races().values():
        for race in races.values():
            laps = [
                lap for lap in race["laps"]
                if lap["Compound"] in COMPOUNDS and lap["TyreLife"]
                and MIN_RACING_LAP < lap["LapTimeSeconds"] < MAX_LAP
            ]
            if not laps:
                continue
            # baseline is computed exactly as main.simulate_strategy and the frontend do
            baseline = np.quantile([lap["LapTimeSeconds"] for lap in laps], 0.05)
            race_laps = max(lap["LapNumber"] for lap in laps)
            laps = [
                lap for lap in laps
                if lap["LapNumber"] > 1 and lap["LapTimeSeconds"] <= baseline * CLEAN_LAP_RATIO
            ]  # lap 1 is a standing start
            for lap in laps:
                t, c = lap["TyreLife"], COMPOUNDS[lap["Compound"]]
                X.append([t, t * t, t * c, c, lap["LapNumber"] / race_laps])  # same order as main.predict_deltas
                y.append(lap["LapTimeSeconds"] - baseline)
    return np.array(X, dtype=float), np.array(y)


def train():
    X, y = build_dataset()
    print(f"{len(y)} laps")
    order = np.random.default_rng(42).permutation(len(y))
    split = int(len(y) * 0.8)
    train_idx, test_idx = order[:split], order[split:]

    params = {
        "objective": "reg:squarederror",
        "eta": 0.04,
        "max_depth": 5,
        "subsample": 0.8,
        "colsample_bytree": 0.8,
        "min_child_weight": 3,
        "seed": 42,
        # Physics the data alone gets wrong (selection effects, e.g. who stays out on old tyres):
        # older tyres are never faster (+1 on all three tyre-age features) and a lighter car late
        # in the race is never slower (-1 on race progress). Costs ~0.02s of MAE.
        "monotone_constraints": "(1,1,1,0,-1)",
    }
    model = xgb.train(params, xgb.DMatrix(X[train_idx], y[train_idx]), num_boost_round=300)

    mae = float(np.mean(np.abs(model.inplace_predict(X[test_idx]) - y[test_idx])))
    print(f"MAE on held-out laps: {mae:.3f}s")

    model.set_attr(mae_seconds=repr(mae), trained_on=str(len(y)))
    model.save_model("lap_time_model.json")
    print("Saved lap_time_model.json")


if __name__ == "__main__":
    train()
