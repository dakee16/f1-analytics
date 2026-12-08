// Draws the small "live" view shown on each pit-wall monitor from the race data.
import { formatLapTime } from "../ui";

export const W = 840, H = 525;
const COMP = { SOFT: "#ff3b30", MEDIUM: "#ffd21f", HARD: "#f2f2f2", INTERMEDIATE: "#39b54a", WET: "#0067ff" };
const DISPLAY = '"Archivo", "Inter", system-ui, sans-serif';
const SANS = '"Inter", system-ui, sans-serif';

function frame(ctx, title, accent = "#e10600") {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0b0c10");
  g.addColorStop(1, "#050507");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#101116";
  ctx.fillRect(0, 0, W, 58);
  ctx.fillStyle = accent;
  ctx.fillRect(24, 19, 6, 22);
  ctx.fillStyle = "#f4f4f5";
  ctx.font = `800 24px ${DISPLAY}`;
  ctx.fillText(title, 42, 38);
}

function finish(ctx) {
  // scanlines + vignette so it reads as a screen, not a sticker
  ctx.fillStyle = "rgba(255,255,255,0.025)";
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

function lines(ctx, series, { x0, y0, w, h, invert, step, yMin, yMax }) {
  ctx.strokeStyle = "#1c1d22";
  ctx.lineWidth = 1;
  for (let k = 0; k <= 4; k++) {
    const y = y0 + (h * k) / 4;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + w, y); ctx.stroke();
  }
  const maxX = Math.max(1, ...series.flatMap((s) => s.pts.map((p) => p[0])));
  series.forEach(({ color, pts }) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    let prev = null;
    pts.forEach(([x, v]) => {
      const cv = Math.min(Math.max(v, yMin), yMax);
      const px = x0 + ((x - 1) / Math.max(1, maxX - 1)) * w;
      let py = y0 + ((cv - yMin) / (yMax - yMin)) * h;
      if (!invert) py = y0 + h - (py - y0);
      if (!prev) ctx.moveTo(px, py);
      else if (step) { ctx.lineTo(px, prev[1]); ctx.lineTo(px, py); }
      else ctx.lineTo(px, py);
      prev = [px, py];
    });
    ctx.stroke();
    ctx.shadowBlur = 0;
  });
}

