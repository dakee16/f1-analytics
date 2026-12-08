import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { fetchJson } from "./api";
import { StartLights, Select, ease } from "./ui";
import { teamColors, teamOf, TYRES } from "./teams";
import { SCREENS, LANDING_URL } from "./features";
import { makeCircuit, circuitIdFor } from "./pitwall/world";
import * as sfx from "./sfx";

const PitwallScene = lazy(() => import("./pitwall/Scene"));
const SCREEN_IDS = SCREENS.map((s) => s.id); // stable: the monitors build their textures from this list

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch { return false; }
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 90; };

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
  const [sectionErrors, setSectionErrors] = useState({});

  const [selectedDrivers, setSelectedDrivers] = useState([]);
  const [tableDriver, setTableDriver] = useState(null);
  const [allDrivers, setAllDrivers] = useState([]);
  const [lit, setLit] = useState(0);

  // pit wall view state
  const [gl] = useState(hasWebGL);
  const [mode, setMode] = useState(() => (window.location.hash === "#pitwall" ? "pov" : "aerial")); // aerial → dive → pov ⇄ focus, rise → aerial
  const [focus, setFocus] = useState(null);
  const [open, setOpen] = useState(null); // index of the screen whose panel is open
  const [hovered, setHovered] = useState(null);
  const [replayLap, setReplayLap] = useState(0);
  const [speed, setSpeed] = useState(20);
  const [gapMode, setGapMode] = useState("leader"); // tower: gap to the leader or interval to the car ahead
  const [paused, setPaused] = useState(false);
  const live = useRef({ cars: [], t: 0 }); // written by the 3D scene every frame
  const [order, setOrder] = useState([]);
  const [follow, setFollow] = useState(null);
  const [sound, setSound] = useState(sfx.isEnabled());
  useEffect(() => sfx.onChange(setSound), []);

  // ── race start: five lights, one per beat, then lights out and the field launches ──
  const hold = useRef(true);
  const [lights, setLights] = useState(-1);
  const lightTimers = useRef([]);
  const startSfx = useRef({ wait: () => { }, grid: null });
  const [awaitTap, setAwaitTap] = useState(false); // sound is on but the browser hasn't allowed audio yet
  const stopStart = () => {
    lightTimers.current.forEach(clearTimeout);
    lightTimers.current = [];
    startSfx.current.wait();
    startSfx.current.grid?.cancel();
    startSfx.current = { wait: () => { }, grid: null };
  };
  const onRaceStart = useCallback(() => {
    stopStart();
    hold.current = true;
    setLights(0);
    const T = (ms, f) => lightTimers.current.push(setTimeout(f, ms));
    // a real start: the lights come on one a second, then go out after a random pause
    const run = () => {
      setAwaitTap(false);
      const revs = () => { if (!startSfx.current.grid) startSfx.current.grid = sfx.grid(); };
      T(300, revs);
      for (let i = 1; i <= 5; i++) T(300 + i * 1000, () => { setLights(i); sfx.beep(i === 5 ? 880 : 760); if (i < 5) revs(); });
      T(5300 + 400 + Math.random() * 1800, () => {
        setLights(-1); hold.current = false;
        if (startSfx.current.grid) startSfx.current.grid.go(); else sfx.launch();
        startSfx.current.grid = null;
      });
    };
    if (sfx.needsGesture()) { setAwaitTap(true); startSfx.current.wait = sfx.afterUnlock(run); }
    else run();
  }, []); // eslint-disable-line
  useEffect(() => () => stopStart(), []); // eslint-disable-line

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
    const controller = new AbortController();
    setDataLoading(true);
    setSectionErrors({});
    const params = `year=${selectedYear}&gp=${encodeURIComponent(selectedGp)}`;
    fetchJson(`/race-data?${params}`, { signal: controller.signal })
      .then((data) => setSectionErrors(showRace(data)))
      .catch((err) => {
        if (err.name === "AbortError") return;
        const failed = showRace({});
        setSectionErrors(Object.fromEntries(Object.keys(failed).map((k) => [k, `Failed to load race data: ${err.message}`])));
      })
      .finally(() => { if (!controller.signal.aborted) setDataLoading(false); });
    return () => controller.abort();
  }, [selectedYear, selectedGp]);

  const toggleDriver = (driver) =>
    setSelectedDrivers((prev) => (prev.includes(driver) ? prev.filter((d) => d !== driver) : [...prev, driver]));
  const resetDrivers = () => setSelectedDrivers([...new Set(laps.map((l) => l.Driver))].slice(0, 3));
  // real team colours; in charts the second driver of a team gets a lighter shade so teammates stay apart
  const carColors = useMemo(() => {
    const rnd = (availableRaces[selectedYear] || []).indexOf(selectedGp) + 1;
    return teamColors(allDrivers, selectedYear, rnd);
  }, [allDrivers, selectedYear, selectedGp, availableRaces]);
  const chartColors = useMemo(() => {
    const rnd = (availableRaces[selectedYear] || []).indexOf(selectedGp) + 1, seen = new Set(), out = {};
    allDrivers.forEach((d) => {
      const t = teamOf(d, selectedYear, rnd) || d;
      out[d] = seen.has(t) ? lighten(carColors[d], 0.45) : carColors[d];
      seen.add(t);
    });
    return out;
  }, [allDrivers, carColors, selectedYear, selectedGp, availableRaces]);
  const colorOf = useCallback((d) => chartColors[d] || "#888", [chartColors]);

  const chartData = useMemo(() => {
    const m = {};
    laps.filter((l) => selectedDrivers.includes(l.Driver)).forEach((l) => {
      (m[l.LapNumber] ??= { LapNumber: l.LapNumber })[l.Driver] = l.LapTimeSeconds;
    });
    return Object.values(m).sort((a, b) => a.LapNumber - b.LapNumber);
  }, [laps, selectedDrivers]);

  const positionChartData = useMemo(() => {
    const m = {};
    positions.filter((p) => selectedDrivers.includes(p.Driver)).forEach((p) => {
      (m[p.LapNumber] ??= { LapNumber: p.LapNumber })[p.Driver] = p.Position;
    });
    return Object.values(m).sort((a, b) => a.LapNumber - b.LapNumber);
  }, [positions, selectedDrivers]);

  const totalLaps = laps.length ? Math.max(...laps.map((l) => l.LapNumber)) : 0;

  // ── race replay: every car placed by its real cumulative lap times ──
  const replay = useMemo(() => {
    if (!laps.length) return null;
    const lap1 = {};
    positions.filter((p) => p.LapNumber === 1).forEach((p) => (lap1[p.Driver] = p.Position));
    const drivers = allDrivers.map((d, i) => {
      const own = laps.filter((l) => l.Driver === d).sort((a, b) => a.LapNumber - b.LapNumber);
      const med = median(own.map((l) => l.LapTimeSeconds).filter(Boolean));
      const times = own.map((l) => l.LapTimeSeconds || med);
      let acc = 0;
      const cum = times.map((x) => (acc += x));
      const st = driverStatus[d];
      // a new stint starting on lap N means the car pitted at the end of lap N − 1
      const pits = new Set(stints.filter((x) => x.Driver === d).sort((a, b) => a.StartLap - b.StartLap).slice(1).map((x) => x.StartLap - 1));
      const tyres = own.map((l) => (TYRES[l.Compound] ? l.Compound : "UNKNOWN"));
      return { code: d, color: carColors[d] || "#888", tyres, times, cum, pits, dnf: !!(st && !st.finished), grid: (lap1[d] ?? i + 1) - 1, lane: ((i % 5) - 2) * 0.9 };
    }).filter((d) => d.times.length);
    return { drivers, totalLaps, end: Math.max(...drivers.map((d) => d.cum[d.cum.length - 1] || 0)) };
  }, [laps, positions, stints, allDrivers, driverStatus, carColors, totalLaps]);

  const circuit = useMemo(() => makeCircuit(circuitIdFor(selectedGp, selectedYear)), [selectedGp, selectedYear]);

  const years = Object.keys(availableRaces).sort();
  const gpList = availableRaces[selectedYear] || [];
  const round = gpList.indexOf(selectedGp) + 1;
  const raceKey = `${selectedYear}-${selectedGp}`;

  // ── what each monitor shows ──
  const screenData = useMemo(() => {
    const series = (getter) => selectedDrivers.slice(0, 4).map((d) => ({ driver: d, color: colorOf(d), pts: getter(d) }));
    const podium = {};
    raceOverview?.podium?.forEach((p) => (podium[p.ClassifiedPosition] = p.Abbreviation));
    const simDriver = allDrivers.find((d) => !driverStatus[d] || driverStatus[d].finished);
    return {
      year: selectedYear, gp: selectedGp, round, totalLaps, replayLap,
      fastest: raceOverview?.fastestLap, podium, model: modelInfo,
      paceSeries: series((d) => laps.filter((l) => l.Driver === d && l.LapTimeSeconds).map((l) => [l.LapNumber, l.LapTimeSeconds])),
      posSeries: series((d) => positions.filter((p) => p.Driver === d).map((p) => [p.LapNumber, p.Position])),
      stintRows: allDrivers.map((d) => ({ d, s: stints.filter((s) => s.Driver === d) })).filter((r) => r.s.length),
      simDriver, simActual: stints.filter((s) => s.Driver === simDriver).map((s) => [s.Compound, s.StartLap, s.EndLap]),
      tableDriver, tableLaps: laps.filter((l) => l.Driver === tableDriver),
    };
  }, [selectedYear, selectedGp, round, totalLaps, replayLap, raceOverview, modelInfo, laps, positions, stints, selectedDrivers, allDrivers, driverStatus, tableDriver, colorOf]);

  const r = {
    laps, stints, positions, driverStatus, allDrivers, raceOverview, modelInfo, selectedYear, selectedGp,
    sectionErrors, selectedDrivers, setSelectedDrivers, toggleDriver, resetDrivers, tableDriver, setTableDriver,
    colorOf, chartData, positionChartData, round, roundsInSeason: gpList.length, raceKey,
  };

  // ── navigation between views ──
  const openScreen = useCallback((i) => {
    if (!gl) { setOpen(i); return; }
    setFocus(i);
    setMode("focus");
    sfx.click(0.1); sfx.whoosh(0.55, 700, 3200, 0.1);
    setHovered(null);
    document.body.style.cursor = "";
    setTimeout(() => setOpen(i), 520);
  }, [gl]);
  const closeScreen = useCallback(() => { sfx.whoosh(0.45, 2600, 500, 0.08); setOpen(null); if (gl) { setMode("pov"); setFocus(null); } }, [gl]);
  const step = (d) => { sfx.click(0.08, 1400); const n = (open + d + SCREENS.length) % SCREENS.length; setOpen(n); setFocus(n); };

  // camera move sounds
  useEffect(() => {
    if (mode === "dive") sfx.whoosh(5.2, 180, 1900, 0.13);
    if (mode === "rise") sfx.whoosh(3.6, 1600, 220, 0.11);
    if (mode === "follow") sfx.whoosh(1.6, 300, 2200, 0.11);
  }, [mode, follow]);

  // timing tower: read the replay state a few times a second
  useEffect(() => {
    const id = setInterval(() => {
      const cars = live.current.cars.filter((c) => c && c.code);
      if (!cars.length) return;
      setOrder([...cars].sort((a, b) => (a.out - b.out) || (b.prog - a.prog)).map((c) => ({
        code: c.code, color: c.color, out: c.out, pit: c.inPit, lapsDown: c.lapsDown, gap: c.gap, leader: c.leader, finished: c.finished,
        int: c.int, lapsInt: c.lapsInt, tyre: c.tyre,
      })));
    }, 400);
    return () => clearInterval(id);
  }, []);
  useEffect(() => { live.current.cars = []; setFollow(null); setMode((m) => (m === "follow" ? "aerial" : m)); }, [replay]);

  // first dive starts by itself once the race is on screen
  useEffect(() => {
    if (!racesLoading && gl && mode === "aerial") {
      const t = setTimeout(() => setMode((m) => (m === "aerial" ? "dive" : m)), 3800);
      return () => clearTimeout(t);
    }
  }, [racesLoading, gl]); // eslint-disable-line

  useEffect(() => {
    const k = (e) => {
      if (e.target.closest?.("input, select, textarea")) return;
      if (e.key === "Escape" && open != null) closeScreen();
      const n = Number(e.key);
      if (n >= 1 && n <= SCREENS.length && (mode === "pov" || open != null || !gl)) openScreen(n - 1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, mode, gl, openScreen, closeScreen]);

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

  const flat = years.flatMap((y) => (availableRaces[y] || []).map((gp) => [y, gp]));
  const idx = flat.findIndex(([y, gp]) => y === selectedYear && gp === selectedGp);
  const go = (d) => { const n = flat[idx + d]; if (n) { setSelectedYear(n[0]); setSelectedGp(n[1]); } };
  const OpenPanel = open != null ? SCREENS[open].Panel : null;
  const leaderLap = Math.max(1, replayLap);

  return (
    <div className="pw grain">
      {/* ── 3D world ── */}
      {gl ? (
        <div className="stage" aria-hidden={open != null}>
          <Suspense fallback={null}>
            <PitwallScene
              circuit={circuit} mode={mode} focus={focus} onArrive={setMode}
              screenIds={SCREEN_IDS} screenData={screenData}
              hovered={hovered} onHover={setHovered} onSelect={openScreen}
              replay={replay} speed={speed} paused={paused} onTick={setReplayLap} live={live} follow={follow}
              hold={hold} onRaceStart={onRaceStart}
            />
          </Suspense>
        </div>
      ) : (
        <div className="flat-wall">
          {SCREENS.map((s, i) => (
            <button key={s.id} className="flat-mon" onClick={() => openScreen(i)}><span>{i + 1}</span>{s.title}</button>
          ))}
        </div>
      )}

      {/* ── HUD ── */}
      <header className="hud-top">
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
          <button className="iconbtn" onClick={() => setSound(sfx.setEnabled(!sound) ?? !sound)} aria-label={sound ? "Mute sound" : "Turn sound on"} aria-pressed={sound} title={sound ? "Sound on" : "Sound off"}>
            {sound
              ? <svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 6h2.5L8 3v10L4.5 10H2z" fill="currentColor" /><path d="M10.5 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6.5 6.5 0 0 1 0 9" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" /></svg>
              : <svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 6h2.5L8 3v10L4.5 10H2z" fill="currentColor" /><path d="M11 6l4 4M15 6l-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>}
          </button>
        </div>
        {dataLoading && <div className="loadbar"><span /></div>}
      </header>

      {gl && (
        <div className="hud-views">
          <button className={`viewbtn ${mode === "aerial" || mode === "rise" ? "on" : ""}`} disabled={mode === "dive" || mode === "rise"}
            onClick={() => { setOpen(null); setFocus(null); setFollow(null); setMode(mode === "follow" ? "aerial" : "rise"); }}>Aerial view</button>
          <button className={`viewbtn ${(mode === "pov" || mode === "focus" || mode === "dive") ? "on" : ""}`} disabled={mode === "dive" || mode === "rise"}
            onClick={() => { setFollow(null); if (mode === "aerial") setMode("dive"); else if (mode === "follow") setMode("pov"); else closeScreen(); }}>Pit wall</button>
          {follow && <button className="viewbtn on" onClick={() => { setFollow(null); setMode("aerial"); }}>Following {follow} ✕</button>}
        </div>
      )}

      {/* driver tags (positioned by the scene) */}
      {gl && (
        <div className="tags" aria-hidden>
          {replay?.drivers.map((d) => (
            <div key={d.code} id={"tag-" + d.code} className={`tag ${follow === d.code ? "on" : ""}`} style={{ "--c": d.color }}>{d.code}</div>
          ))}
        </div>
      )}

      {/* timing tower */}
      {gl && order.length > 0 && open == null && (
        <div className="tower" aria-label="Live order from the race replay">
          <div className="tower-h">
            <span>Lap {Math.min(leaderLap, totalLaps)}/{totalLaps}</span>
            <div className="gapseg" role="group" aria-label="Time gaps">
              {[["leader", "Leader"], ["interval", "Interval"]].map(([k, l]) => (
                <button key={k} className={gapMode === k ? "on" : ""} aria-pressed={gapMode === k} onClick={() => { sfx.click(0.06, 1500); setGapMode(k); }}>{l}</button>
              ))}
            </div>
          </div>
          {order.map((c, i) => (
            <button key={c.code} className={`tower-row ${follow === c.code ? "on" : ""} ${c.out ? "out" : ""}`} disabled={c.out}
              onClick={() => { setOpen(null); setFocus(null); setFollow(c.code); setMode("follow"); }}>
              <span className="pos">{c.out ? "—" : i + 1}</span>
              <i style={{ background: c.color }} />
              <b>{c.code}</b>
              {!c.out && c.tyre ? <span className="tyre" style={{ "--t": TYRES[c.tyre].c }} title={`${c.tyre.toLowerCase()} tyres`}>{TYRES[c.tyre].l}</span> : <span />}
              <span className="gap">{c.out ? "DNF" : c.pit ? <em>PIT</em> : c.leader ? (c.finished ? "Finished" : "Leader") : gapText(c, gapMode)}</span>
            </button>
          ))}
        </div>
      )}

      {/* race title, shown from the air */}
      <AnimatePresence>
        {gl && (mode === "aerial" || mode === "rise") && (
          <motion.div key={raceKey} className="hud-title" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.8, ease }}>
            <div className="eyebrow">Round {round} of {gpList.length} · {selectedYear} season</div>
            <h1 className="display">{selectedGp}</h1>
            <p className="hud-circuit">{circuit.real ? `${circuit.name} · ${(circuit.length / 1000).toFixed(3)} km` : "Track outline not available for this race — showing an illustrative layout"}</p>
            <button className="btn inline" onClick={() => setMode("dive")}>Go to the pit wall</button>
          </motion.div>
        )}
      </AnimatePresence>

      {gl && replay && (
        <div className="hud-replay">
          <button className="iconbtn" onClick={() => { sfx.click(0.08); setPaused((p) => !p); }} aria-label={paused ? "Play replay" : "Pause replay"}>
            {paused
              ? <svg width="12" height="12" viewBox="0 0 12 12"><path d="M3 1.5v9l7-4.5z" fill="currentColor" /></svg>
              : <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z" fill="currentColor" /></svg>}
          </button>
          {lights >= 0 && (
            <div className="mini-lights" aria-label="Start lights">
              {[1, 2, 3, 4, 5].map((i) => <i key={i} className={lights >= i ? "on" : ""} />)}
            </div>
          )}
          <div>
            <div className="label">{awaitTap ? "Click anywhere to start" : lights >= 0 ? "Race start" : "Race replay · real lap times"}</div>
            <div className="tnum replay-lap">Lap {Math.min(leaderLap, totalLaps)}<span>/{totalLaps}</span></div>
          </div>
          <div className="speeds">
            {[1, 5, 20, 120].map((s) => (
              <button key={s} className={speed === s ? "on" : ""} aria-pressed={speed === s} onClick={() => { sfx.click(0.07, 1500); setSpeed(s); }}>{s}x</button>
            ))}
          </div>
        </div>
      )}

      <AnimatePresence>
        {gl && awaitTap && open == null && (
          <motion.div className="start-hint" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <span className="dot" /> Click anywhere to start the race · sound on
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {gl && mode === "pov" && open == null && !awaitTap && (
          <motion.div className="hud-hint" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {hovered != null ? <><b>{SCREENS[hovered].title}</b> · click to open</> : <>Click a screen · or press 1–{SCREENS.length}</>}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── the open screen, full size ── */}
      <AnimatePresence>
        {open != null && (
          <motion.div className="mon-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
            onClick={(e) => { if (e.target === e.currentTarget) closeScreen(); }}>
            <motion.section
              className="mon"
              role="dialog" aria-modal="true" aria-label={SCREENS[open].title}
              initial={{ scale: 0.86, opacity: 0, filter: "blur(10px) brightness(2)" }}
              animate={{ scale: 1, opacity: 1, filter: "blur(0px) brightness(1)" }}
              exit={{ scale: 0.9, opacity: 0, filter: "blur(8px) brightness(1.6)" }}
              transition={{ duration: 0.45, ease }}
            >
              <div className="mon-bar">
                <div className="mon-title"><span className="led" />{open + 1} · {SCREENS[open].title}<small>{selectedGp} {selectedYear}</small></div>
                <div className="mon-actions">
                  <button className="iconbtn" onClick={() => step(-1)} aria-label="Previous screen">
                    <svg width="14" height="14" viewBox="0 0 16 16"><path d="M10 3 5 8l5 5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                  <button className="iconbtn" onClick={() => step(1)} aria-label="Next screen">
                    <svg width="14" height="14" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                  <button className="iconbtn" onClick={closeScreen} aria-label="Back to the pit wall">
                    <svg width="14" height="14" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                  </button>
                </div>
              </div>
              <div className="mon-body">
                <AnimatePresence mode="wait">
                  <motion.div key={open + raceKey} initial={{ opacity: 0, x: 16 }} animate={{ opacity: dataLoading ? 0.5 : 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.3 }}>
                    <OpenPanel r={r} />
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}

function gapText(c, mode) {
  const laps = mode === "leader" ? c.lapsDown : c.lapsInt;
  if (laps >= 1 && !c.finished) return `+${laps} lap${laps > 1 ? "s" : ""}`;
  return `+${Math.max(0, mode === "leader" ? c.gap : c.int).toFixed(1)}`;
}

function lighten(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (sh) => Math.round(((n >> sh) & 255) + (255 - ((n >> sh) & 255)) * k);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}
