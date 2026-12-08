import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { fetchJson } from "./api";
import {
  COMPOUND_COLORS, DRIVER_COLORS, inkOn, formatLapTime, formatRaceTime, ease,
  Reveal, Card, Tilt, LapTimeTicker, Tyre, SectionHead, SectionError, DriverChip,
  StartLights, Select,
} from "./ui";

const LANDING_URL = "/"; // landing page is served at the site root (see vercel.json)
const AXIS = { stroke: "#1f1f23", tick: { fill: "#71717a", fontSize: 12, fontFamily: "Inter" }, tickLine: false };

// ─── Charts ───────────────────────────────────────────────────────────────────
function LapTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tip">
      <div className="tip-h">Lap {label}</div>
      {[...payload].sort((a, b) => a.value - b.value).map((p) => (
        <div key={p.name} className="tip-r">
          <span><i style={{ background: p.color }} />{p.name}</span>
          <b>{formatLapTime(p.value)}</b>
        </div>
      ))}
    </div>
  );
}

function PosTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tip">
      <div className="tip-h">Lap {label}</div>
      {[...payload].sort((a, b) => a.value - b.value).map((p) => (
        <div key={p.name} className="tip-r">
          <span><i style={{ background: p.color }} />{p.name}</span>
          <b>P{p.value}</b>
        </div>
      ))}
    </div>
  );
}

function Legend({ drivers, colorOf }) {
  if (!drivers.length) return null;
  return (
    <div className="legend">
      {drivers.map((d) => (
        <span key={d}><i style={{ background: colorOf(d) }} />{d}</span>
      ))}
    </div>
  );
}

// ─── Hero: race overview ──────────────────────────────────────────────────────
const MEDAL = {
  1: { grad: "linear-gradient(180deg,#3a2f0a,#14110a)", border: "#6b5a1a", h: 210 },
  2: { grad: "linear-gradient(180deg,#26272b,#111113)", border: "#3d3e44", h: 168 },
  3: { grad: "linear-gradient(180deg,#33200f,#120c07)", border: "#5c3a1c", h: 136 },
};

function Podium({ podium }) {
  if (!podium || podium.length < 3) return null;
  const by = (n) => podium.find((p) => p.ClassifiedPosition === n);
  return (
    <Card pad={false}>
      <div style={{ padding: "18px 20px 0" }} className="label">Podium</div>
      <div className="podium">
        {[2, 1, 3].map((pos, i) => (
          <motion.div
            key={pos}
            className="step"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: MEDAL[pos].h, opacity: 1 }}
            transition={{ duration: 1, delay: 0.15 + i * 0.1, ease }}
            style={{ background: MEDAL[pos].grad, borderColor: MEDAL[pos].border }}
          >
            <div>
              <div className="code">{by(pos)?.Abbreviation ?? "—"}</div>
              <div className="label">P{pos}</div>
            </div>
            <div className="num">{pos}</div>
          </motion.div>
        ))}
      </div>
    </Card>
  );
}

function FastestLapCard({ fastestLap }) {
  if (!fastestLap) return null;
  return (
    <Tilt>
      <Card className="fastest">
        <div className="label">Fastest lap of the race</div>
        <LapTimeTicker value={fastestLap.timeSeconds} className="big-time" />
        <div style={{ marginTop: 12, fontSize: 15 }}>
          {fastestLap.driver} <span style={{ color: "var(--dim)" }}>· Lap {fastestLap.lapNumber}</span>
        </div>
      </Card>
    </Tilt>
  );
}

// ─── Tyre strategy ────────────────────────────────────────────────────────────
function StintChart({ stints, allDrivers, driverStatus, raceKey }) {
  const maxLap = Math.max(...stints.map((s) => s.EndLap), 1);
  const driversWithStints = allDrivers.filter((d) => stints.some((s) => s.Driver === d));
  return (
    <Card pad={false}>
      <div className="stints">
        {driversWithStints.map((driver, row) => {
          const driverStints = stints.filter((s) => s.Driver === driver);
          const dnf = driverStatus[driver] && !driverStatus[driver].finished;
          const stops = driverStints.length - 1;
          return (
            <div key={driver} className="stint-row">
              <div className="stint-code" style={dnf ? { color: "var(--soft)" } : undefined}>{driver}</div>
              <div className="stint-track">
                {driverStints.map((stint, i) => {
                  const left = ((stint.StartLap - 1) / maxLap) * 100;
                  const width = ((stint.EndLap - stint.StartLap + 1) / maxLap) * 100;
                  const color = COMPOUND_COLORS[stint.Compound] ?? "#555";
                  return (
                    <motion.div
                      key={raceKey + i}
                      className="stint"
                      title={`${stint.Compound} · Laps ${stint.StartLap}–${stint.EndLap}`}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: 1 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.7, delay: row * 0.03 + i * 0.12, ease }}
                    >
                      <div style={{ background: color, color: inkOn(stint.Compound) }}>{width > 5 ? stint.Compound?.[0] : ""}</div>
                    </motion.div>
                  );
                })}
              </div>
              <div className="stint-end">
                {dnf ? <span style={{ color: "var(--soft)", fontWeight: 700 }}>DNF</span> : `${stops} ${stops === 1 ? "stop" : "stops"}`}
              </div>
            </div>
          );
        })}
        <div className="axis">
          {[1, Math.round(maxLap * 0.25), Math.round(maxLap * 0.5), Math.round(maxLap * 0.75), maxLap].map((lap, i) => (
            <span key={i}>Lap {lap}</span>
          ))}
        </div>
      </div>
    </Card>
  );
}

