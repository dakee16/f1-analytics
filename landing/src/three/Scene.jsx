import { Suspense, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, MeshReflectorMaterial, AdaptiveDpr } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette, ChromaticAberration } from '@react-three/postprocessing'
import * as THREE from 'three'
import Car from './Car'
import { scene } from '../store'

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const V = (x, y, z) => new THREE.Vector3(x, y, z)

// Camera keyframes [position, target]
const K = {
  intro: [V(9.5, 2.6, 9.5), V(0, 0.4, 0)],
  hero: [V(5.7, 1.4, 6.3), V(-0.6, -0.12, 0.6)],
  heroOut: [V(6.4, 1.9, -0.4), V(0, 0.45, 0)],
  explode: [V(7.8, 7.0, 9.2), V(0, 0.85, 0)],
  front: [V(0.0, 0.62, 6.4), V(0, 0.42, 0)],
  launch0: [V(-2.0, 1.05, -7.6), V(0, 1.25, 2)],
}

function CameraRig({ mobile }) {
  const { camera } = useThree()
  const pos = useRef(K.intro[0].clone())
  const tgt = useRef(K.intro[1].clone())
  const tmpP = useMemo(() => new THREE.Vector3(), [])
  const tmpT = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    const lerp2 = (a, b, k) => {
      tmpP.copy(a[0]).lerp(b[0], k)
      tmpT.copy(a[1]).lerp(b[1], k)
    }
    if (scene.finale > 0.001) {
      lerp2(K.front, K.launch0, smooth(0.05, 0.4, scene.finale))
      // follow the car a little as it launches
      tmpT.z += smooth(0.55, 1, scene.finale) * 14
    } else if (scene.anatomy > 0.001) {
      const a = scene.anatomy
      if (a < 0.4) lerp2(K.heroOut, K.explode, smooth(0.05, 0.4, a))
      else if (a < 0.7) {
        // slow orbit around the exploded car
        const ang = (a - 0.4) / 0.3
        const r = Math.hypot(K.explode[0].x, K.explode[0].z)
        const base = Math.atan2(K.explode[0].x, K.explode[0].z)
        tmpP.set(Math.sin(base - ang * 1.1) * r, K.explode[0].y - ang * 1.2, Math.cos(base - ang * 1.1) * r)
        tmpT.copy(K.explode[1])
      } else {
        const r = Math.hypot(K.explode[0].x, K.explode[0].z)
        const base = Math.atan2(K.explode[0].x, K.explode[0].z) - 1.1
        const from = [V(Math.sin(base) * r, K.explode[0].y - 1.2, Math.cos(base) * r), K.explode[1]]
        lerp2(from, K.front, smooth(0.7, 0.95, a))
      }
    } else {
      // intro sweep → hero → hero out
      lerp2(K.intro, K.hero, scene.intro)
      if (mobile) tmpT.set(0, -0.75, 0.2)
      if (scene.hero > 0) {
        tmpP.lerp(K.heroOut[0], smooth(0, 1, scene.hero))
        tmpT.lerp(K.heroOut[1], smooth(0, 1, scene.hero))
      }
      // idle breathing
      tmpP.x += Math.sin(t * 0.25) * 0.15
      tmpP.y += Math.sin(t * 0.4) * 0.04
    }
    if (mobile) tmpP.sub(tmpT).multiplyScalar(1.4).add(tmpT)
    // pointer parallax
    tmpP.x += scene.mx * (mobile ? 0.1 : 0.35)
    tmpP.y += -scene.my * 0.18
    pos.current.x = THREE.MathUtils.damp(pos.current.x, tmpP.x, 3.2, dt)
    pos.current.y = THREE.MathUtils.damp(pos.current.y, tmpP.y, 3.2, dt)
    pos.current.z = THREE.MathUtils.damp(pos.current.z, tmpP.z, 3.2, dt)
    tgt.current.x = THREE.MathUtils.damp(tgt.current.x, tmpT.x, 3.2, dt)
    tgt.current.y = THREE.MathUtils.damp(tgt.current.y, tmpT.y, 3.2, dt)
    tgt.current.z = THREE.MathUtils.damp(tgt.current.z, tmpT.z, 3.2, dt)
    camera.position.copy(pos.current)
    // narrower lens on phones so the car still fills the frame
    camera.lookAt(tgt.current)
  })
  return null
}

