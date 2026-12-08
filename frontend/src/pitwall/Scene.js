import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, AdaptiveDpr } from "@react-three/drei";
import { EffectComposer, Bloom, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import { placeOnTrack, SCREEN_W, SCREEN_H } from "./world";
import { carGeometries } from "./carGeo";
import { drawScreen, W as TW, H as TH } from "./screens";
import * as sfx from "../sfx";

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ───────────────────────── camera ───────────────────────── */
function aerialFor(c, fov, aspect) {
  // high enough to frame the whole circuit, looking almost straight down
  const vfov = THREE.MathUtils.degToRad(fov);
  const need = Math.max(c.size.z, c.size.x / Math.max(aspect, 0.5)) * 0.62;
  const h = need / Math.tan(vfov / 2) + 60;
  const tgt = c.center.clone();
  tgt.x -= c.size.x * 0.1; // leave room for the race title on the left
  return { pos: V(tgt.x, h, tgt.z + h * 0.22), tgt };
}

function CameraRig({ circuit, mode, focus, onArrive, pointer, live, follow }) {
  const { camera, size, scene } = useThree();
  const aerial = useMemo(() => aerialFor(circuit, camera.fov, size.width / size.height), [circuit, camera.fov, size.width, size.height]);
  const dive = useMemo(() => new THREE.CatmullRomCurve3([aerial.pos, ...circuit.divePath, circuit.eye], false, "centripetal"), [aerial, circuit]);
  const pos = useRef(mode === "pov" ? circuit.eye.clone() : aerial.pos.clone());
  const tgt = useRef(mode === "pov" ? circuit.povTarget.clone() : aerial.tgt.clone());
  const t = useRef(0);
  const P = useMemo(() => new THREE.Vector3(), []);
  const T = useMemo(() => new THREE.Vector3(), []);
  const arrived = useRef(false);
  const locked = useRef(false);
  const followT = useRef(0);
  const fromP = useRef(new THREE.Vector3()), fromT = useRef(new THREE.Vector3());
  useEffect(() => { locked.current = false; }, [follow]);
  useEffect(() => { arrived.current = false; locked.current = false; if (mode === "dive") t.current = 0; if (mode === "rise") t.current = 1; }, [mode]);
  // a new circuit: jump straight to the matching viewpoint instead of flying across the map
  useEffect(() => {
    if (mode === "pov" || mode === "focus") { pos.current.copy(circuit.eye); tgt.current.copy(circuit.povTarget); }
    else { pos.current.copy(aerial.pos); tgt.current.copy(aerial.tgt); }
  }, [circuit]); // eslint-disable-line

  useFrame((state, dt) => {
    const k = Math.min(dt, 0.1);
    const time = state.clock.elapsedTime;
    let snap = false;
    if (mode === "dive" || mode === "rise") {
      t.current += mode === "dive" ? k / 5.2 : -k / 3.6;
      const u = Math.min(1, Math.max(0, t.current));
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      dive.getPointAt(e, P);
      T.copy(aerial.tgt).lerp(circuit.povTarget, smooth(0.2, 0.92, e));
      snap = true;
      if (!arrived.current && ((mode === "dive" && u >= 1) || (mode === "rise" && u <= 0))) {
        arrived.current = true;
        onArrive(mode === "dive" ? "pov" : "aerial");
      }
    } else if (mode === "aerial") {
      P.copy(aerial.pos);
      P.x += Math.sin(time * 0.05) * aerial.pos.y * 0.04;
      T.copy(aerial.tgt);
    } else if (mode === "follow") {
      const c = live.current.cars.find((x) => x.code === follow);
      if (c) {
        const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
        P.set(c.pos.x - fx * 15, 6.5, c.pos.z - fz * 15);
        T.set(c.pos.x + fx * 12, 1.2, c.pos.z + fz * 12);
      }
    } else if (mode === "focus" && focus != null) {
      const m = circuit.monitors[focus];
      P.copy(m.pos).addScaledVector(m.normal, 0.5);
      T.copy(m.pos);
    } else {
      P.copy(circuit.eye);
      const side = circuit.side;
      P.x += side * pointer.current.x * 0.08;
      P.y += -pointer.current.y * 0.04 + Math.sin(time * 0.6) * 0.006;
      T.copy(circuit.povTarget);
      T.x += side * pointer.current.x * 2.4;
      T.y += -pointer.current.y * 1.2;
    }
    // chase camera: blend from where we were to the car-relative pose over ~1.6 s, then ride with the car
    if (mode === "follow") {
      if (!locked.current) { locked.current = true; fromP.current.copy(pos.current); fromT.current.copy(tgt.current); followT.current = 0; }
      followT.current = Math.min(1, followT.current + k / 1.6);
      const e = 1 - Math.pow(1 - followT.current, 3);
      pos.current.lerpVectors(fromP.current, P, e);
      tgt.current.lerpVectors(fromT.current, T, Math.min(1, e * 1.6));
    } else if (snap) { pos.current.copy(P); tgt.current.copy(T); }
    else if (mode !== "follow") {
      const l = mode === "focus" ? 5 : 3.5;
      for (const ax of ["x", "y", "z"]) {
        pos.current[ax] = THREE.MathUtils.damp(pos.current[ax], P[ax], l, k);
        tgt.current[ax] = THREE.MathUtils.damp(tgt.current[ax], T[ax], l, k);
      }
    }
    camera.position.copy(pos.current);
    camera.lookAt(tgt.current);
    // thinner haze high up so the whole circuit reads from the air
    if (scene.fog) scene.fog.density = THREE.MathUtils.lerp(0.0011, 0.00008, smooth(40, 600, camera.position.y));
  });
  return null;
}

/* ───────────────────────── environment ───────────────────────── */
function Sky() {
  const grp = useRef();
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(5000, 32, 16);
    const top = new THREE.Color("#03050b"), mid = new THREE.Color("#0b1022"), hor = new THREE.Color("#2a1a22");
    const c = [], p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 5000;
      const col = y > 0.15 ? mid.clone().lerp(top, Math.min(1, (y - 0.15) / 0.6)) : hor.clone().lerp(mid, Math.max(0, (y + 0.05) / 0.2));
      c.push(col.r, col.g, col.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    return g;
  }, []);
  const stars = useMemo(() => {
    const p = [];
    for (let i = 0; i < 1400; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.random() * 1.2;
      p.push(Math.sin(ph) * Math.cos(th) * 4800, Math.cos(ph) * 4800, Math.sin(ph) * Math.sin(th) * 4800);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    return g;
  }, []);
  useFrame(({ camera }) => grp.current?.position.copy(camera.position));
  return (
    <group ref={grp}>
      <mesh geometry={geo}><meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} /></mesh>
      <points geometry={stars}><pointsMaterial size={1.6} sizeAttenuation={false} color="#9aa4c7" fog={false} /></points>
    </group>
  );
}

