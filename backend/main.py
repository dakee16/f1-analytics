"""
F1 Analytics API.

Serves the race snapshot in races/*.json.gz (built by snapshot.py) and the
XGBoost lap-time model in lap_time_model.json (built by train_model.py).
Everything is read once at startup; no database or external API at runtime.

Run locally:  uvicorn main:app --port 8001
"""
import gzip
import json
import statistics
from pathlib import Path

import numpy as np
import xgboost as xgb
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

HERE = Path(__file__).parent

# Same codes the model was trained with (train_model.py)
COMPOUNDS = {"SOFT": 0, "MEDIUM": 1, "HARD": 2, "INTERMEDIATE": 3, "WET": 4}
DEFAULT_PIT_LOSS = 22.0  # seconds; used when a race has no clean stops to measure
MIN_RACING_LAP = 60  # seconds; anything faster is a timing glitch

# Data only changes on redeploy, and Vercel clears its CDN cache on every deploy
CACHE = {"Cache-Control": "public, max-age=3600, s-maxage=31536000"}


def load_races() -> dict:
    races = {}
    for path in sorted((HERE / "races").glob("*.json.gz")):
        with gzip.open(path, "rt", encoding="utf-8") as f:
            races[path.name.split(".")[0]] = json.load(f)
    return races


RACES = load_races()  # {"2024": {"Monaco Grand Prix": {laps, driverStatus, stints, positions, overview}}}
MODEL = xgb.Booster(model_file=str(HERE / "lap_time_model.json"))

app = FastAPI(title="F1 Analytics API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"], allow_headers=["*"])


def json_response(data) -> Response:
    return Response(json.dumps(data, separators=(",", ":")), media_type="application/json", headers=CACHE)


def get_race(year: int, gp: str) -> dict:
    race = RACES.get(str(year), {}).get(gp)
    if race is None:
        raise HTTPException(404, f"No data for {year} {gp}")
    return race


def compound_code(compound: str) -> int:
    code = COMPOUNDS.get(compound.upper())
    if code is None:
        raise HTTPException(400, f"Unknown compound {compound!r}; use one of {', '.join(COMPOUNDS)}")
    return code


def predict_deltas(rows: list[tuple[str, int, float]]) -> np.ndarray:
    """Seconds above the race baseline for each (compound, tyre life, lap fraction)."""
    features = np.array(
        [[t, t * t, t * COMPOUNDS[c], COMPOUNDS[c], frac] for c, t, frac in rows], dtype=float
    )
    return MODEL.inplace_predict(features)


def race_length(race: dict) -> int:
    return max(lap["LapNumber"] for lap in race["laps"])


def pit_stops(race: dict) -> dict[str, list[int]]:
    """Laps each driver pitted on, counting only stops with a timed in-lap and out-lap.

    A tyre change during a red flag has an untimed (suspended) lap around it and
    costs no time, so it isn't counted as a stop.
    """
    timed = {(lap["Driver"], lap["LapNumber"]) for lap in race["laps"]}
    by_driver: dict[str, list] = {}
    for s in sorted(race["stints"], key=lambda s: s["StartLap"]):
        by_driver.setdefault(s["Driver"], []).append(s)
    stops = {}
    for driver, stints in by_driver.items():
        stops[driver] = [
            prev["EndLap"]
            for prev, nxt in zip(stints, stints[1:])
            if nxt["StartLap"] == prev["EndLap"] + 1
            and (driver, prev["EndLap"]) in timed
            and (driver, nxt["StartLap"]) in timed
        ]
    return stops


def pit_loss(race: dict, stops: dict[str, list[int]]) -> float:
    """Median time a stop cost in this race: in-lap + out-lap minus two typical laps."""
    times = {(lap["Driver"], lap["LapNumber"]): lap["LapTimeSeconds"] for lap in race["laps"]}
    typical = {}
    for lap in race["laps"]:
        typical.setdefault(lap["Driver"], []).append(lap["LapTimeSeconds"])
    typical = {d: statistics.median(ts) for d, ts in typical.items()}
    losses = [
        times[(d, lap)] + times[(d, lap + 1)] - 2 * typical[d]
        for d, laps in stops.items() for lap in laps
    ]
    if not losses:
        return DEFAULT_PIT_LOSS
    return round(min(max(statistics.median(losses), 10.0), 45.0), 3)


@app.get("/")
def health():
    return {"status": "ok", "races": sum(len(r) for r in RACES.values())}