/** Long ceiling light bars, visible in the paint and floor, bloomed. */
function LightBars() {
  const mats = useRef([])
  const bars = [-3, -1, 1, 3]
  useFrame(() => {
    mats.current.forEach((m, i) => {
      if (!m) return
      // bars switch on one by one after the start lights
      const k = smooth(i * 0.15, i * 0.15 + 0.35, scene.intro)
      m.color.setScalar(0.02 + k * 2.6)
    })
  })
  return bars.map((x, i) => (
    <mesh key={x} position={[x * 1.1, 11, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <planeGeometry args={[0.18, 22]} />
      <meshBasicMaterial ref={(el) => (mats.current[i] = el)} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  ))
}

/** Painted grid box under the car. */
function GridBox() {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#d8d8d8', transparent: true, opacity: 0.55 }), [])
  const lines = [
    [[0, 0.002, 3.4], [2.3, 0.06]],
    [[-1.15, 0.002, 3.0], [0.06, 0.8]],
    [[1.15, 0.002, 3.0], [0.06, 0.8]],
  ]
  return lines.map(([p, s], i) => (
    <mesh key={i} position={p} rotation={[-Math.PI / 2, 0, 0]} material={mat}>
      <planeGeometry args={s} />
    </mesh>
  ))
}

function Floor({ mobile }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
      <planeGeometry args={[120, 120]} />
      {mobile ? (
        <meshStandardMaterial color="#070707" roughness={0.6} metalness={0.4} />
      ) : (
        <MeshReflectorMaterial
          blur={[400, 90]}
          resolution={1024}
          mixBlur={1}
          mixStrength={14}
          roughness={1}
          depthScale={1.1}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.3}
          color="#0a0a0b"
          metalness={0.65}
        />
      )}
    </mesh>
  )
}

export default function Scene({ active }) {
  const mobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      shadows={false}
      dpr={[1, mobile ? 1.5 : 1.75]}
      gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      camera={{ fov: mobile ? 44 : 32, near: 0.1, far: 200, position: [9.5, 2.6, 9.5] }}
    >
      <color attach="background" args={['#050505']} />
      <fog attach="fog" args={['#050505', 12, 34]} />
      <AdaptiveDpr pixelated={false} />
      <CameraRig mobile={mobile} />
      <ambientLight intensity={0.15} />
      <spotLight position={[0, 9, 2]} angle={0.5} penumbra={1} intensity={60} color="#ffffff" />
      <Suspense fallback={null}>
        <Car />
        <Floor mobile={mobile} />
        <GridBox />
        <LightBars />
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={3} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[10, 3, 1]} />
          <Lightformer form="rect" intensity={1.6} position={[0, 4, -9]} scale={[12, 2, 1]} />
          <Lightformer form="rect" intensity={2.2} position={[-7, 1.4, 0]} rotation-y={Math.PI / 2} scale={[14, 0.35, 1]} />
          <Lightformer form="rect" intensity={2.2} position={[7, 1.4, 0]} rotation-y={-Math.PI / 2} scale={[14, 0.35, 1]} />
          <Lightformer form="rect" intensity={1.2} position={[-7, 3, 0]} rotation-y={Math.PI / 2} scale={[14, 0.2, 1]} />
          <Lightformer form="ring" color="#ff1e1e" intensity={2.5} position={[6, 2, -6]} scale={3} />
          <Lightformer form="rect" intensity={0.22} position={[0, 3, 9]} scale={[10, 2, 1]} />
        </Environment>
      </Suspense>
      <EffectComposer multisampling={mobile ? 0 : 4} disableNormalPass>
        <Bloom mipmapBlur luminanceThreshold={1.1} intensity={0.9} radius={0.7} />
        <ChromaticAberration offset={[0.0004, 0.0004]} radialModulation modulationOffset={0.5} />
        <Vignette eskil={false} offset={0.22} darkness={0.85} />
      </EffectComposer>
    </Canvas>
  )
}
