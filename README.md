# F1 AI Analytics Platform 🏎️

A Formula 1 race analytics dashboard with an XGBoost lap-time model and a pit-stop strategy simulator. React frontend, FastAPI backend, both on Vercel.

**Live:** [f1-analytics-theta.vercel.app](https://f1-analytics-theta.vercel.app) · **API:** [f1-analytics-api.vercel.app](https://f1-analytics-api.vercel.app)

---

## Features

### Race analytics
- **Race overview**: podium and fastest lap of the race
- **Lap time comparison**: multi-driver lap-time chart over the full race
- **Race position**: position on every lap, showing overtakes and pit-stop drops
- **Tyre strategy**: stint bars for every driver, coloured by compound
- **Driver lap detail**: every lap with compound, tyre age and gap to the driver's fastest lap
- **DNF detection**: retirements, DNS and disqualifications flagged everywhere

### AI / ML
- **Lap time predictor**: XGBoost model that predicts a clean racing lap for any compound, tyre age and race lap
- **Pit-stop strategy simulator**: compares a driver's real strategy with a custom one-stop. Both are predicted over the same laps, and each pit stop costs the time stops actually cost in that race.

### Data coverage
Every Grand Prix from **2023 onwards**, from [OpenF1](https://openf1.org) (free, no login). 2022 isn't included: OpenF1 starts in 2023, and F1's own live-timing feed (which FastF1 uses) now needs a paid F1 TV subscription.

---

## How it works

```
OpenF1 ──snapshot.py──▶ backend/races/<year>.json.gz ──┐   (committed; past races never change)
                                                       ├──▶ backend/main.py (FastAPI) ──▶ frontend (React)
          train_model.py ──▶ backend/lap_time_model.json ┘   (committed)
```

The API reads the race files and the model once at startup and serves everything from memory. It has no database and never calls an outside API, so the only things to keep running are the two Vercel projects.

---

## Project structure

```
backend/
  main.py               FastAPI app (all endpoints)
  snapshot.py           downloads finished races from OpenF1 into races/ (standard library only)
  train_model.py        trains lap_time_model.json from races/
  test_main.py          self-check: python test_main.py
  races/<year>.json.gz  race data the API serves
  lap_time_model.json   XGBoost model (native format)
  requirements.txt
  vercel.json           tells Vercel this is a FastAPI app
frontend/
  src/App.js            the whole React app
  .env.development      API URL for npm start (local backend)
  .env.production       API URL for builds (deployed backend)
  vercel.json           tells Vercel this is a Create React App build
```

---

## API

| Endpoint | Description |
|---|---|
| `GET /available-races` | `{year: [Grand Prix names]}` |
| `GET /race-data?year=&gp=` | laps, driver status, stints, positions and overview for one race |
| `GET /predict-laptime?compound=&tyre_life=&lap_number=&total_laps=&baseline_seconds=` | lap-time prediction |
| `GET /simulate-strategy?year=&gp=&driver=&custom_pit_lap=&custom_compound_1=&custom_compound_2=` | actual vs custom strategy |
| `GET /model-info` | laps the model was trained on and its error |
| `GET /` | health check and race count |

---

## Running locally

```bash
# backend
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python test_main.py                 # self-check
uvicorn main:app --port 8001

# frontend (second terminal)
cd frontend
npm install
npm start                           # uses http://127.0.0.1:8001 from .env.development
```

---

## After a race weekend: add the new race

```bash
cd backend
python snapshot.py          # downloads any finished race that's missing (wait ~4h after the flag)
python train_model.py       # optional: retrain the model with the new laps
python test_main.py
vercel deploy --prod        # or push, if the Vercel project is connected to GitHub
```

`snapshot.py` needs no installs. On python.org's macOS Python, run `Install Certificates.command` once, or HTTPS requests will fail.

---

## ML model

- **Target:** lap time minus the race's baseline (its 5th-percentile lap), so tyre wear patterns carry across tracks
- **Features:** tyre age, tyre age², tyre age × compound, compound, race progress (lap / race length)
- **Training data:** clean racing laps only (within 107% of the baseline, lap 1 excluded). Out-laps, in-laps and safety-car laps would otherwise teach the model that fresh tyres are 20 s slower.
- **Pit stops:** not part of the model. The simulator measures each race's pit-stop loss (in-lap + out-lap minus two typical laps, median over the race) and adds it once per stop.
- Current training size and error: `GET /model-info`

---

## Deployment

Two Vercel projects in the same account, each deployed from its folder (`vercel deploy --prod` inside it):

| Project | Folder | Preset (from `vercel.json`) |
|---|---|---|
| `f1-analytics` | `frontend/` | Create React App |
| `f1-analytics-api` | `backend/` | FastAPI |

If the API moves, update `frontend/.env.production` and redeploy the frontend.

---

## Built by
[Daksh](https://github.com/dakee16)

## Landing page

`landing/` holds a scroll-driven 3D landing page (React + Vite, Framer Motion, React Three Fiber).
`cd landing && npm install && npm run dev`. Deploy it as its own Vercel project with root directory `landing`.