/** Group placed by a 4×4 matrix (circuit frame: x̂ along the track, ẑ towards the pits). */
function Frame({ m, children }) {
  const [p, q] = useMemo(() => { const p = new THREE.Vector3(), q = new THREE.Quaternion(); m.decompose(p, q, new THREE.Vector3()); return [p, q]; }, [m]);
  return <group position={p} quaternion={q}>{children}</group>;
}

function Track({ circuit }) {
  const g = circuit.geometry;
  const ds = THREE.DoubleSide;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[circuit.center.x, -0.02, circuit.center.z]}>
        <planeGeometry args={[20000, 20000]} />
        <meshStandardMaterial color="#0b1a10" roughness={1} />
      </mesh>
      {g.gravel.map((l, i) => <mesh key={i} geometry={l}><meshStandardMaterial color="#4b4231" roughness={1} side={ds} /></mesh>)}
      <mesh geometry={g.runoff}><meshStandardMaterial color="#3a3c42" roughness={0.95} side={ds} /></mesh>
      <mesh geometry={g.asphalt}><meshStandardMaterial color="#141518" roughness={0.82} metalness={0.05} side={ds} /></mesh>
      {g.lines.map((l, i) => <mesh key={i} geometry={l}><meshStandardMaterial color="#d9d9d9" roughness={0.6} side={ds} /></mesh>)}
      {g.kerbs.map((l, i) => <mesh key={i} geometry={l}><meshStandardMaterial vertexColors roughness={0.6} side={ds} /></mesh>)}
      {g.barriers.map((l, i) => <mesh key={i} geometry={l}><meshStandardMaterial color="#5b5e67" roughness={0.8} side={ds} /></mesh>)}
      {/* pit lane */}
      <mesh geometry={g.pitApron}><meshStandardMaterial color="#2a2c32" roughness={0.85} side={ds} /></mesh>
      <mesh geometry={g.pitLane}><meshStandardMaterial color="#1c1d21" roughness={0.8} side={ds} /></mesh>
      {g.pitLines.map((l, i) => <mesh key={i} geometry={l}><meshStandardMaterial color="#e6e6e6" roughness={0.6} side={ds} /></mesh>)}
      <mesh geometry={g.pitWall}><meshStandardMaterial color="#4a4d55" roughness={0.9} side={ds} /></mesh>
      <mesh geometry={g.pitFence}><meshStandardMaterial color="#9aa0aa" transparent opacity={0.1} side={ds} depthWrite={false} /></mesh>
      {/* start / finish line */}
      <Frame m={circuit.standMatrix}>
        {Array.from({ length: 13 }).map((_, i) => (
          <mesh key={i} rotation-x={-Math.PI / 2} position={[i % 2 ? 0.5 : -0.5, 0.04, -6 + i]}>
            <planeGeometry args={[1, 1]} />
            <meshStandardMaterial color={i % 2 ? "#111" : "#eee"} />
          </mesh>
        ))}
      </Frame>
    </group>
  );
}

