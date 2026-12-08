import * as THREE from "three";
import CIRCUITS from "./circuits.json"; // outlines from bacinger/f1-circuits (MIT), converted to metres

// Grand Prix name → circuit outline. The Spanish GP moves to Madrid from 2026.
const GP_TO_CIRCUIT = {
  "Bahrain Grand Prix": "bh-2002", "Saudi Arabian Grand Prix": "sa-2021", "Australian Grand Prix": "au-1953",
  "Azerbaijan Grand Prix": "az-2016", "Miami Grand Prix": "us-2022", "Emilia Romagna Grand Prix": "it-1953",
  "Monaco Grand Prix": "mc-1929", "Spanish Grand Prix": "es-1991", "Barcelona Grand Prix": "es-1991",
  "Canadian Grand Prix": "ca-1978", "Austrian Grand Prix": "at-1969", "British Grand Prix": "gb-1948",
  "Hungarian Grand Prix": "hu-1986", "Belgian Grand Prix": "be-1925", "Dutch Grand Prix": "nl-1948",
  "Italian Grand Prix": "it-1922", "Singapore Grand Prix": "sg-2008", "Japanese Grand Prix": "jp-1962",
  "Qatar Grand Prix": "qa-2004", "United States Grand Prix": "us-2012", "Mexico City Grand Prix": "mx-1962",
  "São Paulo Grand Prix": "br-1940", "Las Vegas Grand Prix": "us-2023", "Abu Dhabi Grand Prix": "ae-2009",
  "Chinese Grand Prix": "cn-2004", "Madrid Grand Prix": "es-2026",
};
export function circuitIdFor(gp, year) {
  if (gp === "Spanish Grand Prix" && Number(year) >= 2026) return "es-2026";
  return GP_TO_CIRCUIT[gp] ?? null;
}

// A made-up loop for races without an outline
const FALLBACK = [[0, 0], [60, 0], [120, 0], [165, -8], [190, -40], [195, -90], [170, -130], [120, -140], [80, -122],
  [40, -140], [10, -185], [-50, -205], [-120, -200], [-175, -170], [-205, -120], [-200, -60], [-175, -18], [-130, 0], [-60, 0]];

