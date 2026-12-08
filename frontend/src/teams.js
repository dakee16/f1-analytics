// Each driver's team per season, and each team's car colour, so the replay cars, tags, tower and charts match
// the real grid. Mid-season moves are handled by round.

const TEAM_COLOR = {
  redbull: "#3671c6",     // dark blue
  mercedes: "#27f4d2",    // Petronas teal on black/silver
  ferrari: "#e8002d",
  mclaren: "#ff8000",     // papaya
  aston: "#229971",       // British racing green
  alpine: "#0093cc",
  williams: "#64c4ff",
  alphatauri: "#5e8faa",  // 2023 navy/white
  rb: "#6692ff",          // RB / Racing Bulls white and blue
  alfa: "#c92d4b",        // Alfa Romeo 2023
  sauber: "#52e252",      // Stake / Kick green
  haas: "#b6babd",
  audi: "#9aa0a8",        // titanium
  cadillac: "#d4d4d4",
};

const BASE = {
  2023: {
    VER: "redbull", PER: "redbull", HAM: "mercedes", RUS: "mercedes", LEC: "ferrari", SAI: "ferrari",
    NOR: "mclaren", PIA: "mclaren", ALO: "aston", STR: "aston", GAS: "alpine", OCO: "alpine",
    ALB: "williams", SAR: "williams", TSU: "alphatauri", DEV: "alphatauri", RIC: "alphatauri", LAW: "alphatauri",
    BOT: "alfa", ZHO: "alfa", MAG: "haas", HUL: "haas",
  },
  2024: {
    VER: "redbull", PER: "redbull", HAM: "mercedes", RUS: "mercedes", LEC: "ferrari", SAI: "ferrari", BEA: "ferrari",
    NOR: "mclaren", PIA: "mclaren", ALO: "aston", STR: "aston", GAS: "alpine", OCO: "alpine", DOO: "alpine",
    ALB: "williams", SAR: "williams", COL: "williams", TSU: "rb", RIC: "rb", LAW: "rb",
    BOT: "sauber", ZHO: "sauber", MAG: "haas", HUL: "haas",
  },
  2025: {
    VER: "redbull", TSU: "redbull", LAW: "rb", HAD: "rb", RUS: "mercedes", ANT: "mercedes", LEC: "ferrari", HAM: "ferrari",
    NOR: "mclaren", PIA: "mclaren", ALO: "aston", STR: "aston", GAS: "alpine", DOO: "alpine", COL: "alpine",
    ALB: "williams", SAI: "williams", HUL: "sauber", BOR: "sauber", OCO: "haas", BEA: "haas",
  },
  2026: {
    VER: "redbull", HAD: "redbull", LAW: "rb", LIN: "rb", RUS: "mercedes", ANT: "mercedes", LEC: "ferrari", HAM: "ferrari",
    NOR: "mclaren", PIA: "mclaren", ALO: "aston", STR: "aston", GAS: "alpine", COL: "alpine",
    ALB: "williams", SAI: "williams", HUL: "audi", BOR: "audi", OCO: "haas", BEA: "haas", PER: "cadillac", BOT: "cadillac",
    TSU: "redbull", HIR: "haas", CAM: "haas", // stand-ins later in the season
  },
};

/** Team key for a driver in a given season and round (1-based). */
export function teamOf(code, year, round = 1) {
  const y = Number(year);
  if (y === 2024 && code === "BEA") return round <= 2 ? "ferrari" : "haas"; // Jeddah for Ferrari, Baku/Brazil for Haas
  if (y === 2025 && round <= 2 && code === "TSU") return "rb"; // Lawson and Tsunoda swapped from Japan
  if (y === 2025 && round <= 2 && code === "LAW") return "redbull";
  return BASE[y]?.[code] ?? null;
}

const SPARE = ["#ff87bc", "#ffd12e", "#a78bfa", "#f97316", "#22d3ee", "#e879f9"];
/** Car colour for every driver in a race. Unknown drivers get a spare colour rather than a random one. */
export function teamColors(drivers, year, round) {
  const out = {};
  let spare = 0;
  drivers.forEach((d) => {
    const t = teamOf(d, year, round);
    out[d] = t ? TEAM_COLOR[t] : SPARE[spare++ % SPARE.length];
  });
  return out;
}

export const TYRES = {
  SOFT: { c: "#ff2a2a", l: "S" }, MEDIUM: { c: "#ffd400", l: "M" }, HARD: { c: "#f2f2f2", l: "H" },
  INTERMEDIATE: { c: "#2ecc40", l: "I" }, WET: { c: "#1e90ff", l: "W" }, UNKNOWN: { c: "#6b6b70", l: "?" },
};