/* One team garage (circuit frame of its slot): building, lit bay, team header, painted pit box. */
function Garage({ g }) {
  const w = g.width - 0.8;
  const glow = useMemo(() => new THREE.Color(g.color).multiplyScalar(0.25).add(new THREE.Color(0.2, 0.2, 0.21)), [g.color]);
  return (
    <Frame m={g.matrix}>
      <mesh position={[0, 5, 47.5]}><boxGeometry args={[w, 10, 15]} /><meshStandardMaterial color="#17181c" roughness={0.8} /></mesh>
      <mesh position={[0, 3, 39.98]} rotation-y={Math.PI}><planeGeometry args={[w - 1.2, 6]} /><meshBasicMaterial color={glow} /></mesh>
      <mesh position={[0, 6.6, 39.97]} rotation-y={Math.PI}><planeGeometry args={[w - 1.2, 0.7]} /><meshBasicMaterial color={g.color} toneMapped={false} /></mesh>
      <mesh position={[0, 8.6, 39.97]} rotation-y={Math.PI}><planeGeometry args={[w, 1.3]} /><meshBasicMaterial color="#2c3142" /></mesh>
      {/* pit box markings in the working lane */}
      {[[-3.2, 0.25, 7], [3.2, 0.25, 7], [0, 6.6, 0.25]].map(([x, wx, wz], i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[x, 0.04, i === 2 ? 26.6 : 30]}>
          <planeGeometry args={[wx, wz]} />
          <meshStandardMaterial color={g.color} roughness={0.6} />
        </mesh>
      ))}
    </Frame>
  );
}

/* A team's pit-wall stand. Ours gets the working desk and the interactive monitors. */
function TeamStand({ s }) {
  const dark = "#141519";
  return (
    <Frame m={s.matrix}>
      <mesh position={[0, 0.8, 16.2]}><boxGeometry args={[6, 1.6, 4.2]} /><meshStandardMaterial color="#1d1e23" roughness={0.8} /></mesh>
      <mesh position={[0, 4.75, 16.0]}><boxGeometry args={[6.4, 0.14, 4.8]} /><meshStandardMaterial color={dark} metalness={0.4} roughness={0.5} /></mesh>
      <mesh position={[0, 4.95, 16.0]}><boxGeometry args={[6.4, 0.26, 4.8]} /><meshStandardMaterial color={s.color} roughness={0.5} /></mesh>
      <mesh position={[0, 4.68, 13.6]}><boxGeometry args={[6.4, 0.035, 0.04]} /><meshBasicMaterial color={new THREE.Color(s.color).multiplyScalar(1.5)} toneMapped={false} /></mesh>
      {[[-2.9, 18.2], [2.9, 18.2]].map(([x, z], i) => (
        <mesh key={i} position={[x, 3.2, z]}><boxGeometry args={[0.1, 3.1, 0.1]} /><meshStandardMaterial color="#2a2b30" metalness={0.6} roughness={0.4} /></mesh>
      ))}
      {!s.hero && (
        <group>
          <mesh position={[0, 2.0, 16.1]}><boxGeometry args={[4.2, 0.08, 1.0]} /><meshStandardMaterial color="#0d0d10" /></mesh>
          {[-1.5, -0.5, 0.5, 1.5].map((x) => (
            <group key={x} position={[x, 2.6, 15.9]}>
              <mesh><boxGeometry args={[0.9, 0.56, 0.05]} /><meshStandardMaterial color="#0a0a0c" /></mesh>
              <mesh position={[0, 0, 0.03]}><planeGeometry args={[0.84, 0.5]} /><meshBasicMaterial color={new THREE.Color("#3a4a7a").lerp(new THREE.Color(s.color), 0.2)} /></mesh>
            </group>
          ))}
        </group>
      )}
    </Frame>
  );
}

