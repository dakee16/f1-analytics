import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ContactShadows } from '@react-three/drei'
import { loft, airfoil, plate, floorPlate, tyre, rodBetween, carbonTexture } from './geometry'
import { scene } from '../store'

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/* ---------------- materials ---------------- */
function useMaterials() {
  return useMemo(() => {
    const weave = carbonTexture()
    return {
      paint: new THREE.MeshPhysicalMaterial({
        color: '#b0000d', metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06,
      }),
      pearl: new THREE.MeshPhysicalMaterial({
        color: '#e9e9ec', metalness: 0.2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08,
      }),
      carbon: new THREE.MeshPhysicalMaterial({
        color: '#9a9aa2', map: weave, metalness: 0.15, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.25,
      }),
      matte: new THREE.MeshStandardMaterial({ color: '#0d0d10', metalness: 0.2, roughness: 0.75 }),
      rubber: new THREE.MeshPhysicalMaterial({ color: '#141416', roughness: 0.88, metalness: 0, sheen: 0.4, sheenColor: '#333' }),
      rimCover: new THREE.MeshPhysicalMaterial({ color: '#1c1d21', metalness: 0.9, roughness: 0.28, clearcoat: 0.6 }),
      chrome: new THREE.MeshStandardMaterial({ color: '#d9dbe0', metalness: 1, roughness: 0.12 }),
      soft: new THREE.MeshStandardMaterial({ color: '#ff2a2a', roughness: 0.5, emissive: '#5a0000', emissiveIntensity: 0.6 }),
      visor: new THREE.MeshPhysicalMaterial({ color: '#08080a', metalness: 1, roughness: 0.05, clearcoat: 1 }),
      void: new THREE.MeshBasicMaterial({ color: '#020202' }),
      rainLight: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1a1a').multiplyScalar(6), toneMapped: false, fog: false }),
    }
  }, [])
}

