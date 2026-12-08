import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Low-poly race car (≈5.6 m long, nose along +z), split into livery-coloured and carbon parts
// so all cars render as two instanced meshes.

const se = (v, n) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n);

function loft(sections, rings = 18, seg = 14) {
  const S = sections.map((s) => ({ x: 0, n: 3, ...s }));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sample = (u) => {
    const f = u * (S.length - 1), i = Math.min(Math.floor(f), S.length - 2), t = f - i;
    const A = S[i], B = S[i + 1], o = {};
    for (const k of ["z", "w", "h", "y", "x", "n"]) o[k] = lerp(A[k], B[k], t * t * (3 - 2 * t));
    return o;
  };
  const pos = [], idx = [];
  for (let r = 0; r <= rings; r++) {
    const s = sample(r / rings);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      pos.push(s.x + se(Math.cos(a), s.n) * (s.w / 2), s.y + se(Math.sin(a), s.n) * (s.h / 2), s.z);
    }
  }
  for (let r = 0; r < rings; r++) for (let j = 0; j < seg; j++) {
    const a = r * seg + j, b = r * seg + ((j + 1) % seg), c = (r + 1) * seg + j, d = (r + 1) * seg + ((j + 1) % seg);
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

const box = (w, h, d, x, y, z, rx = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  return g.translate(x, y, z).toNonIndexed();
};
const wing = (span, chord, x, y, z, aoa) => box(span, 0.035, chord, x, y, z, aoa);
const wheel = (x, z, r, w) => new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2).translate(x, r, z).toNonIndexed();
const clean = (g) => { g.deleteAttribute("uv"); return g; };

export function carGeometries() {
  const chassis = loft([
    { z: 2.72, w: 0.16, h: 0.1, y: 0.2 }, { z: 2.0, w: 0.34, h: 0.24, y: 0.3 }, { z: 1.2, w: 0.52, h: 0.38, y: 0.4 },
    { z: 0.4, w: 0.8, h: 0.46, y: 0.45, n: 3.6 }, { z: -0.4, w: 0.8, h: 0.5, y: 0.46, n: 3.6 },
    { z: -1.3, w: 0.46, h: 0.4, y: 0.44 }, { z: -2.3, w: 0.18, h: 0.18, y: 0.38 },
  ]);
  const pod = (s) => loft([
    { z: 0.9, w: 0.36, h: 0.26, y: 0.42, x: 0.56 * s }, { z: 0.5, w: 0.46, h: 0.34, y: 0.42, x: 0.6 * s },
    { z: -0.4, w: 0.38, h: 0.3, y: 0.36, x: 0.55 * s }, { z: -1.5, w: 0.1, h: 0.1, y: 0.25, x: 0.33 * s },
  ].map((p) => ({ ...p, n: 3.4 })));
  const airbox = loft([
    { z: 0.02, w: 0.26, h: 0.2, y: 0.86 }, { z: -0.4, w: 0.32, h: 0.3, y: 0.8 }, { z: -1.2, w: 0.2, h: 0.18, y: 0.68 },
    { z: -1.95, w: 0.05, h: 0.07, y: 0.52 },
  ]);
  const livery = mergeGeometries([
    chassis, pod(-1), pod(1), airbox,
    box(0.016, 0.26, 0.62, -0.95, 0.17, 2.68), box(0.016, 0.26, 0.62, 0.95, 0.17, 2.68), // front endplates
    box(0.02, 0.56, 0.66, -0.52, 0.74, -2.3), box(0.02, 0.56, 0.66, 0.52, 0.74, -2.3), // rear endplates
    wing(1.02, 0.22, 0, 0.98, -2.42, 0.5), // rear flap
  ].map(clean));
  const halo = new THREE.TorusGeometry(0.3, 0.032, 8, 24, Math.PI).rotateX(Math.PI / 2).translate(0, 0.9, 0.12).toNonIndexed();
  const carbon = mergeGeometries([
    wheel(-0.82, 1.72, 0.36, 0.36), wheel(0.82, 1.72, 0.36, 0.36), wheel(-0.8, -1.88, 0.37, 0.42), wheel(0.8, -1.88, 0.37, 0.42),
    wing(1.9, 0.3, 0, 0.08, 2.78, -0.05), wing(1.84, 0.2, 0, 0.13, 2.6, -0.25), wing(1.76, 0.15, 0, 0.18, 2.48, -0.45),
    wing(1.02, 0.34, 0, 0.86, -2.15, -0.1), wing(0.84, 0.18, 0, 0.44, -2.32, -0.17),
    box(1.6, 0.03, 3.5, 0, 0.05, -0.2), box(0.03, 0.42, 0.25, 0, 0.62, -2.15),
    halo, new THREE.SphereGeometry(0.12, 12, 8).translate(0, 0.8, 0.2).toNonIndexed(),
  ].map(clean));
  return { livery, carbon };
}