export const TRACK_W = 13;
export const TEAMS = ["#e10600", "#00d2be", "#ff8700", "#0600ef", "#005aff", "#2293d1", "#b6babd", "#006f62", "#f596c8", "#358c75"];
const PIT_OFF = 25; // track centre → pit lane centre (m)
const RED = new THREE.Color("#d10f0f"), WHITE = new THREE.Color("#e8e8e8");
const UP = new THREE.Vector3(0, 1, 0);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Everything that depends on the circuit: centre line, ribbons, pit lane, garages, stands, camera anchors. */
export function makeCircuit(id) {
  const src = (id && CIRCUITS[id]) || null;
  const raw = src ? src.pts : FALLBACK;
  const curve = new THREE.CatmullRomCurve3(raw.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, "centripetal");
  const length = curve.getLength();
  const N = Math.max(600, Math.round(length / 3));
  const step = length / N;
  const pts = curve.getSpacedPoints(N);
  const frames = pts.slice(0, N).map((p, i) => {
    const t = pts[(i + 1) % N].clone().sub(pts[(i - 1 + N) % N]).normalize();
    return { p, t, left: new THREE.Vector3(-t.z, 0, t.x) };
  });
  const sOf = (i) => (i <= N / 2 ? i * step : (i - N) * step); // signed distance from the start line
  const iOf = (s) => ((Math.round(s / step) % N) + N) % N;
  const at = (s, lat) => { const f = frames[iOf(s)]; return f.p.clone().addScaledVector(f.left, lat); };

  // spatial hash of the centre line, to keep pit buildings off other parts of the circuit
  const CELL = 40, grid = new Map();
  frames.forEach((f, i) => {
    const k = `${Math.floor(f.p.x / CELL)},${Math.floor(f.p.z / CELL)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });
  const clash = (q, r, sHere, win = 120) => {
    const cx = Math.floor(q.x / CELL), cz = Math.floor(q.z / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      for (const i of grid.get(`${cx + dx},${cz + dz}`) || []) {
        let ds = Math.abs(sOf(i) - sHere); ds = Math.min(ds, length - ds);
        if (ds > win && frames[i].p.distanceToSquared(q) < r * r) return true;
      }
    }
    return false;
  };

  // ── pit lane: leaves the track before the line, runs parallel, rejoins after turn 1 ──
  const sideScore = (side, E, X) => {
    let bad = 0;
    for (let s = -E; s <= X; s += 6) {
      const w = sstep(-E, -E + 110, s) * (1 - sstep(X - 110, X, s));
      if (clash(at(s, side * PIT_OFF * w), 14, s)) bad++;
      if (w > 0.95 && clash(at(s, side * 46), 18, s)) bad++;
    }
    return bad;
  };
  let E = Math.min(420, length * 0.12), X = Math.min(320, length * 0.09), side = 1;
  for (let tries = 0; tries < 6; tries++) {
    const r = sideScore(1, E, X), l = sideScore(-1, E, X);
    side = r <= l ? 1 : -1;
    if (Math.min(r, l) === 0) break;
    E *= 0.8; X *= 0.8;
  }
  const pitWeight = (s) => sstep(-E, -E + 110, s) * (1 - sstep(X - 110, X, s));
  const pitLateral = (s) => side * PIT_OFF * pitWeight(s);

  // compound frame at signed distance s: x̂ along the track, ẑ towards the pits (always right-handed)
  const basisAt = (s, lat = 0) => {
    const f = frames[iOf(s)];
    const x = f.t.clone().multiplyScalar(side), z = f.left.clone().multiplyScalar(side);
    return new THREE.Matrix4().makeBasis(x, UP, z).setPosition(f.p.clone().addScaledVector(f.left, lat));
  };

  // ── ribbons ──
  const curv = frames.map(({ t }, i) => Math.acos(THREE.MathUtils.clamp(t.dot(frames[(i + 6) % N].t), -1, 1)));
  const turn = frames.map(({ t }, i) => Math.sign(t.x * frames[(i + 6) % N].t.z - t.z * frames[(i + 6) % N].t.x));
  const thr = 0.09 * (step * 6) / 23;
  const corner = (i) => { for (let k = -10; k <= 10; k += 5) if (curv[(i + k + N) % N] > thr) return true; return false; };
  const inPitZone = (i) => { const s = sOf(i); return s > -E && s < X && pitWeight(s) > 0.02; };

  function ribbon(lo, hi, y, { filter, colorAt, centre } = {}) {
    const pos = [], col = [], idx = [];
    let prev = false;
    frames.forEach(({ p, left }, i) => {
      if (filter && !filter(i)) { prev = false; return; }
      const c = centre ? centre(i) : 0;
      const L = typeof lo === "function" ? lo(i) : lo, H = typeof hi === "function" ? hi(i) : hi;
      const base = pos.length / 3;
      const A = p.clone().addScaledVector(left, c + L), B = p.clone().addScaledVector(left, c + H);
      pos.push(A.x, y, A.z, B.x, y, B.z);
      if (colorAt) { const k = colorAt(i); col.push(k.r, k.g, k.b, k.r, k.g, k.b); }
      if (prev) idx.push(base - 2, base - 1, base, base - 1, base + 1, base);
      prev = true;
    });
    if (!filter) { const n = pos.length / 3; idx.push(n - 2, n - 1, 0, n - 1, 1, 0); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    if (colorAt) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  function wall(lat, height, filter) { // vertical ribbon
    const pos = [], idx = [];
    let prev = false;
    frames.forEach(({ p, left }, i) => {
      if (!filter(i)) { prev = false; return; }
      const l = typeof lat === "function" ? lat(i) : lat;
      const A = p.clone().addScaledVector(left, l);
      const base = pos.length / 3;
      pos.push(A.x, 0, A.z, A.x, height, A.z);
      if (prev) idx.push(base - 2, base - 1, base, base - 1, base + 1, base);
      prev = true;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const h = TRACK_W / 2;
  const stripes = (i) => (Math.floor((i * step) / 3) % 2 ? RED : WHITE);
  const pitSection = (i) => { const s = sOf(i); return s > -E && s < X; };
  const fullPit = (i) => pitWeight(sOf(i)) > 0.97;
  // outside of a corner: a left turn throws you right
  const outside = (i, s) => corner(i) && turn[i] === s;
  const geometry = {
    asphalt: ribbon(-h, h, 0.02),
    lines: [ribbon(h - 0.5, h - 0.25, 0.03), ribbon(-h + 0.25, -h + 0.5, 0.03)],
    kerbs: [ribbon(h, h + 1.3, 0.035, { filter: corner, colorAt: stripes }), ribbon(-h - 1.3, -h, 0.035, { filter: corner, colorAt: stripes })],
    runoff: ribbon(-h - 4.5, h + 4.5, 0.01),
    gravel: [
      ribbon(h + 4.5, h + 22, 0.012, { filter: (i) => outside(i, -1) && !inPitZone(i) }),
      ribbon(-h - 22, -h - 4.5, 0.012, { filter: (i) => outside(i, 1) && !inPitZone(i) }),
    ],
    barriers: [
      wall(h + 24, 1.1, (i) => !(side > 0 && inPitZone(i))),
      wall(-h - 24, 1.1, (i) => !(side < 0 && inPitZone(i))),
    ],
    pitLane: ribbon(-6, 6, 0.025, { filter: pitSection, centre: (i) => pitLateral(sOf(i)) }),
    pitLines: [
      ribbon(-6.2, -5.9, 0.033, { filter: pitSection, centre: (i) => pitLateral(sOf(i)) }),
      ribbon(5.9, 6.2, 0.033, { filter: pitSection, centre: (i) => pitLateral(sOf(i)) }),
      ribbon(-0.12, 0.12, 0.033, { filter: fullPit, centre: (i) => pitLateral(sOf(i)) }), // fast lane / working lane
    ],
    pitApron: ribbon(side > 0 ? -1 : -6, side > 0 ? 6 : 1, 0.022, { filter: fullPit, centre: (i) => pitLateral(sOf(i)) + side * 8 }),
    pitWall: wall(side * 13, 1.1, fullPit),
    pitFence: wall(side * 13, 4, fullPit),
  };

  // ── garages and team stands along the full-width part of the pit lane ──
  const a0 = -E + 130, a1 = X - 130;
  const span = Math.max(80, a1 - a0);
  const teams = TEAMS.length;
  const width = Math.min(26, span / teams);
  const garages = TEAMS.map((color, k) => {
    const s = a0 + (k + 0.5) * (span / teams);
    return { color, s, width, matrix: basisAt(s) };
  });
  // the team whose stand sits nearest the start line is ours
  const hero = garages.reduce((b, g, k) => (Math.abs(g.s) < Math.abs(garages[b].s) ? k : b), 0);
  const stands = garages.map((g, k) => ({ color: g.color, matrix: basisAt(g.s), hero: k === hero }));
  const heroM = stands[hero].matrix;
  const W = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(heroM);
  const heroRot = new THREE.Matrix4().extractRotation(heroM);

  // grandstand opposite the pits at the start line, only if the ground is free
  const standM = basisAt(0);
  let standFree = true;
  for (let x = -100; x <= 100 && standFree; x += 10) for (let z = -46; z <= -14; z += 8) {
    if (clash(new THREE.Vector3(x, 0, z).applyMatrix4(standM), 9, 0, -1)) { standFree = false; break; }
  }

  // floodlight towers outside each corner, clear of the pit buildings
  const lights = [];
  const every = Math.max(1, Math.round(110 / step));
  for (let i = 0; i < N; i += every) {
    const s = sOf(i);
    if (s > -E - 40 && s < X + 40) continue;
    lights.push(frames[i].p.clone().addScaledVector(frames[i].left, turn[i] >= 0 ? -30 : 30));
  }

  // ── speed profile: corner speed from radius, then acceleration / braking limits; a lap's time maps to distance ──
  const K = Math.max(2, Math.round(12 / step));
  const radius = frames.map(({ t }, i) => {
    const a = Math.acos(THREE.MathUtils.clamp(frames[(i - K + N) % N].t.dot(frames[(i + K) % N].t), -1, 1));
    return (2 * K * step) / Math.max(a, 1e-4);
  });
  let v = radius.map((r) => THREE.MathUtils.clamp(Math.sqrt(36 * r), 16, 91)); // ~3.7 g, 58–330 km/h
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i <= N; i++) { const a = Math.max(2, 13 * (1 - v[(i - 1) % N] / 95)); v[i % N] = Math.min(v[i % N], Math.sqrt(v[(i - 1) % N] ** 2 + 2 * a * step)); }
    for (let i = N - 1; i >= -N; i--) { const j = ((i % N) + N) % N, k = (j + 1) % N; v[j] = Math.min(v[j], Math.sqrt(v[k] ** 2 + 2 * 40 * step)); }
  }
  const tc = new Float32Array(N + 1);
  for (let i = 0; i < N; i++) tc[i + 1] = tc[i] + step / v[i];
  for (let i = 0; i <= N; i++) tc[i] /= tc[N];
  /** Fraction of a lap's time → fraction of its distance. */
  const distFrac = (f) => {
    let lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tc[m] <= f) lo = m; else hi = m; }
    return (lo + (f - tc[lo]) / Math.max(tc[hi] - tc[lo], 1e-9)) / N;
  };

  const box = new THREE.Box3().setFromPoints(frames.map((f) => f.p));
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());

  // ── the engineer's stand (local to the hero team's stand) ──
  const desk = new THREE.Vector3(0, 3.05, 17.3);
  const monitors = [
    { a: -30, row: 0 }, { a: -10, row: 0 }, { a: 10, row: 0 }, { a: 30, row: 0 },
    { a: -20, row: 1 }, { a: 0, row: 1 }, { a: 20, row: 1 },
  ].map(({ a: deg, row }) => {
    const r = row === 0 ? 1.3 : 1.18;
    const rad = THREE.MathUtils.degToRad(deg);
    const pos = new THREE.Vector3(desk.x + Math.sin(rad) * r, row === 0 ? 2.79 : 2.475, desk.z - Math.cos(rad) * r);
    const normal = new THREE.Vector3(-Math.sin(rad), 0.12, Math.cos(rad)).normalize();
    return { local: { pos, rotY: -rad, tilt: row === 0 ? -0.06 : -0.2 }, pos: pos.clone().applyMatrix4(heroM), normal: normal.applyMatrix4(heroRot).normalize() };
  });

  return {
    id, name: src?.name ?? "Illustrative circuit", real: !!src, curve, length, frames, geometry, lights, distFrac,
    side, pitLateral, pitEntry: E, pitExit: X, garages, stands, heroMatrix: heroM, standMatrix: standM, standFree,
    center, size, desk, monitors,
    eye: W(0, 3.42, 17.75), povTarget: W(0, 2.2, 8),
    divePath: [W(110, 230, 170), W(85, 52, 95), W(30, 10, 40)],
  };
}

/**
 * Position + heading on the circuit for a lap progress, lateral offset and optional pit-lane routing.
 * `pit` is −1 (on the in-lap, heading for the pits), +1 (on the out-lap) or 0.
 */
const _p = new THREE.Vector3(), _t = new THREE.Vector3();
export function placeOnTrack(c, u, lateral, target, pit = 0) {
  const uu = ((u % 1) + 1) % 1;
  let lat = lateral;
  if (pit) {
    const s = uu > 0.5 ? (uu - 1) * c.length : uu * c.length;
    const inLane = (pit < 0 && s < 0 && s > -c.pitEntry) || (pit > 0 && s >= 0 && s < c.pitExit);
    if (inLane) lat = c.pitLateral(s) + lateral * 0.15;
  }
  c.curve.getPointAt(uu, _p);
  c.curve.getTangentAt(uu, _t);
  target.position.set(_p.x - _t.z * lat, 0, _p.z + _t.x * lat);
  target.rotation.set(0, Math.atan2(_t.x, _t.z), 0);
}

export const SCREEN_W = 0.42, SCREEN_H = 0.2625;
