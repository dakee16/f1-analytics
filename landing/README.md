# F1 Analytics — landing page

Scroll-driven 3D landing page, served at `/` of https://f1-analytics-theta.vercel.app (the dashboard is at `/dashboard`).

Stack: React 19 + Vite, Framer Motion (scroll/sticky choreography), React Three Fiber + drei
(procedural race car, reflective studio floor, Lightformer environment), postprocessing (bloom,
vignette), Lenis smooth scroll, Tailwind v4.

    npm install
    npm run dev            # http://localhost:5173
    npm run build          # dist/ (deployed by the root vercel.json, not on its own)
    npm run build:single   # dist-single/index.html — one self-contained file

## Where things live
- `src/three/Car.jsx` – the car, built from code (lofted bodywork, NACA aerofoils, lathe tyres).
  Exploded-view offsets are in `OFF`; label anchors in `LABELS`.
- `src/three/Scene.jsx` – studio, lights, floor, camera keyframes (`K`) driven by scroll.
- `src/store.js` – shared scroll state (DOM → 3D) and the dashboard link (`/dashboard/`, same site).
- `src/sections/*` – page sections. `src/data.js` – race data (Bahrain 2023, read from the dashboard).
- `src/ui/index.jsx` – shimmer button, spotlight card, tilt card, number ticker, word reveal.

## Swapping in a real car model
Replace `<Car />` in `Scene.jsx` with a GLB via drei's `useGLTF('/car.glb')`. Keep the part groups
(front wing, rear wing, wheels, halo, sidepods, airbox) as separate nodes to keep the exploded view.
