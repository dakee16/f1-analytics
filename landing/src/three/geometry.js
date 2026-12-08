import * as THREE from 'three'

// ---------- tiny math helpers ----------
const catmull = (p0, p1, p2, p3, t) => {
  const t2 = t * t, t3 = t2 * t
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
}
const se = (v, n) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n)

/**
 * Loft a smooth body through superellipse cross-sections placed along Z.
 * section: { z, w, h, y, x?, n? (squareness), flat? (0..1 flattens the underside) }
 */
export function loft(sections, { rings = 64, seg = 40 } = {}) {
  const keys = ['z', 'w', 'h', 'y', 'x', 'n', 'flat']
  const S = sections.map((s) => ({ x: 0, n: 3, flat: 0, ...s }))
  const sample = (u) => {
    const f = u * (S.length - 1)
    const i = Math.min(Math.floor(f), S.length - 2)
    const t = f - i
    const g = (k) => S[Math.max(0, Math.min(S.length - 1, k))]
    const out = {}
    for (const k of keys) out[k] = catmull(g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k], t)
    return out
  }
  const pos = []
  const idx = []
  const ringPts = []
  for (let r = 0; r <= rings; r++) {
    const s = sample(r / rings)
    const pts = []
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const c = Math.cos(a), sn = Math.sin(a)
      let yy = se(sn, s.n) * (s.h / 2)
      if (yy < 0) yy *= 1 - s.flat * 0.55
      const p = [s.x + se(c, s.n) * (s.w / 2), s.y + yy, s.z]
      pts.push(p)
      pos.push(...p)
    }
    ringPts.push(pts)
  }
  for (let r = 0; r < rings; r++) {
    for (let j = 0; j < seg; j++) {
      const a = r * seg + j
      const b = r * seg + ((j + 1) % seg)
      const c = (r + 1) * seg + j
      const d = (r + 1) * seg + ((j + 1) % seg)
      // winding so normals face outward when z decreases along sections
      idx.push(a, c, b, b, c, d)
    }
  }
  // caps (separate verts so the side stays smooth-shaded)
  const cap = (pts, flip) => {
    const base = pos.length / 3
    const cx = pts.reduce((m, p) => m + p[0], 0) / pts.length
    const cy = pts.reduce((m, p) => m + p[1], 0) / pts.length
    pos.push(cx, cy, pts[0][2])
    pts.forEach((p) => pos.push(...p))
    for (let j = 0; j < pts.length; j++) {
      const a = base + 1 + j, b = base + 1 + ((j + 1) % pts.length)
      flip ? idx.push(base, a, b) : idx.push(base, b, a)
    }
  }
  cap(ringPts[0], true)
  cap(ringPts[ringPts.length - 1], false)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Cambered aerofoil extruded across X. Leading edge at z=0, trailing edge at z=-chord. */
export function airfoil(chord, span, { thick = 0.1, camber = -0.06 } = {}) {
  const N = 28
  const up = [], lo = []
  for (let i = 0; i <= N; i++) {
    const x = (1 - Math.cos((i / N) * Math.PI)) / 2
    const yt = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
    const yc = camber * 4 * x * (1 - x)
    up.push([x * chord, (yc + yt) * chord])
    lo.push([x * chord, (yc - yt) * chord])
  }
  const shape = new THREE.Shape()
  shape.moveTo(...up[0])
  for (let i = 1; i < up.length; i++) shape.lineTo(...up[i])
  for (let i = lo.length - 1; i >= 0; i--) shape.lineTo(...lo[i])
  const g = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false, curveSegments: 4 })
  g.rotateY(Math.PI / 2)
  g.translate(-span / 2, 0, 0)
  g.computeVertexNormals()
  return g
}

/** Flat plate in the Y/Z plane (side profile), `thick` along X. pts: [[z, y], ...] */
export function plate(pts, thick = 0.02, bevel = 0.006) {
  const shape = new THREE.Shape()
  shape.moveTo(-pts[0][0], pts[0][1])
  pts.slice(1).forEach(([z, y]) => shape.lineTo(-z, y))
  shape.closePath()
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thick, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6,
  })
  g.rotateY(Math.PI / 2)
  g.translate(-thick / 2, 0, 0)
  return g
}

/** Flat plate in the X/Z plane (plan view), `thick` along Y. pts: [[x, z], ...] */
export function floorPlate(pts, thick = 0.03) {
  const shape = new THREE.Shape()
  shape.moveTo(pts[0][0], -pts[0][1])
  pts.slice(1).forEach(([x, z]) => shape.lineTo(x, -z))
  shape.closePath()
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 2 })
  g.rotateX(-Math.PI / 2)
  return g
}

/** Tyre: lathe of a rounded-rect section, axle along X. */
export function tyre(R, rim, width) {
  const pts = []
  const rr = 0.07 // shoulder radius
  const h = width / 2
  // go around the section: inner bead -> sidewall -> shoulder -> tread -> shoulder -> sidewall
  const add = (r, y) => pts.push(new THREE.Vector2(r, y))
  add(rim, -h * 0.92)
  add(R - rr, -h)
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2)
    add(R - rr + Math.cos(a) * rr, -h + rr + Math.sin(a) * rr)
  }
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2)
    add(R - rr + Math.cos(a) * rr, h - rr + Math.sin(a) * rr)
  }
  add(R - rr, h)
  add(rim, h * 0.92)
  const g = new THREE.LatheGeometry(pts, 72)
  g.rotateZ(Math.PI / 2)
  g.computeVertexNormals()
  return g
}

/** Cylinder rod between two points. Returns {position, quaternion, length}. */
export function rodBetween(a, b) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b)
  const dir = B.clone().sub(A)
  const len = dir.length()
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  return { position: A.add(B).multiplyScalar(0.5).toArray(), quaternion: q, length: len }
}

/** Procedural carbon-fibre weave as a canvas texture. */
export function carbonTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')
  x.fillStyle = '#0c0c0e'
  x.fillRect(0, 0, 128, 128)
  const cell = 16
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const hor = (i + j) % 2 === 0
      const g = hor
        ? x.createLinearGradient(i * cell, j * cell, i * cell, j * cell + cell)
        : x.createLinearGradient(i * cell, j * cell, i * cell + cell, j * cell)
      g.addColorStop(0, '#09090b')
      g.addColorStop(0.5, '#2a2a30')
      g.addColorStop(1, '#09090b')
      x.fillStyle = g
      x.fillRect(i * cell + 1, j * cell + 1, cell - 2, cell - 2)
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(10, 10)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
