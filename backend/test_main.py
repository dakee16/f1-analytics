"""Self-check for the API logic. Run: python test_main.py"""
from fastapi import HTTPException

import main


def lap(driver, n, t, compound, life):
    return {"Driver": driver, "LapNumber": n, "LapTimeSeconds": t, "Compound": compound, "TyreLife": life}


# Synthetic 20-lap race:
#   AAA pits at the end of lap 10 (in-lap 100s, out-lap 110s, typical lap 90s).
#   BBB changes tyres under a red flag: lap 11 is suspended (untimed), so that's no stop.
laps = []
for n in range(1, 21):
    life = n if n <= 10 else n - 10
    t = {10: 100.0, 11: 110.0}.get(n, 90.0)
    laps.append(lap("AAA", n, t, "MEDIUM" if n <= 10 else "HARD", life))
    if n != 11:
        laps.append(lap("BBB", n, 91.0, "SOFT" if n <= 10 else "HARD", life))
stints = [
    {"Driver": "AAA", "Stint": 1, "Compound": "MEDIUM", "StartLap": 1, "EndLap": 10},
    {"Driver": "AAA", "Stint": 2, "Compound": "HARD", "StartLap": 11, "EndLap": 20},
    {"Driver": "BBB", "Stint": 1, "Compound": "SOFT", "StartLap": 1, "EndLap": 10},
    {"Driver": "BBB", "Stint": 2, "Compound": "HARD", "StartLap": 11, "EndLap": 20},
]
race = {"laps": laps, "stints": stints, "driverStatus": {}, "positions": [], "overview": {}}
main.RACES["1999"] = {"Test Grand Prix": race}


def expect_http(status, fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except HTTPException as e:
        assert e.status_code == status, (e.status_code, e.detail)
        return
    raise AssertionError(f"expected HTTP {status}")


stops = main.pit_stops(race)
assert stops == {"AAA": [10], "BBB": []}, stops
# AAA's typical (median) lap is 90s: (100 + 110) - 2 * 90 = 30s lost
assert main.pit_loss(race, stops) == 30.0
assert main.pit_loss(race, {"AAA": [], "BBB": []}) == main.DEFAULT_PIT_LOSS

sim = main.simulate_strategy(1999, "Test Grand Prix", "AAA", custom_pit_lap=5,
                             custom_compound_1="soft", custom_compound_2="HARD")
assert [l["lap"] for l in sim["actualLaps"]] == [l["lap"] for l in sim["customLaps"]], "strategies must cover the same laps"
assert sim["actualPitLaps"] == [10] and sim["pitLossSeconds"] == 30.0
custom_sum = sum(l["predictedSeconds"] for l in sim["customLaps"])
actual_sum = sum(l["predictedSeconds"] for l in sim["actualLaps"])
# both sides pay for exactly one stop here, so the delta is just the lap-time difference
assert abs(sim["delta"] - (custom_sum - actual_sum)) < 0.01, sim["delta"]
assert sim["customLaps"][4]["compound"] == "SOFT" and sim["customLaps"][5]["compound"] == "HARD"

# BBB's red-flag tyre change is free: no stops charged on the actual side
sim_b = main.simulate_strategy(1999, "Test Grand Prix", "BBB", custom_pit_lap=10,
                               custom_compound_1="SOFT", custom_compound_2="HARD")
assert sim_b["actualPitLaps"] == []

expect_http(404, main.get_race, 1999, "Nowhere Grand Prix")
expect_http(404, main.simulate_strategy, 1999, "Test Grand Prix", "ZZZ", 5, "SOFT", "HARD")
expect_http(400, main.simulate_strategy, 1999, "Test Grand Prix", "AAA", 20, "SOFT", "HARD")
expect_http(400, main.simulate_strategy, 1999, "Test Grand Prix", "AAA", 5, "SLICK", "HARD")
expect_http(400, main.predict_laptime, "MEDIUM", 0, 1, 50, 90.0)
expect_http(400, main.predict_laptime, "MEDIUM", 5, 60, 50, 90.0)

p = main.predict_laptime("hard", 10, 25, 50, 90.0)
assert p["compound"] == "HARD" and abs(p["predictedSeconds"] - (90.0 + p["predictedDelta"])) < 0.002

# Fresh tyres must predict a racing lap, not an out-lap with pit-lane time baked in (old model: +22s)
fresh = main.predict_deltas([(c, 1, 0.5) for c in ("SOFT", "MEDIUM", "HARD")])
assert all(d < 5 for d in fresh), fresh
# Older tyres are never faster
ages = main.predict_deltas([("MEDIUM", life, 0.5) for life in range(1, 41)])
assert all(b >= a - 1e-6 for a, b in zip(ages, ages[1:])), ages

info = main.model_info()
assert info["trainedOnLaps"] > 0 and info["maeSeconds"] > 0

print("all checks passed")