function Grandstand({ circuit }) {
  const len = 200, cx = 0;
  const crowd = useRef();
  const TIERS = 15, PER = Math.floor(len / 0.74);
  useEffect(() => {
    const m = crowd.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const pal = ["#e10600", "#f2f2f2", "#ffd21f", "#1f6feb", "#ff8700", "#00d2be", "#3a3a40", "#c0c0c0"].map((c) => new THREE.Color(c));
    let k = 0;
    for (let t = 0; t < TIERS; t++) for (let s = 0; s < PER; s++) {
      if (Math.random() < 0.12) o.scale.setScalar(0); else o.scale.set(1, 0.8 + Math.random() * 0.4, 1);
      o.position.set(cx - len / 2 + s * 0.74 + (Math.random() - 0.5) * 0.2, t * 1.05 + 1.35, -16 - t * 1.7);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      m.setColorAt(k, pal[Math.random() < 0.3 ? 0 : Math.floor(Math.random() * pal.length)].clone().multiplyScalar(0.25 + Math.random() * 0.35));
      k++;
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [PER, circuit]);
  if (!circuit.standFree) return null;
  return (
    <Frame m={circuit.standMatrix}>
      {Array.from({ length: Math.floor(len / 21) }).map((_, i) => (
        <mesh key={i} position={[-len / 2 + 10.5 + i * 21, 1.0, -9.7]}>
          <planeGeometry args={[19, 0.7]} />
          <meshBasicMaterial color={i % 3 === 0 ? "#b00000" : i % 3 === 1 ? "#1d1f26" : "#e9e9ea"} />
        </mesh>
      ))}
      <mesh position={[0, 0.6, -10]}><boxGeometry args={[len, 1.2, 0.5]} /><meshStandardMaterial color="#3a3c42" roughness={0.9} /></mesh>
      {Array.from({ length: TIERS }).map((_, t) => (
        <mesh key={t} position={[cx, t * 1.05 + 0.5, -16 - t * 1.7]}><boxGeometry args={[len, 1.05, 1.7]} /><meshStandardMaterial color="#26282e" roughness={0.9} /></mesh>
      ))}
      <instancedMesh ref={crowd} args={[null, null, TIERS * PER]} frustumCulled={false}>
        <boxGeometry args={[0.36, 0.62, 0.34]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <mesh position={[cx, 21.5, -28]} rotation-x={0.12}><boxGeometry args={[len + 8, 0.4, 30]} /><meshStandardMaterial color="#1b1c21" roughness={0.6} metalness={0.4} /></mesh>
      <mesh position={[cx, 20.2, -13.4]}><boxGeometry args={[len + 8, 0.5, 0.5]} /><meshBasicMaterial color={new THREE.Color("#ffffff").multiplyScalar(2.2)} toneMapped={false} /></mesh>
      {Array.from({ length: Math.floor(len / 24) + 1 }).map((_, i) => (
        <mesh key={i} position={[cx - len / 2 + i * 24, 11, -42]}><boxGeometry args={[0.6, 22, 0.6]} /><meshStandardMaterial color="#2c2e35" /></mesh>
      ))}
      <mesh position={[cx, 8, -42.5]}><boxGeometry args={[len + 2, 16, 0.6]} /><meshStandardMaterial color="#121317" /></mesh>
    </Frame>
  );
}

function Floodlights({ circuit }) {
  const head = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff6e0").multiplyScalar(5), toneMapped: false }), []);
  const pole = useRef(), lamp = useRef();
  useEffect(() => {
    const o = new THREE.Object3D();
    circuit.lights.forEach((p, i) => {
      o.position.set(p.x, 14, p.z); o.updateMatrix(); pole.current.setMatrixAt(i, o.matrix);
      o.position.set(p.x, 28.5, p.z); o.updateMatrix(); lamp.current.setMatrixAt(i, o.matrix);
    });
    pole.current.instanceMatrix.needsUpdate = true;
    lamp.current.instanceMatrix.needsUpdate = true;
  }, [circuit]);
  const n = circuit.lights.length;
  return (
    <group key={circuit.id + n}>
      <instancedMesh ref={pole} args={[null, null, n]} frustumCulled={false}><cylinderGeometry args={[0.3, 0.45, 28, 8]} /><meshStandardMaterial color="#2a2c31" /></instancedMesh>
      <instancedMesh ref={lamp} args={[null, null, n]} material={head} frustumCulled={false}><boxGeometry args={[3.2, 1.6, 1.6]} /></instancedMesh>
    </group>
  );
}

/* ───────────────────────── our engineer's desk (hero stand frame) ───────────────────────── */
function ringSlab(r1, r2, a1, a2, thick) {
  const s = new THREE.Shape();
  const N = 40;
  for (let i = 0; i <= N; i++) { const a = a1 + ((a2 - a1) * i) / N; s[i === 0 ? "moveTo" : "lineTo"](Math.cos(a) * r2, Math.sin(a) * r2); }
  for (let i = N; i >= 0; i--) { const a = a1 + ((a2 - a1) * i) / N; s.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); }
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

function HeroDesk({ desk }) {
  const slab = useMemo(() => ringSlab(0.78, 1.55, THREE.MathUtils.degToRad(38), THREE.MathUtils.degToRad(142), 0.05), []);
  return (
    <group>
      <mesh position={[desk.x, 2.16, desk.z]} geometry={slab}><meshStandardMaterial color="#0d0d10" roughness={0.35} metalness={0.3} /></mesh>
      <mesh position={[0, 1.88, 15.95]}><boxGeometry args={[3.4, 0.56, 0.12]} /><meshStandardMaterial color="#141418" roughness={0.7} /></mesh>
      {[-0.35, 0.35].map((x) => (
        <mesh key={x} position={[desk.x + x, 2.225, desk.z - 0.95]} rotation-y={-x * 0.6}><boxGeometry args={[0.42, 0.02, 0.14]} /><meshStandardMaterial color="#1b1c20" /></mesh>
      ))}
      <pointLight position={[0, 4.2, 16.6]} intensity={6} distance={6} color="#ffe9cf" />
    </group>
  );
}

function Monitor({ m, idx, tex, hovered, enabled, onHover, onSelect }) {
  const mat = useRef(), grp = useRef();
  useFrame((_, dt) => {
    const on = hovered && enabled;
    if (mat.current) mat.current.color.setScalar(THREE.MathUtils.damp(mat.current.color.r, on ? 1.35 : 1, 8, dt));
    if (grp.current) grp.current.scale.setScalar(THREE.MathUtils.damp(grp.current.scale.x, on ? 1.04 : 1, 8, dt));
  });
  const { pos, rotY, tilt } = m.local;
  const armH = pos.y - 2.21;
  return (
    <group position={pos} rotation={[tilt, rotY, 0, "YXZ"]}>
      <mesh position={[0, -armH / 2, -0.06]}><boxGeometry args={[0.03, armH, 0.03]} /><meshStandardMaterial color="#222" metalness={0.6} roughness={0.4} /></mesh>
      <group
        ref={grp}
        onPointerOver={(e) => { if (!enabled) return; e.stopPropagation(); onHover(idx); sfx.click(0.035, 2600); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { onHover(null); document.body.style.cursor = ""; }}
        onClick={(e) => { if (!enabled) return; e.stopPropagation(); onSelect(idx); }}
      >
        <mesh><boxGeometry args={[SCREEN_W + 0.028, SCREEN_H + 0.028, 0.03]} /><meshStandardMaterial color="#0a0a0c" roughness={0.35} metalness={0.5} /></mesh>
        <mesh position={[0, 0, 0.0155]}>
          <planeGeometry args={[SCREEN_W, SCREEN_H]} />
          <meshBasicMaterial ref={mat} map={tex} toneMapped={false} dispose={null} />
        </mesh>
        <mesh position={[SCREEN_W / 2 - 0.012, -SCREEN_H / 2 - 0.007, 0.016]}><circleGeometry args={[0.0035, 10]} /><meshBasicMaterial color={hovered ? "#ff2a20" : "#2d7d32"} toneMapped={false} /></mesh>
      </group>
    </group>
  );
}

function Monitors({ circuit, ids, data, hovered, enabled, onHover, onSelect }) {
  const canv = useMemo(() => ids.map(() => {
    const c = document.createElement("canvas");
    c.width = TW; c.height = TH;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return { c, t };
  }), [ids]);
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => { document.fonts?.ready.then(() => setFontsReady(true)); }, []);
  useEffect(() => {
    ids.forEach((id, i) => { drawScreen(canv[i].c.getContext("2d"), id, data); canv[i].t.needsUpdate = true; });
  }, [data, canv, ids, fontsReady]);
  return ids.map((id, i) => (
    <Monitor key={id} m={circuit.monitors[i]} idx={i} tex={canv[i].t} hovered={hovered === i} enabled={enabled} onHover={onHover} onSelect={onSelect} />
  ));
}

/* ───────────────────────── race replay ───────────────────────── */
function Cars({ circuit, replay, speed, paused, onTick, live, hold, onRaceStart }) {
  const n = replay?.drivers.length ?? 0;
  const g = useMemo(() => carGeometries(), []);
  const body = useRef(), dark = useRef();
  const clock = useRef(0);
  const lastLap = useRef(-1);
  const o = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => { clock.current = 0; lastLap.current = -1; if (replay) onRaceStart(); }, [replay]); // eslint-disable-line
  useEffect(() => {
    if (!body.current || !replay) return;
    replay.drivers.forEach((d, i) => body.current.setColorAt(i, new THREE.Color(d.color)));
    body.current.instanceColor.needsUpdate = true;
  }, [replay, n]);

  useFrame((_, dt) => {
    if (!replay || !body.current) return;
    if (!paused && !hold.current) clock.current += Math.min(dt, 0.1) * speed;
    const t = clock.current;
    if (t > replay.end + 20) { clock.current = 0; onRaceStart(); }
    const s = 1; // true size: ~5.6 m long, 2 m wide
    let leadP = -1, leadLap = 0;
    replay.drivers.forEach((d, i) => {
      let lap = 0;
      while (lap < d.cum.length && d.cum[lap] <= t) lap++;
      const prog = lap >= d.cum.length ? d.cum.length : lap + (t - (lap ? d.cum[lap - 1] : 0)) / d.times[lap];
      const out = d.dnf && lap >= d.cum.length;
      const start = Math.min(1, t / 40);
      const whole = Math.floor(prog), dist = whole + circuit.distFrac(prog - whole); // slower through corners
      const u = dist - d.grid * ((9 * Math.min(s, 4)) / circuit.length) * (1 - start);
      const lateral = ((d.grid % 2 ? 2.4 : -2.4) * (1 - start) + d.lane) * Math.min(s, 2.5);
      const lapNo = Math.floor(prog) + 1; // 1-based lap the car is on
      const pit = d.pits.has(lapNo) ? -1 : d.pits.has(lapNo - 1) ? 1 : 0; // in-lap ends in the pits, out-lap starts there
      if (!d.dnf && lap >= d.cum.length) placeOnTrack(circuit, 0.015 + d.grid * 0.0025, d.lane * 1.5, o); // finished: parked past the line
      else placeOnTrack(circuit, u, lateral, o, start >= 1 ? pit : 0);
      o.scale.setScalar(out ? 0 : s);
      o.updateMatrix();
      body.current.setMatrixAt(i, o.matrix);
      dark.current.setMatrixAt(i, o.matrix);
      if (prog > leadP && !out) { leadP = prog; leadLap = Math.min(d.cum.length, Math.floor(prog) + 1); }
      const rec = live.current.cars[i] || (live.current.cars[i] = { pos: new THREE.Vector3() });
      rec.code = d.code; rec.color = d.color; rec.prog = prog; rec.out = out; rec.dnf = d.dnf;
      rec.tyre = d.tyres[Math.min(lap, d.tyres.length - 1)];
      rec.finished = !d.dnf && lap >= d.cum.length; const uu = ((u % 1) + 1) % 1, sS = uu > 0.5 ? (uu - 1) * circuit.length : uu * circuit.length;
      rec.inPit = start >= 1 && ((pit < 0 && sS < 0 && sS > -circuit.pitEntry) || (pit > 0 && sS >= 0 && sS < circuit.pitExit));
      rec.pos.copy(o.position); rec.heading = o.rotation.y;
    });
    live.current.cars.length = replay.drivers.length;
    // gaps measured the way timing screens do: when did the car in front pass this point?
    const cars = live.current.cars;
    const passT = (d, prog) => { const k = Math.min(Math.floor(prog), d.cum.length - 1), f = prog - Math.floor(prog); return (k ? d.cum[k - 1] : 0) + f * d.times[k]; };
    const gapTo = (i, j) => (cars[i].finished && cars[j].finished ? replay.drivers[i].cum.at(-1) - replay.drivers[j].cum.at(-1) : t - passT(replay.drivers[j], cars[i].prog));
    const ranked = cars.map((_, i) => i).filter((i) => !cars[i].out).sort((a, b) => cars[b].prog - cars[a].prog);
    const L = ranked[0] ?? 0;
    cars.forEach((c) => { c.leader = false; c.gap = 0; c.int = 0; c.lapsDown = 0; c.lapsInt = 0; });
    ranked.forEach((i, r) => {
      const c = cars[i];
      c.leader = r === 0;
      if (!r) return;
      const A = ranked[r - 1];
      c.lapsDown = Math.floor(cars[L].prog - c.prog + 1e-6);
      c.lapsInt = Math.floor(cars[A].prog - c.prog + 1e-6);
      c.gap = gapTo(i, L);
      c.int = gapTo(i, A);
    });
    live.current.t = t;
    body.current.instanceMatrix.needsUpdate = true;
    dark.current.instanceMatrix.needsUpdate = true;
    const lapNow = Math.min(leadLap, replay.totalLaps);
    if (lapNow !== lastLap.current) { lastLap.current = lapNow; onTick(lapNow); }
  });
  if (!n) return null;
  return (
    <group key={n}>
      <instancedMesh ref={body} args={[g.livery, null, n]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.3} metalness={0.35} emissive="#141414" />
      </instancedMesh>
      <instancedMesh ref={dark} args={[g.carbon, null, n]} frustumCulled={false}>
        <meshStandardMaterial color="#111114" roughness={0.55} />
      </instancedMesh>
    </group>
  );
}



/* Engine sound: the three nearest cars get a voice each. Revs come from the car's real speed through an
   8-speed gearbox (upshift near 12,000 rpm), throttle from whether it is accelerating or braking, then Doppler,
   distance and stereo position. From high up the whole field blends into a faint distant drone. */
const GEAR_TOP = [92, 128, 160, 192, 226, 260, 296, 340]; // km/h at 12,000 rpm in each gear
function EngineAudio({ live, speed, paused, hold }) {
  const voices = useRef(null);
  const prev = useRef(new Map());
  const box = useRef(new Map()); // per car: gear, smoothed speed, revs
  const v = useMemo(() => new THREE.Vector3(), []);
  const rel = useMemo(() => new THREE.Vector3(), []);
  const iq = useMemo(() => new THREE.Quaternion(), []);
  useEffect(() => () => voices.current?.forEach((x) => x.stop()), []);
  useFrame(({ camera }, dt) => {
    if (!voices.current) {
      if (!sfx.engineReady()) return;
      voices.current = [0, 1, 2, 3].map(() => sfx.engineVoice()).filter(Boolean);
    }
    const V = voices.current;
    if (!V.length) return;
    if (!sfx.ready()) { V.forEach((x) => x.set(8000, 0)); return; }
    const running = !paused && !hold.current;
    const step = Math.max(dt, 1e-3), sp = Math.max(speed, 1);
    iq.copy(camera.quaternion).invert();
    const info = [];
    for (const c of live.current.cars) {
      if (!c || !c.pos || c.out || c.finished) continue;
      const p0 = prev.current.get(c.code);
      v.set(0, 0, 0);
      if (p0) v.copy(c.pos).sub(p0).divideScalar(step);
      prev.current.set(c.code, (p0 || new THREE.Vector3()).copy(c.pos));
      rel.copy(c.pos).sub(camera.position);
      const d = rel.length();
      const kmh = Math.min((v.length() / sp) * 3.6, 360); // real-time speed
      const vr = d > 0.1 ? v.dot(rel) / d / sp : 0; // + moving away (m/s)
      // gearbox
      let g = box.current.get(c.code);
      if (!g) { g = { gear: 6, kmh, rpm: 11000, load: 1 }; box.current.set(c.code, g); }
      const k = 1 - Math.exp(-step * 10);
      const acc = (kmh - g.kmh) / 3.6 / step;
      g.kmh += (kmh - g.kmh) * k;
      if (c.inPit) { g.gear = 1; g.rpm = 6200 + Math.random() * 500; g.load = 0.35; } // pit limiter
      else {
        let rpm = (12000 * g.kmh) / GEAR_TOP[g.gear];
        if (rpm > 11900 && g.gear < 7) { g.gear++; rpm = (12000 * g.kmh) / GEAR_TOP[g.gear]; }
        else if (rpm < 9000 && g.gear > 0) { g.gear--; rpm = (12000 * g.kmh) / GEAR_TOP[g.gear]; }
        g.rpm = Math.max(5200, Math.min(12400, rpm));
        g.load += ((acc < -6 ? 0.1 : 1) - g.load) * (1 - Math.exp(-step * 14));
      }
      rel.applyQuaternion(iq);
      info.push({ d, vr, g, pan: rel.x / (Math.abs(rel.x) + Math.abs(rel.z) + 1) });
    }
    info.sort((a, b) => a.d - b.d);
    for (let k = 0; k < 3; k++) {
      const c = info[k];
      if (!c || !running || !V[k]) { V[k]?.set(8000, 0); continue; }
      const doppler = THREE.MathUtils.clamp(343 / (343 + c.vr), 0.72, 1.4);
      const level = (0.55 / (1 + (c.d / 22) ** 2)) * (0.55 + 0.45 * c.g.load);
      V[k].set(c.g.rpm * doppler, level, c.pan * 1.3, 1200 + 9000 / (1 + c.d / 35), c.g.load);
    }
    const high = THREE.MathUtils.smoothstep(camera.position.y, 120, 700);
    V[3]?.set(10800 + Math.sin(performance.now() / 700) * 500, running && info.length ? 0.07 * high : 0, 0, 700, 0.8);
  });
  return null;
}

/* Driver tags over the cars when the camera is high up (cars stay true size). */
function Tags({ live }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const show = camera.position.y > 40;
    for (const c of live.current.cars) {
      const el = document.getElementById("tag-" + c.code);
      if (!el) continue;
      if (!show || c.out) { el.style.opacity = 0; continue; }
      v.copy(c.pos).project(camera);
      if (v.z > 1) { el.style.opacity = 0; continue; }
      el.style.opacity = 1;
      el.style.transform = `translate3d(${(v.x * 0.5 + 0.5) * size.width}px, ${(-v.y * 0.5 + 0.5) * size.height}px, 0)`;
    }
  });
  return null;
}