@app.get("/available-races")
def available_races():
    return json_response({year: list(races) for year, races in RACES.items()})


@app.get("/race-data")
def race_data(year: int, gp: str):
    return json_response(get_race(year, gp))


@app.get("/model-info")
def model_info():
    attrs = MODEL.attributes()
    return {
        "trained": True,
        "trainedOnLaps": int(attrs["trained_on"]),
        "maeSeconds": round(float(attrs["mae_seconds"]), 3),
    }


@app.get("/predict-laptime")
def predict_laptime(
    compound: str = "MEDIUM",
    tyre_life: int = 10,
    lap_number: int = 30,
    total_laps: int = 78,
    baseline_seconds: float = 0,
):
    compound_code(compound)
    if not 1 <= tyre_life <= 80:
        raise HTTPException(400, "tyre_life must be between 1 and 80")
    if not 1 <= lap_number <= total_laps:
        raise HTTPException(400, "lap_number must be between 1 and total_laps")
    if baseline_seconds < 0:
        raise HTTPException(400, "baseline_seconds can't be negative")

    delta = float(predict_deltas([(compound.upper(), tyre_life, lap_number / total_laps)])[0])
    return {
        "predictedSeconds": round(baseline_seconds + delta, 3),
        "predictedDelta": round(delta, 3),
        "compound": compound.upper(),
        "tyreLife": tyre_life,
        "lapNumber": lap_number,
        "modelMAE": model_info()["maeSeconds"],
        "hasBaseline": baseline_seconds > 0,
    }


@app.get("/simulate-strategy")
def simulate_strategy(
    year: int,
    gp: str,
    driver: str,
    custom_pit_lap: int,
    custom_compound_1: str = "MEDIUM",
    custom_compound_2: str = "HARD",
):
    race = get_race(year, gp)
    c1, c2 = custom_compound_1.upper(), custom_compound_2.upper()
    compound_code(c1)
    compound_code(c2)

    laps = sorted(
        (lap for lap in race["laps"]
         if lap["Driver"] == driver and lap["Compound"] in COMPOUNDS
         and lap["TyreLife"] and lap["LapTimeSeconds"] > MIN_RACING_LAP),
        key=lambda lap: lap["LapNumber"],
    )
    if not laps:
        raise HTTPException(404, f"No usable lap data for {driver} in {year} {gp}")

    total_laps = laps[-1]["LapNumber"]
    if not 1 <= custom_pit_lap < total_laps:
        raise HTTPException(400, f"Pit lap must be between 1 and {total_laps - 1}")

    full_distance = race_length(race)
    baseline = float(np.quantile([lap["LapTimeSeconds"] for lap in laps], 0.05))

    # Both strategies are predicted over exactly the same laps, so the totals compare like for like
    actual = baseline + predict_deltas(
        [(lap["Compound"], lap["TyreLife"], lap["LapNumber"] / full_distance) for lap in laps]
    )
    custom_rows = [
        (c1, n, n / full_distance) if n <= custom_pit_lap else (c2, n - custom_pit_lap, n / full_distance)
        for n in (lap["LapNumber"] for lap in laps)
    ]
    custom = baseline + predict_deltas(custom_rows)

    stops = pit_stops(race)
    loss = pit_loss(race, stops)
    actual_pit_laps = stops.get(driver, [])
    actual_total = float(actual.sum()) + loss * len(actual_pit_laps)
    custom_total = float(custom.sum()) + loss  # the custom strategy is a one-stop

    return {
        "driver": driver,
        "totalLaps": total_laps,
        "baseline": round(baseline, 3),
        "pitLossSeconds": loss,
        "actualStints": [s for s in race["stints"] if s["Driver"] == driver],
        "actualPitLaps": actual_pit_laps,
        "actualPredictedTotal": round(actual_total, 3),
        "customPredictedTotal": round(custom_total, 3),
        "delta": round(custom_total - actual_total, 3),
        "actualLaps": [
            {"lap": lap["LapNumber"], "compound": lap["Compound"], "tyreLife": lap["TyreLife"],
             "actualSeconds": lap["LapTimeSeconds"], "predictedSeconds": round(float(p), 3)}
            for lap, p in zip(laps, actual)
        ],
        "customLaps": [
            {"lap": lap["LapNumber"], "compound": c, "predictedSeconds": round(float(p), 3)}
            for lap, (c, _, _), p in zip(laps, custom_rows, custom)
        ],
    }