// ─── Lap Time Predictor ───────────────────────────────────────────────────────
function Seg({ value, onChange, id }) {
  return (
    <div className="seg">
      {["SOFT", "MEDIUM", "HARD"].map((c) => (
        <button key={c} className={value === c ? "on" : ""} onClick={() => onChange(c)} aria-pressed={value === c}>
          {value === c && <motion.span layoutId={id} className="seg-pill" style={{ background: COMPOUND_COLORS[c] }} transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
          <span className="seg-label">{c[0] + c.slice(1).toLowerCase()}</span>
        </button>
      ))}
    </div>
  );
}

function LapTimePredictor({ laps, modelInfo }) {
  const [compound, setCompound] = useState("MEDIUM");
  const [tyreLife, setTyreLife] = useState(15);
  const [lapNumber, setLapNumber] = useState(30);
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(false);

  const baseline = useMemo(() => {
    const times = laps.map((l) => l.LapTimeSeconds).filter(Boolean).sort((a, b) => a - b);
    if (!times.length) return 0;
    return times[Math.floor(times.length * 0.05)];
  }, [laps]);

  const totalLaps = useMemo(() => {
    const lapNums = laps.map((l) => l.LapNumber).filter(Boolean);
    return lapNums.length ? Math.max(...lapNums) : 78;
  }, [laps]);

  // New race: old prediction no longer applies, and the lap slider must fit the new race length
  useEffect(() => {
    setPrediction(null);
    setLapNumber((n) => Math.min(n, totalLaps));
  }, [laps, totalLaps]);

  async function predict() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ compound, tyre_life: tyreLife, lap_number: lapNumber, total_laps: totalLaps, baseline_seconds: baseline });
      setPrediction(await fetchJson(`/predict-laptime?${params}`));
    } catch (e) {
      setPrediction({ error: e.message });
    }
    setLoading(false);
  }

  const delta = prediction?.predictedDelta ?? 0;

  return (
    <div className="two">
      <Card className="beam">
        <div className="model-strip">
          <div>
            <div className="label">XGBoost model</div>
            <div style={{ fontSize: 14, marginTop: 2 }}>Trained on {modelInfo?.trainedOnLaps?.toLocaleString() ?? "—"} laps</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="label">Accuracy</div>
            <div className="tnum" style={{ fontFamily: "var(--display)", fontWeight: 800, color: "var(--red)", fontSize: 18 }}>±{modelInfo?.maeSeconds?.toFixed(2) ?? "—"}s MAE</div>
          </div>
        </div>
        <div className="field">
          <div className="field-h">Tyre compound</div>
          <Seg value={compound} onChange={setCompound} id="pred-seg" />
        </div>
        <div className="field">
          <div className="field-h"><span>Tyre age</span><b>{tyreLife} laps</b></div>
          <input type="range" min={1} max={50} value={tyreLife} onChange={(e) => setTyreLife(Number(e.target.value))} aria-label="Tyre age" />
          <div className="field-scale"><span>Fresh (1)</span><span>Old (50)</span></div>
        </div>
        <div className="field" style={{ marginBottom: 24 }}>
          <div className="field-h"><span>Race lap</span><b>Lap {lapNumber} <span style={{ color: "var(--dim)", fontWeight: 400 }}>of {totalLaps}</span></b></div>
          <input type="range" min={1} max={totalLaps} value={lapNumber} onChange={(e) => setLapNumber(Number(e.target.value))} aria-label="Race lap" />
          <div className="field-scale"><span>Lap 1</span><span>Lap {totalLaps}</span></div>
        </div>
        <button className="btn" onClick={predict} disabled={loading || !baseline}>
          {loading ? "Predicting…" : "Predict lap time"}
        </button>
      </Card>

      <Card style={{ display: "flex", flexDirection: "column" }}>
        <AnimatePresence mode="wait">
          {prediction?.error ? (
            <motion.div key="err" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="section-error">
              <span className="x">!</span><div>Prediction failed<small>{prediction.error}</small></div>
            </motion.div>
          ) : prediction ? (
            <motion.div key="res" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.5, ease }} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ textAlign: "center", padding: "18px 0 8px" }}>
                <div className="label" style={{ marginBottom: 10 }}>Predicted lap time</div>
                <LapTimeTicker value={prediction.predictedSeconds} className="result-time" />
                <div style={{ color: "var(--mute)", fontSize: 14, marginTop: 10 }}>
                  <b style={{ color: delta >= 0 ? "var(--soft)" : "var(--teal)" }}>{delta >= 0 ? "+" : "−"}{Math.abs(delta).toFixed(3)}s</b> {delta >= 0 ? "above" : "below"} race baseline
                </div>
              </div>
              <div className="tiles">
                <div className="tile"><div className="label">Compound</div><div className="v" style={{ display: "flex", gap: 8, alignItems: "center" }}><Tyre c={prediction.compound} size={20} />{prediction.compound[0] + prediction.compound.slice(1).toLowerCase()}</div></div>
                <div className="tile"><div className="label">Tyre age</div><div className="v">{prediction.tyreLife} laps</div></div>
                <div className="tile"><div className="label">Race lap</div><div className="v">Lap {prediction.lapNumber}</div></div>
              </div>
              <div className="note teal">
                Average model error: ±{prediction.modelMAE?.toFixed(2)}s per clean racing lap (measured on laps the model never saw). Out-laps, in-laps and safety-car laps aren't predicted.
              </div>
              <div className="note plain">
                <div className="label" style={{ marginBottom: 4 }}>Tyre degradation</div>
                {prediction.compound === "SOFT" && "Soft tyres degrade fastest — expect significant time loss after lap 15."}
                {prediction.compound === "MEDIUM" && "Medium tyres offer the best balance — degradation is gradual and manageable."}
                {prediction.compound === "HARD" && "Hard tyres are the most durable — minimal degradation but slower initial pace."}
              </div>
            </motion.div>
          ) : (
            <motion.div key="empty" className="placeholder" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div>
                <div className="ghost-lights">{[0, 1, 2, 3, 4].map((i) => <i key={i} />)}</div>
                <div style={{ color: "var(--mute)", marginBottom: 4 }}>Set the inputs, then predict</div>
                <div style={{ fontSize: 13 }}>Uses XGBoost trained on {modelInfo?.trainedOnLaps?.toLocaleString() ?? "thousands of"} laps</div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
    </div>
  );
}