/* ───────────────────────── canvas ───────────────────────── */
export default function PitwallScene({ circuit, mode, focus, onArrive, screenIds, screenData, hovered, onHover, onSelect, replay, speed, paused, onTick, live, follow, hold, onRaceStart }) {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const f = (e) => { pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1; pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1; };
    window.addEventListener("pointermove", f, { passive: true });
    return () => window.removeEventListener("pointermove", f);
  }, []);
  const mobile = typeof window !== "undefined" && window.matchMedia("(max-width: 760px)").matches;
  return (
    <Canvas
      dpr={[1, mobile ? 1.5 : 1.75]}
      gl={{ antialias: false, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0, logarithmicDepthBuffer: true }}
      camera={{ fov: mobile ? 66 : 54, near: 0.05, far: 12000, position: [0, 1500, 300] }}
      onPointerMissed={() => onHover(null)}
    >
      <fogExp2 attach="fog" args={["#080a12", 0.0011]} />
      <AdaptiveDpr pixelated={false} />
      <CameraRig circuit={circuit} mode={mode} focus={focus} onArrive={onArrive} pointer={pointer} live={live} follow={follow} />
      <Tags live={live} />
      <hemisphereLight args={["#4a5a88", "#0a0a0a", 0.7]} />
      <directionalLight position={[60, 120, 40]} intensity={1.4} color="#e6ecff" />
      <Sky />
      <Track circuit={circuit} />
      <Grandstand circuit={circuit} />
      {circuit.garages.map((g) => <Garage key={circuit.id + g.color} g={g} />)}
      {circuit.stands.map((st, i) => <TeamStand key={circuit.id + i} s={st} />)}
      <Frame m={circuit.heroMatrix}>
        <HeroDesk desk={circuit.desk} />
        <Monitors circuit={circuit} ids={screenIds} data={screenData} hovered={hovered} enabled={mode === "pov"} onHover={onHover} onSelect={onSelect} />
      </Frame>
      <Floodlights circuit={circuit} />
      <Cars circuit={circuit} replay={replay} speed={speed} paused={paused} onTick={onTick} live={live} hold={hold} onRaceStart={onRaceStart} />
      <EngineAudio live={live} speed={speed} paused={paused} hold={hold} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2} position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[20, 4, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[0, 4, -20]} scale={[30, 2, 1]} />
        <Lightformer form="rect" color="#ff2a1a" intensity={1} position={[10, 3, 20]} scale={[10, 1, 1]} />
      </Environment>
      <EffectComposer multisampling={mobile ? 0 : 4} disableNormalPass>
        <Bloom mipmapBlur luminanceThreshold={1.05} intensity={0.85} radius={0.65} />
        <Vignette eskil={false} offset={0.25} darkness={0.75} />
      </EffectComposer>
    </Canvas>
  );
}