/* ---------------- geometry (built once) ---------------- */
function useGeometry() {
  return useMemo(() => {
    const chassis = loft([
      { z: 2.72, w: 0.15, h: 0.09, y: 0.2, n: 2.6, flat: 0.6 },
      { z: 2.35, w: 0.25, h: 0.16, y: 0.24, n: 2.8, flat: 0.6 },
      { z: 1.85, w: 0.36, h: 0.25, y: 0.31, n: 3, flat: 0.6 },
      { z: 1.3, w: 0.5, h: 0.36, y: 0.39, n: 3.2, flat: 0.7 },
      { z: 0.85, w: 0.64, h: 0.42, y: 0.44, n: 3.4, flat: 0.8 },
      { z: 0.35, w: 0.8, h: 0.46, y: 0.45, n: 3.6, flat: 0.8 },
      { z: -0.05, w: 0.86, h: 0.48, y: 0.45, n: 3.6, flat: 0.8 },
      { z: -0.5, w: 0.78, h: 0.5, y: 0.46, n: 3.4, flat: 0.8 },
      { z: -1.0, w: 0.6, h: 0.46, y: 0.46, n: 3.2, flat: 0.8 },
      { z: -1.5, w: 0.42, h: 0.38, y: 0.43, n: 3, flat: 0.8 },
      { z: -1.95, w: 0.28, h: 0.28, y: 0.4, n: 2.8, flat: 0.8 },
      { z: -2.3, w: 0.18, h: 0.18, y: 0.38, n: 2.6, flat: 0.8 },
    ])
    const airbox = loft([
      { z: 0.02, w: 0.26, h: 0.2, y: 0.86, n: 2.6 },
      { z: -0.12, w: 0.3, h: 0.3, y: 0.84, n: 2.8 },
      { z: -0.5, w: 0.32, h: 0.3, y: 0.8, n: 3 },
      { z: -0.95, w: 0.24, h: 0.24, y: 0.73, n: 3 },
      { z: -1.45, w: 0.14, h: 0.16, y: 0.62, n: 2.8 },
      { z: -1.95, w: 0.05, h: 0.07, y: 0.52, n: 2.4 },
    ])
    const pod = (s) =>
      loft(
        [
          { z: 0.9, w: 0.36, h: 0.26, y: 0.42, x: 0.56 },
          { z: 0.68, w: 0.46, h: 0.34, y: 0.42, x: 0.6 },
          { z: 0.2, w: 0.46, h: 0.36, y: 0.4, x: 0.6 },
          { z: -0.4, w: 0.38, h: 0.3, y: 0.36, x: 0.55 },
          { z: -1.0, w: 0.24, h: 0.2, y: 0.3, x: 0.45 },
          { z: -1.5, w: 0.1, h: 0.1, y: 0.25, x: 0.33 },
        ].map((p) => ({ ...p, x: p.x * s, n: 3.4, flat: 0.9 })),
      )
    const floor = floorPlate(
      [
        [-0.42, 1.45], [-0.62, 1.1], [-0.82, 0.9], [-0.84, -0.6], [-0.74, -1.5], [-0.62, -2.1], [-0.3, -2.32],
        [0.3, -2.32], [0.62, -2.1], [0.74, -1.5], [0.84, -0.6], [0.82, 0.9], [0.62, 1.1], [0.42, 1.45],
      ],
      0.035,
    )
    const fwEnd = plate([[3.0, 0.03], [2.99, 0.14], [2.86, 0.24], [2.6, 0.27], [2.42, 0.22], [2.4, 0.03]], 0.016)
    const rwEnd = plate(
      [[-1.92, 0.5], [-1.88, 0.86], [-1.98, 1.04], [-2.55, 1.04], [-2.62, 0.9], [-2.56, 0.6], [-2.3, 0.46]],
      0.02,
    )
    const pylon = plate([[-2.0, 0.42], [-2.08, 0.86], [-2.2, 0.86], [-2.3, 0.42]], 0.03)
    const fin = plate([[-0.5, 0.86], [-1.9, 0.56], [-1.9, 0.7], [-1.2, 0.86], [-0.55, 0.96]], 0.012, 0.003)
    const diffuser = plate([[-1.9, 0.04], [-2.42, 0.25], [-2.42, 0.3], [-1.9, 0.08]], 0.012, 0.003)

    const halo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.3, 0.66, -0.1),
        new THREE.Vector3(-0.31, 0.84, 0.18),
        new THREE.Vector3(-0.22, 0.92, 0.5),
        new THREE.Vector3(0, 0.93, 0.66),
        new THREE.Vector3(0.22, 0.92, 0.5),
        new THREE.Vector3(0.31, 0.84, 0.18),
        new THREE.Vector3(0.3, 0.66, -0.1),
      ]),
      80, 0.034, 12, false,
    )
    const haloPost = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.93, 0.66), new THREE.Vector3(0, 0.82, 0.86), new THREE.Vector3(0, 0.66, 0.96),
      ]),
      20, 0.03, 10, false,
    )
    return {
      chassis, airbox, podL: pod(-1), podR: pod(1), floor, fwEnd, rwEnd, pylon, fin, diffuser, halo, haloPost,
      fw: [
        airfoil(0.3, 1.9, { thick: 0.09 }),
        airfoil(0.2, 1.86, { thick: 0.08 }),
        airfoil(0.16, 1.8, { thick: 0.08 }),
        airfoil(0.13, 1.74, { thick: 0.08 }),
      ],
      rwMain: airfoil(0.36, 1.02, { thick: 0.12, camber: -0.08 }),
      rwFlap: airfoil(0.22, 1.02, { thick: 0.09, camber: -0.07 }),
      beam: airfoil(0.18, 0.84, { thick: 0.1 }),
      tyreF: tyre(0.36, 0.225, 0.36),
      tyreR: tyre(0.37, 0.225, 0.42),
      cover: new THREE.CylinderGeometry(0.205, 0.215, 0.02, 64).rotateZ(Math.PI / 2),
      lip: new THREE.TorusGeometry(0.222, 0.012, 10, 72).rotateY(Math.PI / 2),
      band: new THREE.TorusGeometry(0.29, 0.007, 8, 96).rotateY(Math.PI / 2),
    }
  }, [])
}