export function drawScreen(ctx, id, d) {
  ctx.textBaseline = "alphabetic";
  switch (id) {
    case "overview": {
      frame(ctx, "Race overview");
      ctx.fillStyle = "#a1a1aa";
      ctx.font = `500 20px ${SANS}`;
      ctx.fillText(`${d.year} · Round ${d.round}`, 42, 102);
      ctx.fillStyle = "#fff";
      ctx.font = `800 44px ${DISPLAY}`;
      const name = (d.gp || "").replace(" Grand Prix", "");
      ctx.fillText(name, 42, 156);
      ctx.fillStyle = "#71717a";
      ctx.font = `500 18px ${SANS}`;
      ctx.fillText("Fastest lap", 42, 226);
      ctx.fillStyle = "#ff2a20";
      ctx.shadowColor = "#ff2a20"; ctx.shadowBlur = 16;
      ctx.font = `800 64px ${DISPLAY}`;
      ctx.fillText(d.fastest ? formatLapTime(d.fastest.timeSeconds) : "—", 42, 290);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#d4d4d8";
      ctx.font = `600 20px ${SANS}`;
      if (d.fastest) ctx.fillText(`${d.fastest.driver} · lap ${d.fastest.lapNumber}`, 42, 322);
      // podium blocks
      const pod = [2, 1, 3];
      const hts = { 1: 170, 2: 130, 3: 100 };
      const cols = { 1: "#6b5a1a", 2: "#3d3e44", 3: "#5c3a1c" };
      pod.forEach((pos, i) => {
        const x = 500 + i * 104, hh = hts[pos], y = 470 - hh;
        ctx.fillStyle = cols[pos];
        ctx.fillRect(x, y, 92, hh);
        ctx.fillStyle = "#fff";
        ctx.font = `800 26px ${DISPLAY}`;
        ctx.fillText(d.podium?.[pos] ?? "—", x + 12, y + 36);
        ctx.fillStyle = "rgba(255,255,255,0.25)";
        ctx.font = `900 58px ${DISPLAY}`;
        ctx.fillText(String(pos), x + 12, 466);
      });
      // replay strip
      ctx.fillStyle = "#e10600";
      ctx.beginPath(); ctx.arc(52, 452, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f4f4f5";
      ctx.font = `600 20px ${SANS}`;
      ctx.fillText(d.replayLap ? `Replay · lap ${d.replayLap}/${d.totalLaps}` : "Replay", 70, 459);
      break;
    }
    case "pace": {
      frame(ctx, "Lap times");
      const s = d.paceSeries;
      if (!s.length) break;
      const all = s.flatMap((x) => x.pts.map((p) => p[1]));
      const min = Math.min(...all);
      lines(ctx, s, { x0: 42, y0: 96, w: W - 84, h: H - 160, yMin: min - 0.6, yMax: min * 1.06 });
      ctx.font = `700 18px ${DISPLAY}`;
      s.forEach((x, i) => { ctx.fillStyle = x.color; ctx.fillText(x.driver, 42 + i * 76, H - 26); });
      break;
    }
    case "position": {
      frame(ctx, "Race position");
      lines(ctx, d.posSeries, { x0: 42, y0: 96, w: W - 84, h: H - 160, yMin: 1, yMax: 20, invert: true, step: true });
      ctx.font = `700 18px ${DISPLAY}`;
      d.posSeries.forEach((x, i) => { ctx.fillStyle = x.color; ctx.fillText(x.driver, 42 + i * 76, H - 26); });
      break;
    }
    case "tyres": {
      frame(ctx, "Tire strategy");
      const rows = d.stintRows;
      const max = Math.max(1, ...rows.flatMap((r) => r.s.map((x) => x.EndLap)));
      const top = 84, rh = Math.min(20, (H - top - 18) / Math.max(1, rows.length));
      rows.forEach((r, i) => {
        const y = top + i * rh;
        ctx.fillStyle = "#a1a1aa";
        ctx.font = `700 ${Math.round(rh * 0.62)}px ${DISPLAY}`;
        ctx.fillText(r.d, 30, y + rh * 0.72);
        r.s.forEach((x) => {
          ctx.fillStyle = COMP[x.Compound] ?? "#555";
          const x0 = 100 + ((x.StartLap - 1) / max) * (W - 130);
          const w = ((x.EndLap - x.StartLap + 1) / max) * (W - 130) - 3;
          ctx.fillRect(x0, y + 2, Math.max(1, w), rh - 5);
        });
      });
      break;
    }
    case "predictor": {
      frame(ctx, "AI lap time predictor");
      ctx.fillStyle = "#71717a";
      ctx.font = `500 20px ${SANS}`;
      ctx.fillText("XGBoost model", 42, 112);
      ctx.fillStyle = "#fff";
      ctx.font = `800 52px ${DISPLAY}`;
      ctx.fillText(d.model ? d.model.trainedOnLaps.toLocaleString("en-US") : "—", 42, 172);
      ctx.fillStyle = "#a1a1aa";
      ctx.font = `500 20px ${SANS}`;
      ctx.fillText("laps of training data", 42, 202);
      ctx.fillStyle = "#71717a";
      ctx.fillText("Mean absolute error", 42, 268);
      ctx.fillStyle = "#ff2a20";
      ctx.shadowColor = "#ff2a20"; ctx.shadowBlur = 16;
      ctx.font = `800 64px ${DISPLAY}`;
      ctx.fillText(d.model ? `±${d.model.maeSeconds.toFixed(2)}s` : "—", 42, 334);
      ctx.shadowBlur = 0;
      ["SOFT", "MEDIUM", "HARD"].forEach((c, i) => {
        ctx.strokeStyle = COMP[c];
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(76 + i * 84, 430, 30, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = COMP[c];
        ctx.font = `800 26px ${DISPLAY}`;
        ctx.fillText(c[0], 67 + i * 84, 440);
      });
      ctx.fillStyle = "#a1a1aa";
      ctx.font = `600 20px ${SANS}`;
      ctx.fillText("Open to predict", 330, 438);
      break;
    }
    case "simulator": {
      frame(ctx, "Strategy simulator", "#00d2be");
      const bar = (y, label, color, stints) => {
        ctx.fillStyle = color;
        ctx.font = `700 20px ${DISPLAY}`;
        ctx.fillText(label, 42, y + 26);
        stints.forEach(([c, a, b]) => {
          ctx.fillStyle = COMP[c] ?? "#555";
          const x0 = 170 + ((a - 1) / d.totalLaps) * (W - 210);
          ctx.fillRect(x0, y, ((b - a + 1) / d.totalLaps) * (W - 210) - 4, 38);
        });
      };
      if (d.simDriver) {
        bar(130, d.simDriver, "#a1a1aa", d.simActual);
        bar(200, "Custom", "#00d2be", [["MEDIUM", 1, Math.round(d.totalLaps / 2)], ["HARD", Math.round(d.totalLaps / 2) + 1, d.totalLaps]]);
      }
      ctx.fillStyle = "#a1a1aa";
      ctx.font = `500 22px ${SANS}`;
      ctx.fillText("Actual strategy vs a one-stop plan,", 42, 340);
      ctx.fillText("priced by the lap-time model.", 42, 372);
      ctx.fillStyle = "#00d2be";
      ctx.font = `700 22px ${DISPLAY}`;
      ctx.fillText("Open to simulate", 42, 452);
      break;
    }
    case "laps": {
      frame(ctx, `Lap detail · ${d.tableDriver ?? ""}`);
      const rows = d.tableLaps.slice(0, 13);
      const best = Math.min(...d.tableLaps.map((l) => l.LapTimeSeconds).filter(Boolean));
      ctx.font = `500 17px ${SANS}`;
      ctx.fillStyle = "#71717a";
      ["Lap", "Time", "Tyre", "Δ"].forEach((h, i) => ctx.fillText(h, [42, 130, 330, 560][i], 92));
      rows.forEach((l, i) => {
        const y = 128 + i * 29;
        ctx.fillStyle = "#71717a";
        ctx.font = `500 19px ${SANS}`;
        ctx.fillText(String(l.LapNumber), 42, y);
        ctx.fillStyle = l.LapTimeSeconds === best ? "#ff2a20" : "#e4e4e7";
        ctx.font = `700 21px ${DISPLAY}`;
        ctx.fillText(formatLapTime(l.LapTimeSeconds), 130, y);
        ctx.fillStyle = COMP[l.Compound] ?? "#555";
        ctx.beginPath(); ctx.arc(342, y - 7, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#a1a1aa";
        ctx.font = `500 19px ${SANS}`;
        ctx.fillText(`${l.TyreLife} laps`, 360, y);
        ctx.fillText(l.LapTimeSeconds && isFinite(best) ? `+${(l.LapTimeSeconds - best).toFixed(3)}` : "—", 560, y);
      });
      break;
    }
    default:
      frame(ctx, id);
  }
  finish(ctx);
}
