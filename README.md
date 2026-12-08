# F1 AI Analytics Platform 🏎️

A Formula 1 race analytics dashboard with an XGBoost lap-time model and a pit-stop strategy simulator: a 3D landing page, a React dashboard and a FastAPI backend, deployed together as one Vercel project.

**Live:** [f1-analytics-theta.vercel.app](https://f1-analytics-theta.vercel.app) · dashboard at [`/dashboard`](https://f1-analytics-theta.vercel.app/dashboard) · API at [`/api`](https://f1-analytics-theta.vercel.app/api/)

---

## Features

### 3D pit wall
The dashboard is a 3D race weekend: the camera dives from above the real circuit layout down to a team's pit-wall stand, and each monitor opens one of the views below (click a screen, or press 1–7).
- **Real circuits**: every Grand Prix uses its actual track outline, with pit lane, team garages and a stand per team along the pit wall
- **Race replay**: true-size cars lap the circuit on each driver's real lap times and take their real pit stops, after a five-light start
- **Timing tower and chase camera**: live order and gaps from the replay; click a driver to ride behind their car
- **Sound**: start lights, engines with Doppler as cars pass, camera whooshes (Web Audio, no files; toggle in the top bar)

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

The API reads the race files and the model once at startup and serves everything from memory. It has no database and never calls an outside API, so the only thing to keep running is the one Vercel project.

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
  src/App.js            dashboard shell: data loading, HUD, monitor panels (served at /dashboard)
  src/features.js       the seven analytics panels
  src/pitwall/          3D scene: circuit + pit lane builder (world.js), scene (Scene.js), car model, monitor screens
  src/sfx.js            procedural sound effects
  .env.development      API URL for npm start (local backend); production uses /api on the same site
landing/                3D landing page (React + Vite), served at /
vercel.json             one Vercel project, three services (see Deployment)
```

---

## API

All paths below are under `/api` on the live site (e.g. `/api/race-data`) and at the root when running the backend locally.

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
npm start                           # http://localhost:3000/dashboard, API from .env.development

# landing page
cd landing && npm install && npm run dev   # http://localhost:5173
```

`vercel dev` at the repo root runs all three together, routed as in production.

---

## After a race weekend: add the new race

```bash
cd backend
python snapshot.py          # downloads any finished race that's missing (wait ~4h after the flag)
python train_model.py       # optional: retrain the model with the new laps
python test_main.py
cd .. && vercel deploy --prod   # from the repo root; or push, if the project is connected to GitHub
```

`snapshot.py` needs no installs. On python.org's macOS Python, run `Install Certificates.command` once, or HTTPS requests will fail.

---

## ML model

- **Target:** lap time minus the race's baseline (its 5th-percentile lap), so tyre wear patterns carry across tracks
- **Features:** tyre age, tyre age², tyre age × compound, compound, race progress (lap / race length)
- **Training data:** clean racing laps only (within 107% of the baseline, lap 1 excluded). Out-laps, in-laps and safety-car laps would otherwise teach the model that fresh tyres are 20 s slower.
- **Pit stops:** not part of the model. The simulator measures each race's pit-stop loss (in-lap + out-lap minus two typical laps, median over the race) and adds it once per stop.
- Current training size and error: `GET /api/model-info`

---

## Deployment

One Vercel project, `f1-analytics`, deployed from the repo root with `vercel deploy --prod`. The root `vercel.json` defines three [Vercel Services](https://vercel.com/docs/services) (Beta) that build and ship together in one deployment:

| Path | Service | Folder | Framework |
|---|---|---|---|
| `/api/*` | `api` | `backend/` | FastAPI (`/api` prefix stripped before it reaches the app) |
| `/dashboard/*` | `dashboard` | `frontend/` | Create React App (`homepage: /dashboard`) |
| everything else | `landing` | `landing/` | Vite |

Everything is on one domain, so there are no cross-site URLs to keep in sync and the API and pages always deploy at the same version.

---

## Built by
[Daksh](https://github.com/dakee16)

## Landing page

`landing/` holds a scroll-driven 3D landing page (React + Vite, Framer Motion, React Three Fiber). It's deployed as the `landing` service of the same project; see `landing/README.md`.

---

## Credits

Circuit outlines in `frontend/src/pitwall/circuits.json` are converted from [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) (MIT, © Tomislav Bacinger); see `frontend/src/pitwall/CIRCUITS_LICENSE.md`. This is an unofficial fan project and is not associated with Formula 1 companies.
