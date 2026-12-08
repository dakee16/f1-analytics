import React, { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform, animate } from "framer-motion";

export const COMPOUND_COLORS = {
  SOFT: "#ff3b30", MEDIUM: "#ffd21f", HARD: "#f2f2f2",
  INTERMEDIATE: "#39b54a", WET: "#0067ff",
};
export const inkOn = (c) => (c === "HARD" || c === "MEDIUM" ? "#0a0a0a" : "#fff");

export const DRIVER_COLORS = [
  "#e10600", "#00d2be", "#ff8700", "#dc0000",
  "#0600ef", "#005aff", "#900000", "#ffffff",
  "#2293d1", "#37bedd", "#b6babd", "#c92d4b",
  "#006f62", "#0090ff", "#1e6176", "#f596c8",
  "#358c75", "#fd4bc7", "#d3ab17", "#aaaaaa",
  "#9b5de5", "#a6e22e", // 2026+ grids have 22 cars
];

export function formatLapTime(seconds) {
  if (!seconds && seconds !== 0) return "—";
  const mins = Math.floor(seconds / 60);
  const secs = (seconds % 60).toFixed(3).padStart(6, "0");
  return `${mins}:${secs}`;
}

export function formatRaceTime(seconds) {
  if (!seconds) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = (seconds % 60).toFixed(1);
  return h > 0 ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`;
}

export const ease = [0.16, 1, 0.3, 1];

/** Fade-and-rise when a section scrolls into view. */
export function Reveal({ children, delay = 0, className, style }) {
  return (
    <motion.div
      className={className}
      style={style}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-8% 0px" }}
      transition={{ duration: 0.8, delay, ease }}
    >
      {children}
    </motion.div>
  );
}

/** Card with a cursor-following red spotlight on its border and surface. */
export function Card({ children, className = "", pad = true, style }) {
  const ref = useRef(null);
  const x = useMotionValue(-500);
  const y = useMotionValue(-500);
  const bg = useTransform([x, y], ([a, b]) =>
    `radial-gradient(380px circle at ${a}px ${b}px, rgba(225,6,0,0.12), transparent 60%)`);
  return (
    <div
      ref={ref}
      className={`card ${pad ? "pad" : ""} ${className}`}
      style={style}
      onPointerMove={(e) => {
        const r = ref.current.getBoundingClientRect();
        x.set(e.clientX - r.left);
        y.set(e.clientY - r.top);
      }}
    >
      <motion.div className="spot" style={{ background: bg }} />
      <div style={{ position: "relative", height: "100%" }}>{children}</div>
    </div>
  );
}

/** Subtle 3D tilt on hover. */
export function Tilt({ children, max = 8, className, style }) {
  const ref = useRef(null);
  const rx = useSpring(0, { stiffness: 180, damping: 18 });
  const ry = useSpring(0, { stiffness: 180, damping: 18 });
  return (
    <div style={{ perspective: 1000, ...style }} className={className}>
      <motion.div
        ref={ref}
        style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d", height: "100%" }}
        onPointerMove={(e) => {
          const r = ref.current.getBoundingClientRect();
          ry.set(((e.clientX - r.left) / r.width - 0.5) * max * 2);
          rx.set(-((e.clientY - r.top) / r.height - 0.5) * max * 2);
        }}
        onPointerLeave={() => { rx.set(0); ry.set(0); }}
      >
        {children}
      </motion.div>
    </div>
  );
}

/** Counts up to a lap time whenever the value changes. */
export function LapTimeTicker({ value, className, style }) {
  const [v, setV] = useState(value || 0);
  const prev = useRef(value || 0);
  useEffect(() => {
    if (value == null) return;
    const from = prev.current && Math.abs(prev.current - value) < 30 ? prev.current : value + 8;
    const c = animate(from, value, { duration: 0.9, ease, onUpdate: setV });
    prev.current = value;
    return () => c.stop();
  }, [value]);
  return <span className={className} style={style}>{formatLapTime(v)}</span>;
}

export function Tyre({ c, size = 22 }) {
  const col = COMPOUND_COLORS[c] ?? "#555";
  return (
    <span className="tyre" title={c} style={{ width: size, height: size, border: `${Math.max(2, size / 7)}px solid ${col}`, color: col, fontSize: size * 0.45 }}>
      {c ? c[0] : "?"}
    </span>
  );
}

export function Kicker({ children }) {
  return <div className="kicker">{children}</div>;
}

export function SectionHead({ kicker, title, sub, right }) {
  return (
    <div className="sec-head">
      <div>
        <Kicker>{kicker}</Kicker>
        <h2 className="display sec-title">{title}</h2>
        {sub && <p className="sec-sub">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function SectionError({ message }) {
  return (
    <div className="section-error">
      <span className="x">!</span>
      <div>
        Failed to load this section
        <small>{message}</small>
      </div>
    </div>
  );
}

export function DriverChip({ driver, color, active, dnf, onClick }) {
  return (
    <motion.button
      layout
      whileTap={{ scale: 0.94 }}
      className="chip"
      onClick={onClick}
      aria-pressed={active}
      style={active ? { borderColor: color, color, background: color + "1f", boxShadow: `0 0 18px -6px ${color}` } : undefined}
    >
      {driver}
      {dnf && <sup>DNF</sup>}
    </motion.button>
  );
}

export function StartLights({ lit = 5 }) {
  return (
    <div className="lights" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i}>
          <i />
          <i className={i < lit ? "on" : ""} />
        </div>
      ))}
    </div>
  );
}

export function Select({ value, onChange, children, label, style }) {
  return (
    <label className="select" style={style}>
      <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{label}</span>
      <select value={value} onChange={onChange}>{children}</select>
    </label>
  );
}
