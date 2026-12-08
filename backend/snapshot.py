"""
Build the race data the API serves: races/<year>.json.gz.

Data comes from OpenF1 (https://openf1.org), which is free and needs no login
(F1's own live-timing feed, used by FastF1, now requires an F1 TV subscription).
OpenF1 starts at the 2023 season.

Finished races never change, so each one is downloaded once and committed.
The API never calls OpenF1 itself. After a race weekend, add the new race(s)
and redeploy:

    python snapshot.py          # every finished race from 2023 on that's missing
    python snapshot.py 2026     # only that season

Standard library only, no installs needed.
"""
import bisect
import gzip
import json
import ssl
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

API = "https://api.openf1.org/v1"
FIRST_YEAR = 2023
OUT_DIR = Path(__file__).parent / "races"
RACE_DATA_DELAY = timedelta(hours=4)  # OpenF1 finishes processing a race a while after the flag
POSITION_LAG = timedelta(seconds=1)  # position updates arrive just after the timing line
MAX_LAP_SECONDS = 200  # longer = red-flag / suspended lap, not a racing lap

_last_call = 0.0


def get(endpoint: str, **params) -> list:
    """GET an OpenF1 endpoint, pacing requests and retrying rate limits/outages."""
    global _last_call
    query = "&".join(f"{k}={v}" for k, v in params.items())
    url = f"{API}/{endpoint}?{query}"
    for attempt in range(6):
        time.sleep(max(0.0, _last_call + 0.4 - time.monotonic()))
        _last_call = time.monotonic()
        req = urllib.request.Request(url, headers={"User-Agent": "f1-analytics-snapshot"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:  # OpenF1 answers 404 for "no rows"
                return []
            if e.code != 429 and e.code < 500:
                raise
            wait = float(e.headers.get("Retry-After") or 5 * 2 ** attempt)
            reason = f"HTTP {e.code}"
        except (urllib.error.URLError, TimeoutError) as e:
            if isinstance(getattr(e, "reason", None), ssl.SSLCertVerificationError):
                raise RuntimeError(
                    "SSL certificates missing. On python.org's macOS Python run "
                    "'Install Certificates.command', or set SSL_CERT_FILE=$(python -m certifi)"
                ) from e
            wait = 5 * 2 ** attempt
            reason = str(getattr(e, "reason", e))
        print(f"({reason}, retry in {wait:.0f}s)", end=" ", flush=True)
        time.sleep(wait)
    raise RuntimeError(f"OpenF1 kept failing: {url}")


def _ts(iso: str | None) -> datetime | None:
    return datetime.fromisoformat(iso) if iso else None


def _stint_at(stints: list, lap: int) -> dict | None:
    # a later stint wins: after a lap-1 red flag OpenF1 lists the restart tyre from lap 1
    found = None
    for s in stints:
        if s["lap_start"] <= lap <= (s["lap_end"] or 10**6):
            found = s
    return found


def _status(r: dict, winner_laps: int) -> tuple[str, bool]:
    if r.get("dsq"):
        return "Disqualified", False
    if r.get("dns"):
        return "Did not start", False
    if r.get("position") is None:
        return "Retired", False
    down = winner_laps - (r.get("number_of_laps") or 0)
    if r.get("dnf"):
        return "Retired (classified)", True
    if down > 0:
        return f"+{down} Lap{'s' if down > 1 else ''}", True
    return "Finished", True


def build_race(session_key: int) -> dict:
    """Download one race from OpenF1 and shape it as the /race-data payload."""
    code = {d["driver_number"]: d["name_acronym"] for d in get("drivers", session_key=session_key)}
    laps = get("laps", session_key=session_key)
    stints = get("stints", session_key=session_key)
    results = get("session_result", session_key=session_key)
    position_feed = get("position", session_key=session_key)
    if not laps or not results:
        raise ValueError("OpenF1 has no lap/result data for this race yet")

    def drv(n):
        return code.get(n, str(n))

    stints_by_driver: dict[int, list] = {}
    for s in sorted(stints, key=lambda s: s["stint_number"]):
        stints_by_driver.setdefault(s["driver_number"], []).append(s)

    lap_rows = []
    for lap in laps:
        t = lap.get("lap_duration")
        if not t or t >= MAX_LAP_SECONDS:
            continue
        n = lap["lap_number"]
        stint = _stint_at(stints_by_driver.get(lap["driver_number"], []), n)
        lap_rows.append({
            "Driver": drv(lap["driver_number"]),
            "LapNumber": n,
            "LapTimeSeconds": round(t, 3),
            "Compound": stint["compound"] if stint else None,
            # same convention as FastF1's TyreLife (1 = first lap on a fresh set), which the model was trained on
            "TyreLife": stint["tyre_age_at_start"] + n - stint["lap_start"] + 1 if stint else None,
        })
    if not lap_rows:
        raise ValueError("no timed laps")
    lap_rows.sort(key=lambda r: (r["Driver"], r["LapNumber"]))

    stint_rows = [
        {"Driver": drv(s["driver_number"]), "Stint": s["stint_number"], "Compound": s["compound"],
         "StartLap": s["lap_start"], "EndLap": s["lap_end"]}
        for ss in stints_by_driver.values() for s in ss
        if s["compound"] and s["lap_end"] and s["lap_end"] >= s["lap_start"]
    ]
    stint_rows.sort(key=lambda r: (r["Driver"], r["StartLap"]))

    # OpenF1 reports position changes as a timed stream; sample it at the end of each lap
    feed: dict[int, tuple[list, list]] = {}
    for p in sorted(position_feed, key=lambda p: p["date"]):
        times, values = feed.setdefault(p["driver_number"], ([], []))
        times.append(_ts(p["date"]))
        values.append(p["position"])
    laps_by_driver: dict[int, list] = {}
    for lap in laps:
        laps_by_driver.setdefault(lap["driver_number"], []).append(lap)
    pos_rows = []
    for num, dlaps in laps_by_driver.items():
        if num not in feed:
            continue
        times, values = feed[num]
        dlaps.sort(key=lambda l: l["lap_number"])
        for i, lap in enumerate(dlaps):
            nxt = dlaps[i + 1]["date_start"] if i + 1 < len(dlaps) else None
            start = _ts(lap.get("date_start"))
            end = _ts(nxt) or (start + timedelta(seconds=lap["lap_duration"])
                               if start and lap.get("lap_duration") else None)
            if not end:
                continue
            idx = bisect.bisect_right(times, end + POSITION_LAG) - 1
            if idx >= 0:
                pos_rows.append({"Driver": drv(num), "LapNumber": lap["lap_number"], "Position": values[idx]})

    winner_laps = max((r.get("number_of_laps") or 0) for r in results)
    status = {}
    for r in results:
        text, finished = _status(r, winner_laps)
        status[drv(r["driver_number"])] = {"status": text, "finished": finished}

    fastest = min(lap_rows, key=lambda r: r["LapTimeSeconds"])
    podium = [
        {"Abbreviation": drv(r["driver_number"]), "ClassifiedPosition": r["position"]}
        for r in sorted(results, key=lambda r: r.get("position") or 99)
        if r.get("position") in (1, 2, 3)
    ]

    return {
        "laps": lap_rows,
        "driverStatus": status,
        "stints": stint_rows,
        "positions": pos_rows,
        "overview": {
            "fastestLap": {"driver": fastest["Driver"], "lapNumber": fastest["LapNumber"],
                           "timeSeconds": fastest["LapTimeSeconds"]},
            "podium": podium,
        },
    }


def read_year(year: int) -> dict:
    path = OUT_DIR / f"{year}.json.gz"
    if not path.exists():
        return {}
    with gzip.open(path, "rt", encoding="utf-8") as f:
        return json.load(f)


def write_year(year: int, races: dict):
    OUT_DIR.mkdir(exist_ok=True)
    # mtime=0 keeps the file byte-identical when nothing changed (clean git diffs)
    with open(OUT_DIR / f"{year}.json.gz", "wb") as raw:
        with gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as gz:
            gz.write(json.dumps(races, ensure_ascii=False, separators=(",", ":")).encode())


def finished_races(year: int) -> list[tuple[str, int]]:
    """(Grand Prix name, OpenF1 session_key) of the year's finished races, in calendar order."""
    names = {m["meeting_key"]: m["meeting_name"] for m in get("meetings", year=year)}
    cutoff = datetime.now(timezone.utc) - RACE_DATA_DELAY
    sessions = sorted(get("sessions", year=year, session_name="Race"), key=lambda s: s["date_start"])
    return [
        (names.get(s["meeting_key"], s["location"]), s["session_key"])
        for s in sessions
        if not s.get("is_cancelled") and _ts(s["date_end"]) <= cutoff
    ]


def update_year(year: int) -> list[str]:
    races = read_year(year)
    calendar = finished_races(year)
    order = [name for name, _ in calendar]
    failed = []
    for gp, session_key in calendar:
        if gp in races:
            continue
        print(f"  {year} {gp}...", end=" ", flush=True)
        try:
            races[gp] = build_race(session_key)
        except Exception as e:
            print(f"FAILED ({e})")
            failed.append(f"{year} {gp}")
            continue
        # save after every race so an interrupted run keeps its progress
        write_year(year, {n: races[n] for n in order if n in races})
        print(f"ok ({len(races[gp]['laps'])} laps)")
    return failed


def main():
    this_year = datetime.now(timezone.utc).year
    years = [int(a) for a in sys.argv[1:]] or range(FIRST_YEAR, this_year + 1)
    failed = []
    for year in years:
        print(f"{year}:")
        failed += update_year(year)
    if failed:
        print("\nFailed (re-run later; OpenF1 may not have published them yet):\n  " + "\n  ".join(failed))
        sys.exit(1)


if __name__ == "__main__":
    main()