/* ---------------- parts ---------------- */
function Wheel({ g, m, front, side, label }) {
  const spin = useRef()
  useFrame((_, dt) => {
    const v = scene.velocity * 0.004 + Math.max(0, scene.finale - 0.5) * 140
    if (spin.current) spin.current.rotation.x += v * dt
  })
  const w = front ? 0.36 : 0.42
  return (
    <group>
      <group ref={spin}>
        <mesh geometry={front ? g.tyreF : g.tyreR} material={m.rubber} castShadow />
        {/* outer & inner wheel covers */}
        <mesh geometry={g.cover} material={m.rimCover} position={[side * (w / 2 - 0.035), 0, 0]} />
        <mesh geometry={g.lip} material={m.chrome} position={[side * (w / 2 - 0.03), 0, 0]} />
        {/* compound band on the sidewall (soft = red) */}
        <mesh geometry={g.band} material={m.soft} position={[side * (w / 2 + 0.002), 0, 0]} />
        <mesh position={[side * (w / 2 - 0.02), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={m.matte}>
          <cylinderGeometry args={[0.04, 0.04, 0.03, 20]} />
        </mesh>
      </group>
      {label}
    </group>
  )
}

function Rods({ list, material }) {
  const rods = useMemo(() => list.map(([a, b, r = 0.016]) => ({ ...rodBetween(a, b), r })), [list])
  return rods.map((r, i) => (
    <mesh key={i} position={r.position} quaternion={r.quaternion} material={material} scale={[1, 1, 0.45]}>
      <cylinderGeometry args={[r.r, r.r, r.length, 8]} />
    </mesh>
  ))
}

// Labels are plain DOM (see <PartLabels/>); here we only project their 3D anchors to screen space.
export const LABELS = [
  { id: 'tyres', title: 'Tyres', sub: 'Tire strategy' },
  { id: 'aero', title: 'Aero', sub: 'Lap time comparison' },
  { id: 'pu', title: 'Power unit', sub: 'AI lap time predictor' },
  { id: 'driver', title: 'Driver', sub: 'Driver lap detail' },
  { id: 'rear', title: 'Rear wing', sub: 'Race position' },
  { id: 'pits', title: 'Pit stops', sub: 'Strategy simulator' },
]
const anchors = {}
const _v = new THREE.Vector3()
function Label({ id, position }) {
  return <object3D position={position} ref={(o) => (anchors[id] = o)} />
}
function useLabelProjection() {
  useFrame(({ camera, size }) => {
    const e = smooth(0.2, 0.36, scene.anatomy) * (1 - smooth(0.7, 0.78, scene.anatomy))
    for (const { id } of LABELS) {
      const o = anchors[id]
      const el = typeof document !== 'undefined' && document.getElementById('lbl-' + id)
      if (!o || !el) continue
      o.getWorldPosition(_v).project(camera)
      const x = (_v.x * 0.5 + 0.5) * size.width
      const y = (-_v.y * 0.5 + 0.5) * size.height
      const vis = _v.z < 1 ? e : 0
      el.style.opacity = vis
      el.style.transform = `translate3d(${x}px, ${y + (1 - e) * 12}px, 0)`
    }
  })
}

const SUSPENSION = (m) => (
  <Rods
        material={m.carbon}
        list={[
          [[0.18, 0.46, 1.5], [0.72, 0.5, 1.72]], [[0.18, 0.46, 1.95], [0.72, 0.5, 1.72]],
          [[0.14, 0.24, 1.45], [0.74, 0.2, 1.72]], [[0.14, 0.24, 2.0], [0.74, 0.2, 1.72]],
          [[-0.18, 0.46, 1.5], [-0.72, 0.5, 1.72]], [[-0.18, 0.46, 1.95], [-0.72, 0.5, 1.72]],
          [[-0.14, 0.24, 1.45], [-0.74, 0.2, 1.72]], [[-0.14, 0.24, 2.0], [-0.74, 0.2, 1.72]],
          [[0.13, 0.42, -1.65], [0.68, 0.52, -1.88]], [[0.13, 0.42, -2.1], [0.68, 0.52, -1.88]],
          [[0.12, 0.22, -1.6], [0.7, 0.2, -1.88]], [[0.12, 0.22, -2.15], [0.7, 0.2, -1.88]],
          [[-0.13, 0.42, -1.65], [-0.68, 0.52, -1.88]], [[-0.13, 0.42, -2.1], [-0.68, 0.52, -1.88]],
          [[-0.12, 0.22, -1.6], [-0.7, 0.2, -1.88]], [[-0.12, 0.22, -2.15], [-0.7, 0.2, -1.88]],
        ]}
      />
)

/* explode offsets per part */
const L = 0.75 // everything lifts off the floor plate
const OFF = {
  body: [0, L, 0],
  frontWing: [0, L + 0.2, 1.6],
  rearWing: [0, L + 0.9, -1.4],
  airbox: [0, L + 1.0, -0.9],
  halo: [0, L + 1.45, 0.9],
  podL: [-1.05, L + 0.2, 0.1],
  podR: [1.05, L + 0.2, 0.1],
  floor: [0, 0, 0],
  wFL: [-1.1, L * 0.6, 0.5],
  wFR: [1.1, L * 0.6, 0.5],
  wRL: [-1.1, L * 0.6, -0.5],
  wRR: [1.1, L * 0.6, -0.5],
}

export default function Car({ labels = true }) {
  const m = useMaterials()
  const g = useGeometry()
  const parts = useRef({})
  const root = useRef()
  const reg = (k) => (el) => (parts.current[k] = el)
  useLabelProjection()

  useFrame((state, dt) => {
    // exploded view during the anatomy chapter
    const e = smooth(0.12, 0.38, scene.anatomy) * (1 - smooth(0.74, 0.92, scene.anatomy))
    for (const [k, o] of Object.entries(OFF)) {
      const p = parts.current[k]
      if (!p) continue
      const tx = o[0] * e, ty = o[1] * e, tz = o[2] * e
      p.position.x = THREE.MathUtils.damp(p.position.x, tx, 6, dt)
      p.position.y = THREE.MathUtils.damp(p.position.y, ty, 6, dt)
      p.position.z = THREE.MathUtils.damp(p.position.z, tz, 6, dt)
    }
    // launch in the finale
    if (root.current) {
      const f = smooth(0.55, 1, scene.finale)
      root.current.position.z = THREE.MathUtils.damp(root.current.position.z, f * f * 70, 8, dt)
      // slight squat under acceleration + idle shimmer
      root.current.rotation.x = THREE.MathUtils.damp(root.current.rotation.x, -smooth(0.45, 0.6, scene.finale) * 0.012, 4, dt)
      root.current.position.y = Math.sin(state.clock.elapsedTime * 38) * 0.0012 * (scene.finale > 0.45 ? 1 : 0)
    }
  })

  const wheel = (key, pos, front, side, label) => (
    <group ref={reg(key)} key={key}>
      <group position={pos}>
        <Wheel g={g} m={m} front={front} side={side} label={label} />
      </group>
    </group>
  )

  return (
    <group ref={root}>
      <ContactShadows position={[0, 0.003, 0]} scale={12} blur={2.4} far={2.5} opacity={0.85} resolution={512} frames={Infinity} />
      {/* monocoque + nose + driver + suspension */}
      <group ref={reg('body')}>
      <mesh geometry={g.chassis} material={m.paint} castShadow />
      {/* cockpit opening + driver */}
      <mesh position={[0, 0.66, 0.42]} scale={[0.25, 0.06, 0.42]} material={m.void}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
      <group position={[0, 0.76, 0.2]}>
        <mesh material={m.pearl}>
          <sphereGeometry args={[0.125, 32, 24]} />
        </mesh>
        <mesh position={[0, 0.01, 0.045]} scale={[1.02, 0.42, 0.9]} material={m.visor}>
          <sphereGeometry args={[0.12, 32, 16]} />
        </mesh>
      </group>
      {/* number panel on nose */}
      <mesh position={[0, 0.355, 1.6]} rotation={[-0.2, 0, 0]} material={m.pearl}>
        <boxGeometry args={[0.2, 0.004, 0.32]} />
      </mesh>
      {SUSPENSION(m)}
      </group>

      {/* floor + diffuser */}
      <group ref={reg('floor')}>
        <mesh geometry={g.floor} material={m.matte} position={[0, 0.045, 0]} castShadow />
        {[-0.5, -0.25, 0, 0.25, 0.5].map((x) => (
          <mesh key={x} geometry={g.diffuser} material={m.carbon} position={[x, 0, 0]} />
        ))}
        <mesh position={[0, 0.27, -2.42]} material={m.rainLight}>
          <boxGeometry args={[0.12, 0.06, 0.01]} />
        </mesh>
      </group>

      {/* sidepods with inlets, mirrors */}
      {[
        ['podL', g.podL, -1],
        ['podR', g.podR, 1],
      ].map(([k, geo, s]) => (
        <group ref={reg(k)} key={k}>
          <mesh geometry={geo} material={m.paint} castShadow />
          <mesh position={[0.57 * s, 0.43, 0.905]} scale={[0.15, 0.095, 0.01]} material={m.void}>
            <sphereGeometry args={[1, 24, 12]} />
          </mesh>
          {/* pinstripe */}
          <mesh position={[0.6 * s + 0.232 * s, 0.4, 0.05]} material={m.pearl}>
            <boxGeometry args={[0.004, 0.025, 0.9]} />
          </mesh>
          <Rods list={[[[0.42 * s, 0.6, 0.55], [0.7 * s, 0.72, 0.62], 0.012]]} material={m.carbon} />
          <mesh position={[0.74 * s, 0.73, 0.62]} material={m.paint}>
            <boxGeometry args={[0.15, 0.065, 0.045]} />
          </mesh>
        </group>
      ))}

      {/* airbox / power unit cover + shark fin */}
      <group ref={reg('airbox')}>
        <mesh geometry={g.airbox} material={m.paint} castShadow />
        <mesh position={[0, 0.87, 0.025]} scale={[0.09, 0.075, 0.01]} material={m.void}>
          <sphereGeometry args={[1, 24, 12]} />
        </mesh>
        <mesh geometry={g.fin} material={m.pearl} />
        {labels && <Label id="pu" position={[0.2, 1.0, -0.9]} />}
      </group>

      {/* halo */}
      <group ref={reg('halo')}>
        <mesh geometry={g.halo} material={m.matte} castShadow />
        <mesh geometry={g.haloPost} material={m.matte} />
        {labels && <Label id="driver" position={[-0.32, 0.95, 0.4]} />}
      </group>

      {/* front wing */}
      <group ref={reg('frontWing')}>
        {[
          [0.07, 2.92, 3],
          [0.11, 2.7, 12],
          [0.155, 2.56, 22],
          [0.2, 2.45, 32],
        ].map(([y, z, aoa], i) => (
          <mesh key={i} geometry={g.fw[i]} material={i === 0 ? m.carbon : m.paint} position={[0, y, z]} rotation={[THREE.MathUtils.degToRad(aoa), 0, 0]} castShadow />
        ))}
        {[-0.95, 0.95].map((x) => (
          <mesh key={x} geometry={g.fwEnd} material={m.carbon} position={[x, 0, 0]} />
        ))}
        <Rods list={[[[-0.08, 0.2, 2.62], [-0.12, 0.08, 2.8], 0.02], [[0.08, 0.2, 2.62], [0.12, 0.08, 2.8], 0.02]]} material={m.carbon} />
        {labels && <Label id="aero" position={[0.6, 0.45, 2.75]} />}
      </group>

      {/* rear wing */}
      <group ref={reg('rearWing')}>
        <mesh geometry={g.rwMain} material={m.carbon} position={[0, 0.86, -2.0]} rotation={[THREE.MathUtils.degToRad(6), 0, 0]} castShadow />
        <mesh geometry={g.rwFlap} material={m.paint} position={[0, 0.97, -2.33]} rotation={[THREE.MathUtils.degToRad(28), 0, 0]} castShadow />
        <mesh geometry={g.beam} material={m.carbon} position={[0, 0.44, -2.32]} rotation={[THREE.MathUtils.degToRad(10), 0, 0]} />
        {[-0.52, 0.52].map((x) => (
          <mesh key={x} geometry={g.rwEnd} material={m.paint} position={[x, 0, 0]} castShadow />
        ))}
        <mesh geometry={g.pylon} material={m.carbon} />
        {labels && <Label id="rear" position={[0, 1.15, -2.3]} />}
      </group>

      {wheel('wFL', [-0.82, 0.36, 1.72], true, -1, labels && <Label id="tyres" position={[-0.3, 0.4, 0]} />)}
      {wheel('wFR', [0.82, 0.36, 1.72], true, 1)}
      {wheel('wRL', [-0.8, 0.37, -1.88], false, -1)}
      {wheel('wRR', [0.8, 0.37, -1.88], false, 1, labels && <Label id="pits" position={[0.3, 0.4, 0]} />)}
    </group>
  )
}