// ─── Strategy Simulator ───────────────────────────────────────────────────────
function StintBar({ label, color, stints, totalLaps }) {
  return (
    <div className="cmp-row">
      <span style={{ color }}>{label}</span>
      <div className="stint-track" style={{ height: 26 }}>
        {stints.map(([c, a, b], i) => {
          const left = ((a - 1) / totalLaps) * 100;
          const width = ((b - a + 1) / totalLaps) * 100;
          return (
            <motion.div key={i} layout className="stint" style={{ left: `${left}%`, width: `${width}%` }} transition={{ type: "spring", stiffness: 260, damping: 30 }}>
              <div style={{ background: COMPOUND_COLORS[c] ?? "#555", color: inkOn(c) }}>{width > 5 ? c[0] : ""}</div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function StrategySimulator({ allDrivers, driverStatus, laps, selectedYear, selectedGp }) {
  const [driver, setDriver] = useState("");
  const [pitLap, setPitLap] = useState(30);
  const [compound1, setCompound1] = useState("MEDIUM");
  const [compound2, setCompound2] = useState("HARD");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const finishers = useMemo(
    () => allDrivers.filter((d) => !driverStatus[d] || driverStatus[d].finished),
    [allDrivers, driverStatus],
  );

  // Keep the selected driver valid for the current race (the dropdown only lists finishers)
  useEffect(() => {
    if (!finishers.includes(driver)) setDriver(finishers[0] ?? "");
  }, [finishers, driver]);

  // A result belongs to one race; drop it when the race changes
  useEffect(() => { setResult(null); }, [selectedYear, selectedGp]);

  const totalLaps = useMemo(() => {
    const lapNums = laps.filter((l) => l.Driver === driver).map((l) => l.LapNumber);
    return lapNums.length ? Math.max(...lapNums) : 78;
  }, [laps, driver]);

  useEffect(() => {
    setPitLap((p) => Math.min(Math.max(p, 1), totalLaps - 1));
  }, [totalLaps]);

  async function simulate() {
    if (!driver) return;
    setLoading(true);
    setResult(null);
    try {
      const params = new URLSearchParams({
        year: selectedYear, gp: selectedGp,
        driver, custom_pit_lap: pitLap,
        custom_compound_1: compound1,
        custom_compound_2: compound2,
      });
      const data = await fetchJson(`/simulate-strategy?${params}`);
      setResult({ ...data, customPitLap: pitLap });
    } catch (e) {
      setResult({ error: e.message });
    }
    setLoading(false);
  }

  const delta = result?.delta ?? 0;
  const fasterByCustom = delta < 0;
  const deltaAbs = Math.abs(delta);
  const stopCount = result?.actualPitLaps?.length ?? 0;

  const comparisonChartData = useMemo(() => {
    if (!result?.actualLaps?.length) return [];
    const customMap = {};
    result.customLaps?.forEach((l) => { customMap[l.lap] = l.predictedSeconds; });
    return result.actualLaps.map((l) => ({ lap: l.lap, Actual: l.predictedSeconds, Custom: customMap[l.lap] ?? null }));
  }, [result]);

  const pick = (v, set, label) => (
    <div>
      <div className="field-h">{label}</div>
      <div className="tyre-pick">
        {["SOFT", "MEDIUM", "HARD"].map((c) => (
          <button key={c} className={v === c ? "on" : ""} onClick={() => set(c)} aria-pressed={v === c} aria-label={`${label}: ${c}`}>
            <Tyre c={c} size={32} />
          </button>
        ))}
      </div>
    </div>
  );

  const verdictColor = fasterByCustom ? "var(--teal)" : "var(--soft)";

  return (
    <Card>
      <div className="sim-controls">
        <div>
          <div className="field-h">Driver</div>
          <Select value={driver} onChange={(e) => setDriver(e.target.value)} label="Driver">
            {finishers.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
        </div>
        {pick(compound1, setCompound1, "Stint 1")}
        {pick(compound2, setCompound2, "Stint 2")}
        <div>
          <div className="field-h"><span>Pit on lap</span><b>{pitLap}</b></div>
          <input type="range" min={1} max={totalLaps - 1} value={pitLap} onChange={(e) => setPitLap(Number(e.target.value))} aria-label="Pit on lap" />
        </div>
        <button className="btn teal inline" onClick={simulate} disabled={loading || !driver}>
          {loading ? "Running…" : "Simulate"}
        </button>
      </div>

      <div style={{ marginTop: 26 }}>
        {result?.actualStints?.length ? (
          <StintBar label="Actual" color="var(--mute)" totalLaps={totalLaps} stints={result.actualStints.map((s) => [s.Compound, s.StartLap, s.EndLap])} />
        ) : null}
        <StintBar label="Custom" color="var(--teal)" totalLaps={totalLaps} stints={[[compound1, 1, pitLap], [compound2, pitLap + 1, totalLaps]]} />
        <div className="axis" style={{ marginLeft: 76, marginRight: 0 }}>
          {[1, Math.round(totalLaps * 0.25), Math.round(totalLaps * 0.5), Math.round(totalLaps * 0.75), totalLaps].map((l, i) => <span key={i}>Lap {l}</span>)}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {result && !result.error && (
          <motion.div key="r" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.5, ease }}>
            <div className="tiles" style={{ marginTop: 24 }}>
              <div className="tile">
                <div className="label">Actual strategy</div>
                <div className="verdict-v tnum" style={{ fontFamily: "var(--display)", fontWeight: 800, fontSize: 22, marginTop: 6 }}>{formatRaceTime(result.actualPredictedTotal)}</div>
                <div className="label" style={{ marginTop: 2 }}>Predicted race time</div>
              </div>
              <div className="tile">
                <div className="label" style={{ color: "var(--teal)" }}>Custom strategy</div>
                <div className="tnum" style={{ fontFamily: "var(--display)", fontWeight: 800, fontSize: 22, marginTop: 6, color: "var(--teal)" }}>{formatRaceTime(result.customPredictedTotal)}</div>
                <div className="label" style={{ marginTop: 2 }}>Predicted race time</div>
              </div>
              <div className="verdict" style={{ background: fasterByCustom ? "rgba(0,210,190,0.08)" : "rgba(255,59,48,0.08)", border: `1px solid ${fasterByCustom ? "rgba(0,210,190,0.3)" : "rgba(255,59,48,0.3)"}` }}>
                <div className="label" style={{ color: verdictColor }}>{fasterByCustom ? "Custom is faster" : "Custom is slower"}</div>
                <div className="d" style={{ color: verdictColor }}>{fasterByCustom ? "−" : "+"}{deltaAbs?.toFixed(1)}s</div>
                <div className="label">vs actual strategy</div>
              </div>
            </div>
            <p className="label" style={{ margin: "12px 0 22px" }}>
              Both totals include {result.pitLossSeconds?.toFixed(1)}s per pit stop (measured from this race's stops) · actual strategy: {stopCount} stop{stopCount === 1 ? "" : "s"}, custom: 1 stop
            </p>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 10 }}>
              <div className="label">Predicted lap times, actual vs custom</div>
              <div className="legend" style={{ padding: 0 }}>
                <span><i style={{ background: "#71717a" }} />Actual</span>
                <span><i style={{ background: "var(--teal)" }} />Custom</span>
                <span><i style={{ background: "repeating-linear-gradient(90deg,#71717a 0 4px,transparent 4px 7px)" }} />Pit stops</span>
              </div>
            </div>
            <div style={{ marginLeft: -16 }}>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={comparisonChartData} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="#17171a" vertical={false} />
                  <XAxis dataKey="lap" {...AXIS} />
                  <YAxis {...AXIS} axisLine={false} width={64} domain={["auto", "auto"]} tickFormatter={formatLapTime} />
                  <Tooltip content={<LapTooltip />} cursor={{ stroke: "#3a3a40" }} />
                  {result.actualPitLaps?.map((lap) => (
                    <ReferenceLine key={lap} x={lap} stroke="#52525b" strokeDasharray="4 4" />
                  ))}
                  <ReferenceLine x={result.customPitLap} stroke="#00d2be" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="Actual" stroke="#71717a" dot={false} strokeWidth={1.75} />
                  <Line type="monotone" dataKey="Custom" stroke="#00d2be" dot={false} strokeWidth={2.25} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {result?.error && <div className="section-error" style={{ marginTop: 20 }}><span className="x">!</span><div>Simulation failed<small>{result.error}</small></div></div>}
      {!result && !loading && (
        <p className="label" style={{ textAlign: "center", margin: "26px 0 4px" }}>Pick a driver and a one-stop plan, then simulate.</p>
      )}
    </Card>
  );
}

// ─── Section nav ──────────────────────────────────────────────────────────────
const SECTIONS = [
  ["overview", "Overview"], ["pace", "Lap times"], ["position", "Positions"], ["tyres", "Tyres"],
  ["predictor", "Predictor"], ["simulator", "Simulator"], ["laps", "Lap detail"],
];

function useActiveSection() {
  const [active, setActive] = useState("overview");
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const els = SECTIONS.map(([id]) => document.getElementById(id)).filter(Boolean);
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-40% 0px -55% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  });
  return active;
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [availableRaces, setAvailableRaces] = useState({});
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedGp, setSelectedGp] = useState("");
  const [racesLoading, setRacesLoading] = useState(true);
  const [racesError, setRacesError] = useState(null);

  const [laps, setLaps] = useState([]);
  const [driverStatus, setDriverStatus] = useState({});
  const [stints, setStints] = useState([]);
  const [positions, setPositions] = useState([]);
  const [raceOverview, setRaceOverview] = useState(null);
  const [modelInfo, setModelInfo] = useState(null);
  const [dataLoading, setDataLoading] = useState(false);

  // Per-section errors
  const [sectionErrors, setSectionErrors] = useState({});

  const [selectedDrivers, setSelectedDrivers] = useState([]);
  const [tableDriver, setTableDriver] = useState(null);
  const [allDrivers, setAllDrivers] = useState([]);
  const [lit, setLit] = useState(0);
  const active = useActiveSection();

  // start-light animation while the calendar loads
  useEffect(() => {
    if (!racesLoading) return;
    const t = setInterval(() => setLit((n) => (n >= 5 ? 0 : n + 1)), 380);
    return () => clearInterval(t);
  }, [racesLoading]);

  useEffect(() => {
    fetchJson("/available-races").then((data) => {
      setAvailableRaces(data);
      const firstYear = Object.keys(data).sort()[0];
      if (firstYear) { setSelectedYear(firstYear); setSelectedGp(data[firstYear][0]); }
    }).catch((e) => setRacesError(e.message)).finally(() => setRacesLoading(false));
    fetchJson("/model-info").then(setModelInfo).catch(() => { });
  }, []);

  useEffect(() => {
    if (!selectedYear || !selectedGp) return;
    // Puts one race's data on screen; returns which sections came back empty
    function showRace(data) {
      const errors = {};
      const raceLaps = Array.isArray(data.laps) ? data.laps : [];
      setLaps(raceLaps);
      if (!raceLaps.length) errors.laps = "No lap data available for this race.";

      const status = data.driverStatus || {};
      setDriverStatus(status);
      setAllDrivers(Object.keys(status).sort());
      if (!Object.keys(status).length) errors.driverStatus = "Driver status unavailable.";
      const driversWithLaps = [...new Set(raceLaps.map((l) => l.Driver))];
      setSelectedDrivers(driversWithLaps.slice(0, 3));
      setTableDriver(driversWithLaps[0] || null);

      const raceStints = Array.isArray(data.stints) ? data.stints : [];
      setStints(raceStints);
      if (!raceStints.length) errors.stints = "Tyre stint data unavailable.";

      const racePositions = Array.isArray(data.positions) ? data.positions : [];
      setPositions(racePositions);
      if (!racePositions.length) errors.positions = "Position data unavailable.";

      setRaceOverview(data.overview?.fastestLap ? data.overview : null);
      if (!data.overview?.fastestLap) errors.overview = "Race overview unavailable.";
      return errors;
    }

    // Abort the previous race's request so a slow response can't overwrite the race now selected
    const controller = new AbortController();
    setDataLoading(true);
    setSectionErrors({});
    const params = `year=${selectedYear}&gp=${encodeURIComponent(selectedGp)}`;
    fetchJson(`/race-data?${params}`, { signal: controller.signal })
      .then((data) => setSectionErrors(showRace(data)))
      .catch((err) => {
        if (err.name === "AbortError") return;
        const failed = showRace({}); // clear the previous race so nothing stale stays on screen
        setSectionErrors(Object.fromEntries(Object.keys(failed).map((k) => [k, `Failed to load race data: ${err.message}`])));
      })
      .finally(() => { if (!controller.signal.aborted) setDataLoading(false); });
    return () => controller.abort();
  }, [selectedYear, selectedGp]);

  function toggleDriver(driver) {
    setSelectedDrivers((prev) =>
      prev.includes(driver) ? prev.filter((d) => d !== driver) : [...prev, driver]
    );
  }

  const colorOf = (d) => DRIVER_COLORS[allDrivers.indexOf(d) % DRIVER_COLORS.length];

  const tableLaps = laps.filter((l) => l.Driver === tableDriver);
  const validTimes = tableLaps.map((l) => l.LapTimeSeconds).filter(Boolean);
  const fastestLap = validTimes.length ? Math.min(...validTimes) : null;
  const avgLap = validTimes.length ? validTimes.reduce((a, b) => a + b, 0) / validTimes.length : null;

  const chartData = useMemo(() => {
    if (!selectedDrivers.length) return [];
    const lapMap = {};
    laps.filter((l) => selectedDrivers.includes(l.Driver)).forEach((l) => {
      const ln = l.LapNumber;
      if (!lapMap[ln]) lapMap[ln] = { LapNumber: ln };
      lapMap[ln][l.Driver] = l.LapTimeSeconds;
    });
    return Object.values(lapMap).sort((a, b) => a.LapNumber - b.LapNumber);
  }, [laps, selectedDrivers]);

  const positionChartData = useMemo(() => {
    if (!selectedDrivers.length) return [];
    const lapMap = {};
    positions.filter((p) => selectedDrivers.includes(p.Driver)).forEach((p) => {
      const ln = p.LapNumber;
      if (!lapMap[ln]) lapMap[ln] = { LapNumber: ln };
      lapMap[ln][p.Driver] = p.Position;
    });
    return Object.values(lapMap).sort((a, b) => a.LapNumber - b.LapNumber);
  }, [positions, selectedDrivers]);

  if (racesLoading || racesError) {
    return (
      <div className="splash grain">
        <div>
          <StartLights lit={racesError ? 0 : lit} />
          {racesError ? (
            <>
              <div style={{ color: "#ff8a80", marginBottom: 6 }}>Couldn't reach the race data server.</div>
              <div className="label">{racesError}</div>
            </>
          ) : (
            <div className="label">Loading race calendar</div>
          )}
        </div>
      </div>
    );
  }

  const years = Object.keys(availableRaces).sort();
  const gpList = availableRaces[selectedYear] || [];
  const gridSize = Math.max(20, allDrivers.length);
  const positionTicks = [...new Set([1, 5, 10, 15, 20, gridSize])];
  const round = gpList.indexOf(selectedGp) + 1;
  const raceLaps = laps.length ? Math.max(...laps.map((l) => l.LapNumber)) : 0;
  const dnfs = allDrivers.filter((d) => driverStatus[d] && !driverStatus[d].finished).length;

  // step through the whole calendar, crossing season boundaries
  const flat = years.flatMap((y) => (availableRaces[y] || []).map((gp) => [y, gp]));
  const idx = flat.findIndex(([y, gp]) => y === selectedYear && gp === selectedGp);
  const go = (d) => { const n = flat[idx + d]; if (n) { setSelectedYear(n[0]); setSelectedGp(n[1]); } };
  const raceKey = `${selectedYear}-${selectedGp}`;
  const [gpName, ...rest] = selectedGp.split(" Grand Prix");

  return (
    <div className="grain">
      <div className="glow" />

      {/* ── top bar ── */}
      <header className="topbar">
        <div className="wrap">
          <div className="topbar-row">
            <a className="brand" href={LANDING_URL}>
              <span className="brand-bar" />
              <span className="brand-name">F1 Analytics</span>
            </a>
            <div className="picker">
              <Select label="Season" value={selectedYear} onChange={(e) => {
                const yr = e.target.value; setSelectedYear(yr);
                const first = availableRaces[yr]?.[0]; if (first) setSelectedGp(first);
              }}>
                {years.map((yr) => <option key={yr} value={yr}>{yr}</option>)}
              </Select>
              <Select label="Grand Prix" value={selectedGp} onChange={(e) => setSelectedGp(e.target.value)}>
                {gpList.map((gp) => <option key={gp} value={gp}>{gp}</option>)}
              </Select>
              <div className="stepper">
                <button className="iconbtn" onClick={() => go(-1)} disabled={idx <= 0} aria-label="Previous race">
                  <svg width="14" height="14" viewBox="0 0 16 16"><path d="M10 3 5 8l5 5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                <button className="iconbtn" onClick={() => go(1)} disabled={idx >= flat.length - 1} aria-label="Next race">
                  <svg width="14" height="14" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </div>
            </div>
          </div>
          <LayoutGroup>
            <nav className="tabs" aria-label="Sections">
              {SECTIONS.map(([id, l]) => (
                <a key={id} href={"#" + id} className={`tab ${active === id ? "on" : ""}`}>
                  {active === id && <motion.span layoutId="tab" className="tab-pill" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                  {l}
                </a>
              ))}
            </nav>
          </LayoutGroup>
        </div>
        {dataLoading && <div className="loadbar"><span /></div>}
      </header>

      <motion.main animate={{ opacity: dataLoading ? 0.45 : 1 }} transition={{ duration: 0.3 }} style={{ pointerEvents: dataLoading ? "none" : "auto" }}>
        {/* ── hero / overview ── */}
        <section id="overview" className="hero">
          <div className="wrap hero-grid">
            <div>
              <div className="eyebrow">Round {round} of {gpList.length} · {selectedYear} season</div>
              <AnimatePresence mode="wait">
                <motion.h1
                  key={raceKey}
                  className="display race-title"
                  initial={{ opacity: 0, y: 30, filter: "blur(8px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -20, filter: "blur(8px)" }}
                  transition={{ duration: 0.6, ease }}
                >
                  {gpName}{rest.length ? " Grand Prix" : ""}
                  <span className="yr">{selectedYear}</span>
                </motion.h1>
              </AnimatePresence>
              {!dataLoading && laps.length > 0 && (
                <div className="chips-meta">
                  <span className="meta"><b>{raceLaps}</b> laps</span>
                  <span className="meta"><b>{allDrivers.length}</b> drivers</span>
                  <span className="meta"><b>{allDrivers.length - dnfs}</b> classified</span>
                  {dnfs > 0 && <span className="meta"><b style={{ color: "var(--soft)" }}>{dnfs}</b> DNF</span>}
                </div>
              )}
            </div>
            {sectionErrors.overview ? (
              <SectionError message={sectionErrors.overview} />
            ) : (
              <div className="hero-cards" key={raceKey}>
                <FastestLapCard fastestLap={raceOverview?.fastestLap} />
                <Podium podium={raceOverview?.podium} />
              </div>
            )}
          </div>
        </section>

        <div className="wrap">
          {/* ── lap times ── */}
          <section id="pace" className="section" style={{ paddingTop: 24 }}>
            <Reveal>
              <SectionHead
                kicker="Lap time comparison"
                title="Who was quick, and when."
                sub="Pick drivers to compare. The same selection drives the position chart too."
              />
            </Reveal>
            {sectionErrors.laps ? <SectionError message={sectionErrors.laps} /> : (
              <Reveal delay={0.05}>
                <div className="chips" style={{ marginBottom: 16 }}>
                  {allDrivers.map((driver) => (
                    <DriverChip key={driver} driver={driver} color={colorOf(driver)} active={selectedDrivers.includes(driver)}
                      dnf={driverStatus[driver] && !driverStatus[driver].finished} onClick={() => toggleDriver(driver)} />
                  ))}
                  <div className="chip-actions">
                    <button className="textbtn" onClick={() => setSelectedDrivers([...new Set(laps.map((l) => l.Driver))].slice(0, 3))}>Reset</button>
                    <button className="textbtn" onClick={() => setSelectedDrivers([])}>Clear</button>
                  </div>
                </div>
                <Card pad={false} className="chart-card">
                  <Legend drivers={selectedDrivers} colorOf={colorOf} />
                  {selectedDrivers.length === 0 ? <div className="empty">Select at least one driver.</div> : (
                    <ResponsiveContainer width="100%" height={420}>
                      <LineChart data={chartData} margin={{ top: 10, right: 18, bottom: 6, left: 6 }}>
                        <CartesianGrid stroke="#17171a" vertical={false} />
                        <XAxis dataKey="LapNumber" {...AXIS} label={{ value: "Lap", position: "insideBottomRight", offset: -2, fill: "#52525b", fontSize: 12 }} />
                        <YAxis {...AXIS} axisLine={false} width={70} domain={["auto", "auto"]} tickFormatter={formatLapTime} />
                        <Tooltip content={<LapTooltip />} cursor={{ stroke: "#3a3a40" }} />
                        {selectedDrivers.map((driver) => (
                          <Line key={driver} type="monotone" dataKey={driver} stroke={colorOf(driver)} dot={false} strokeWidth={2.25} connectNulls={false} activeDot={{ r: 4, strokeWidth: 0 }} />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </Card>
              </Reveal>
            )}
          </section>

          {/* ── positions ── */}
          <section id="position" className="section">
            <Reveal>
              <SectionHead kicker="Race position" title="The race, lap by lap." sub="Dips show pit stops, climbs show overtakes." />
            </Reveal>
            {sectionErrors.positions ? <SectionError message={sectionErrors.positions} /> : (
              <Reveal delay={0.05}>
                <Card pad={false} className="chart-card">
                  <Legend drivers={selectedDrivers} colorOf={colorOf} />
                  {selectedDrivers.length === 0 ? <div className="empty">Select at least one driver above.</div> : (
                    <ResponsiveContainer width="100%" height={420}>
                      <LineChart data={positionChartData} margin={{ top: 10, right: 18, bottom: 6, left: 6 }}>
                        <CartesianGrid stroke="#17171a" vertical={false} />
                        <XAxis dataKey="LapNumber" {...AXIS} />
                        <YAxis {...AXIS} axisLine={false} width={44} reversed domain={[1, gridSize]} ticks={positionTicks} tickFormatter={(v) => "P" + v} />
                        <Tooltip content={<PosTooltip />} cursor={{ stroke: "#3a3a40" }} />
                        {selectedDrivers.map((driver) => (
                          <Line key={driver} type="stepAfter" dataKey={driver} stroke={colorOf(driver)} dot={false} strokeWidth={2.25} connectNulls={false} activeDot={{ r: 4, strokeWidth: 0 }} />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </Card>
              </Reveal>
            )}
          </section>

          {/* ── tyres ── */}
          <section id="tyres" className="section">
            <Reveal>
              <SectionHead
                kicker="Tire strategy"
                title="Every stint, every driver."
                sub="Each bar is a stint. Hover for compound and lap range."
                right={
                  <div className="tyre-legend">
                    {["SOFT", "MEDIUM", "HARD"].map((c) => <span key={c}><Tyre c={c} size={20} />{c[0] + c.slice(1).toLowerCase()}</span>)}
                  </div>
                }
              />
            </Reveal>
            {sectionErrors.stints ? <SectionError message={sectionErrors.stints} /> : (
              <StintChart stints={stints} allDrivers={allDrivers} driverStatus={driverStatus} raceKey={raceKey} />
            )}
          </section>

          {/* ── predictor ── */}
          <section id="predictor" className="section">
            <Reveal>
              <SectionHead
                kicker="AI lap time predictor"
                title="Ask the model."
                sub={`XGBoost trained on ${modelInfo?.trainedOnLaps?.toLocaleString() ?? "thousands of"} laps. Predict a lap time for any compound, tyre age and lap number in this race.`}
              />
            </Reveal>
            <Reveal delay={0.05}>
              <LapTimePredictor laps={laps} modelInfo={modelInfo} />
            </Reveal>
          </section>

          {/* ── simulator ── */}
          <section id="simulator" className="section">
            <Reveal>
              <SectionHead kicker="Pit stop strategy simulator" title="Rewrite a strategy." sub="Compare a driver's actual strategy against a one-stop plan of your own, powered by the same model." />
            </Reveal>
            <Reveal delay={0.05}>
              <StrategySimulator allDrivers={allDrivers} driverStatus={driverStatus} laps={laps} selectedYear={selectedYear} selectedGp={selectedGp} />
            </Reveal>
          </section>

          {/* ── lap detail ── */}
          <section id="laps" className="section">
            <Reveal>
              <SectionHead kicker="Driver lap detail" title="Every lap, on the record." />
            </Reveal>
            {sectionErrors.laps ? <SectionError message={sectionErrors.laps} /> : (
              <Reveal delay={0.05}>
                <div className="chips" style={{ marginBottom: 16 }}>
                  {allDrivers.map((driver) => (
                    <DriverChip key={driver} driver={driver} color={colorOf(driver)} active={tableDriver === driver}
                      dnf={driverStatus[driver] && !driverStatus[driver].finished} onClick={() => setTableDriver(driver)} />
                  ))}
                </div>
                <div className="stats">
                  {fastestLap && <Card className="stat"><div className="label">Fastest lap · {tableDriver}</div><div className="v" style={{ color: "var(--red)" }}>{formatLapTime(fastestLap)}</div></Card>}
                  {avgLap && <Card className="stat"><div className="label">Average lap · {tableDriver}</div><div className="v">{formatLapTime(avgLap)}</div></Card>}
                  {tableLaps.length > 0 && <Card className="stat"><div className="label">Laps completed</div><div className="v">{tableLaps.length}</div></Card>}
                  {driverStatus[tableDriver] && !driverStatus[tableDriver].finished && (
                    <Card className="dnf-card">DNF — {driverStatus[tableDriver].status}</Card>
                  )}
                </div>
                <Card pad={false}>
                  {tableLaps.length === 0 ? (
                    <div className="empty">
                      No lap data for {tableDriver}
                      {driverStatus[tableDriver] && !driverStatus[tableDriver].finished && <span style={{ color: "#ff8a80", marginLeft: 8 }}>({driverStatus[tableDriver].status})</span>}
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr><th>Lap</th><th>Lap time</th><th>Compound</th><th>Tyre life</th><th className="num">Δ fastest</th></tr>
                        </thead>
                        <tbody>
                          {tableLaps.map((lap, i) => {
                            const delta = fastestLap ? (lap.LapTimeSeconds - fastestLap).toFixed(3) : null;
                            const isFastest = lap.LapTimeSeconds === fastestLap;
                            return (
                              <tr key={i} className={isFastest ? "best" : ""}>
                                <td style={{ color: "var(--dim)" }}>{lap.LapNumber}</td>
                                <td style={isFastest ? { color: "var(--red-hot)", fontWeight: 700 } : undefined}>
                                  {formatLapTime(lap.LapTimeSeconds)}
                                  {isFastest && <span className="best-tag">Fastest</span>}
                                </td>
                                <td><span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><Tyre c={lap.Compound} size={20} />{lap.Compound ? lap.Compound[0] + lap.Compound.slice(1).toLowerCase() : "—"}</span></td>
                                <td style={{ color: "var(--mute)" }}>{lap.TyreLife} laps</td>
                                <td className="num" style={{ color: isFastest ? "var(--red-hot)" : "var(--dim)" }}>{isFastest ? "—" : `+${delta}s`}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              </Reveal>
            )}
          </section>
        </div>
      </motion.main>

      <footer>
        <div className="wrap">
          <span>An independent fan-made analytics project. Not affiliated with Formula 1 or any team.</span>
          <a href={LANDING_URL}>About F1 Analytics</a>
        </div>
      </footer>
    </div>
  );
}
