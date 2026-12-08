import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { fetchJson } from "./api";
import {
  COMPOUND_COLORS, inkOn, formatLapTime, formatRaceTime, ease,
  Card, Tilt, LapTimeTicker, Tyre, SectionError, DriverChip,
  Select,
} from "./ui";

export const LANDING_URL = "/"; // landing page is served at the site root (see vercel.json)
const AXIS = { stroke: "#1f1f23", tick: { fill: "#71717a", fontSize: 12, fontFamily: "Inter" }, tickLine: false };

// ─── Charts ───────────────────────────────────────────────────────────────────
export function LapTooltip({ active, payload, label }) {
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

export function PosTooltip({ active, payload, label }) {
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

export function Legend({ drivers, colorOf }) {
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

export function Podium({ podium }) {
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

export function FastestLapCard({ fastestLap }) {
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
export function StintChart({ stints, allDrivers, driverStatus, raceKey }) {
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
export function Seg({ value, onChange, id }) {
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

export function LapTimePredictor({ laps, modelInfo }) {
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

export function StrategySimulator({ allDrivers, driverStatus, laps, selectedYear, selectedGp }) {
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

// ─── Monitor panels (one per pit-wall screen) ────────────────────────────────
export function OverviewPanel({ r }) {
  const raceLaps = r.laps.length ? Math.max(...r.laps.map((l) => l.LapNumber)) : 0;
  const dnfs = r.allDrivers.filter((d) => r.driverStatus[d] && !r.driverStatus[d].finished).length;
  if (r.sectionErrors.overview) return <SectionError message={r.sectionErrors.overview} />;
  return (
    <div className="ov">
      <div>
        <div className="eyebrow">Round {r.round} of {r.roundsInSeason} · {r.selectedYear} season</div>
        <h2 className="display race-title">{r.selectedGp}<span className="yr">{r.selectedYear}</span></h2>
        <div className="chips-meta">
          <span className="meta"><b>{raceLaps}</b> laps</span>
          <span className="meta"><b>{r.allDrivers.length}</b> drivers</span>
          <span className="meta"><b>{r.allDrivers.length - dnfs}</b> classified</span>
          {dnfs > 0 && <span className="meta"><b style={{ color: "var(--soft)" }}>{dnfs}</b> DNF</span>}
        </div>
      </div>
      <div className="hero-cards">
        <FastestLapCard fastestLap={r.raceOverview?.fastestLap} />
        <Podium podium={r.raceOverview?.podium} />
      </div>
    </div>
  );
}

function DriverPicker({ r }) {
  return (
    <div className="chips" style={{ marginBottom: 14 }}>
      {r.allDrivers.map((driver) => (
        <DriverChip key={driver} driver={driver} color={r.colorOf(driver)} active={r.selectedDrivers.includes(driver)}
          dnf={r.driverStatus[driver] && !r.driverStatus[driver].finished} onClick={() => r.toggleDriver(driver)} />
      ))}
      <div className="chip-actions">
        <button className="textbtn" onClick={r.resetDrivers}>Reset</button>
        <button className="textbtn" onClick={() => r.setSelectedDrivers([])}>Clear</button>
      </div>
    </div>
  );
}

export function LapTimesPanel({ r }) {
  if (r.sectionErrors.laps) return <SectionError message={r.sectionErrors.laps} />;
  return (
    <>
      <p className="sec-sub" style={{ margin: "0 0 16px" }}>Pick drivers to compare. The same selection drives the positions screen.</p>
      <DriverPicker r={r} />
      <Card pad={false} className="chart-card">
        <Legend drivers={r.selectedDrivers} colorOf={r.colorOf} />
        {r.selectedDrivers.length === 0 ? <div className="empty">Select at least one driver.</div> : (
          <ResponsiveContainer width="100%" height={400}>
            <LineChart data={r.chartData} margin={{ top: 10, right: 18, bottom: 6, left: 6 }}>
              <CartesianGrid stroke="#17171a" vertical={false} />
              <XAxis dataKey="LapNumber" {...AXIS} />
              <YAxis {...AXIS} axisLine={false} width={70} domain={["auto", "auto"]} tickFormatter={formatLapTime} />
              <Tooltip content={<LapTooltip />} cursor={{ stroke: "#3a3a40" }} />
              {r.selectedDrivers.map((driver) => (
                <Line key={driver} type="monotone" dataKey={driver} stroke={r.colorOf(driver)} dot={false} strokeWidth={2.25} connectNulls={false} isAnimationActive={false} activeDot={{ r: 4, strokeWidth: 0 }} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </Card>
    </>
  );
}

export function PositionsPanel({ r }) {
  if (r.sectionErrors.positions) return <SectionError message={r.sectionErrors.positions} />;
  const gridSize = Math.max(20, r.allDrivers.length);
  const ticks = [...new Set([1, 5, 10, 15, 20, gridSize])];
  return (
    <>
      <p className="sec-sub" style={{ margin: "0 0 16px" }}>Position every lap. Dips show pit stops, climbs show overtakes.</p>
      <DriverPicker r={r} />
      <Card pad={false} className="chart-card">
        <Legend drivers={r.selectedDrivers} colorOf={r.colorOf} />
        {r.selectedDrivers.length === 0 ? <div className="empty">Select at least one driver.</div> : (
          <ResponsiveContainer width="100%" height={400}>
            <LineChart data={r.positionChartData} margin={{ top: 10, right: 18, bottom: 6, left: 6 }}>
              <CartesianGrid stroke="#17171a" vertical={false} />
              <XAxis dataKey="LapNumber" {...AXIS} />
              <YAxis {...AXIS} axisLine={false} width={44} reversed domain={[1, gridSize]} ticks={ticks} tickFormatter={(v) => "P" + v} />
              <Tooltip content={<PosTooltip />} cursor={{ stroke: "#3a3a40" }} />
              {r.selectedDrivers.map((driver) => (
                <Line key={driver} type="stepAfter" dataKey={driver} stroke={r.colorOf(driver)} dot={false} strokeWidth={2.25} connectNulls={false} isAnimationActive={false} activeDot={{ r: 4, strokeWidth: 0 }} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </Card>
    </>
  );
}

export function TyresPanel({ r }) {
  if (r.sectionErrors.stints) return <SectionError message={r.sectionErrors.stints} />;
  return (
    <>
      <div className="sec-head" style={{ marginBottom: 14 }}>
        <p className="sec-sub" style={{ margin: 0 }}>Each bar is a stint. Hover for compound and lap range.</p>
        <div className="tyre-legend">
          {["SOFT", "MEDIUM", "HARD"].map((c) => <span key={c}><Tyre c={c} size={20} />{c[0] + c.slice(1).toLowerCase()}</span>)}
        </div>
      </div>
      <StintChart stints={r.stints} allDrivers={r.allDrivers} driverStatus={r.driverStatus} raceKey={r.raceKey} />
    </>
  );
}

export function PredictorPanel({ r }) {
  return (
    <>
      <p className="sec-sub" style={{ margin: "0 0 16px" }}>XGBoost trained on {r.modelInfo?.trainedOnLaps?.toLocaleString() ?? "thousands of"} laps. Predict a lap time for any compound, tyre age and lap number in this race.</p>
      <LapTimePredictor laps={r.laps} modelInfo={r.modelInfo} />
    </>
  );
}

export function SimulatorPanel({ r }) {
  return (
    <>
      <p className="sec-sub" style={{ margin: "0 0 16px" }}>Compare a driver's actual strategy against a one-stop plan of your own, powered by the same model.</p>
      <StrategySimulator allDrivers={r.allDrivers} driverStatus={r.driverStatus} laps={r.laps} selectedYear={r.selectedYear} selectedGp={r.selectedGp} />
    </>
  );
}

export function LapDetailPanel({ r }) {
  if (r.sectionErrors.laps) return <SectionError message={r.sectionErrors.laps} />;
  const d = r.tableDriver;
  const tableLaps = r.laps.filter((l) => l.Driver === d);
  const valid = tableLaps.map((l) => l.LapTimeSeconds).filter(Boolean);
  const fastest = valid.length ? Math.min(...valid) : null;
  const avg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
  const st = r.driverStatus[d];
  return (
    <>
      <div className="chips" style={{ marginBottom: 14 }}>
        {r.allDrivers.map((driver) => (
          <DriverChip key={driver} driver={driver} color={r.colorOf(driver)} active={d === driver}
            dnf={r.driverStatus[driver] && !r.driverStatus[driver].finished} onClick={() => r.setTableDriver(driver)} />
        ))}
      </div>
      <div className="stats">
        {fastest && <Card className="stat"><div className="label">Fastest lap · {d}</div><div className="v" style={{ color: "var(--red)" }}>{formatLapTime(fastest)}</div></Card>}
        {avg && <Card className="stat"><div className="label">Average lap · {d}</div><div className="v">{formatLapTime(avg)}</div></Card>}
        {tableLaps.length > 0 && <Card className="stat"><div className="label">Laps completed</div><div className="v">{tableLaps.length}</div></Card>}
        {st && !st.finished && <Card className="dnf-card">DNF — {st.status}</Card>}
      </div>
      <Card pad={false}>
        {tableLaps.length === 0 ? (
          <div className="empty">No lap data for {d}{st && !st.finished && <span style={{ color: "#ff8a80", marginLeft: 8 }}>({st.status})</span>}</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Lap</th><th>Lap time</th><th>Compound</th><th>Tyre life</th><th className="num">Δ fastest</th></tr></thead>
              <tbody>
                {tableLaps.map((lap, i) => {
                  const isF = lap.LapTimeSeconds === fastest;
                  return (
                    <tr key={i} className={isF ? "best" : ""}>
                      <td style={{ color: "var(--dim)" }}>{lap.LapNumber}</td>
                      <td style={isF ? { color: "var(--red-hot)", fontWeight: 700 } : undefined}>{formatLapTime(lap.LapTimeSeconds)}{isF && <span className="best-tag">Fastest</span>}</td>
                      <td><span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><Tyre c={lap.Compound} size={20} />{lap.Compound ? lap.Compound[0] + lap.Compound.slice(1).toLowerCase() : "—"}</span></td>
                      <td style={{ color: "var(--mute)" }}>{lap.TyreLife} laps</td>
                      <td className="num" style={{ color: isF ? "var(--red-hot)" : "var(--dim)" }}>{isF ? "—" : `+${(lap.LapTimeSeconds - fastest).toFixed(3)}s`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

export const SCREENS = [
  { id: "overview", title: "Race overview", Panel: OverviewPanel },
  { id: "pace", title: "Lap times", Panel: LapTimesPanel },
  { id: "position", title: "Race position", Panel: PositionsPanel },
  { id: "tyres", title: "Tire strategy", Panel: TyresPanel },
  { id: "predictor", title: "AI lap time predictor", Panel: PredictorPanel },
  { id: "simulator", title: "Strategy simulator", Panel: SimulatorPanel },
  { id: "laps", title: "Driver lap detail", Panel: LapDetailPanel },
];
