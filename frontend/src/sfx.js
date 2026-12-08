// Procedural sound effects (Web Audio, no audio files). Browsers only allow audio after the first
// click or key press, so everything stays silent until then.
const KEY = "f1a-sound";
let ctx = null, master = null, noiseBuf = null;
let enabled = (() => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } })();
const listeners = new Set();

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = enabled ? 0.8 : 0;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}
export const ready = () => !!ctx && ctx.state === "running" && enabled;

// unlock on the first gesture
if (typeof window !== "undefined") {
  const unlock = () => { if (ensure() && ctx.state !== "running") ctx.resume(); };
  ["pointerdown", "keydown", "touchstart"].forEach((e) => window.addEventListener(e, unlock, { passive: true }));
}

export function isEnabled() { return enabled; }
export function setEnabled(on) {
  enabled = on;
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { }
  if (ensure()) { ctx.resume(); master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05); }
  listeners.forEach((f) => f(on));
}
export function onChange(f) { listeners.add(f); return () => listeners.delete(f); }

function noise() { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }

/** Start-light beep. */
export function beep(freq = 880, dur = 0.16, vol = 0.22) {
  if (!ready()) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "square"; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.setTargetAtTime(0, t + dur * 0.6, 0.03);
  const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 2400;
  o.connect(f).connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.2);
}

/** Filtered-noise whoosh (camera moves, panels). */
export function whoosh(dur = 1.2, from = 300, to = 2400, vol = 0.18) {
  if (!ready()) return;
  const t = ctx.currentTime, n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = "bandpass"; f.Q.value = 0.8;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur * 0.7);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.linearRampToValueAtTime(0, t + dur);
  n.connect(f).connect(g).connect(master);
  n.start(t); n.stop(t + dur + 0.05);
}

/** Short UI click. */
export function click(vol = 0.12, freq = 1800) {
  if (!ready()) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "triangle"; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + 0.06);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + 0.1);
}

/** Lights out: the field launches. */
export function launch(vol = 0.32) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const out = ctx.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vol, t + 0.08); out.gain.setTargetAtTime(0, t + 1.6, 0.5);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(600, t); lp.frequency.linearRampToValueAtTime(2600, t + 1.4);
  lp.connect(out).connect(master);
  [1, 2.01, 0.5].forEach((m, i) => {
    const o = ctx.createOscillator(); o.type = i === 2 ? "square" : "sawtooth";
    o.frequency.setValueAtTime(95 * m, t); o.frequency.exponentialRampToValueAtTime(330 * m, t + 1.2); o.frequency.exponentialRampToValueAtTime(260 * m, t + 1.35);
    o.frequency.exponentialRampToValueAtTime(380 * m, t + 2.6);
    const g = ctx.createGain(); g.gain.value = i === 2 ? 0.35 : 0.5 / (i + 1);
    o.connect(g).connect(lp); o.start(t); o.stop(t + 3.6);
  });
  const n = noise(), nf = ctx.createBiquadFilter(), ng = ctx.createGain();
  nf.type = "highpass"; nf.frequency.value = 1500; ng.gain.value = 0.12;
  n.connect(nf).connect(ng).connect(out); n.start(t); n.stop(t + 3.6);
}

/** A continuously running engine voice for one car (pitch, level and stereo position set every frame). */
export function engineVoice() {
  if (!ensure()) return null;
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
  const gain = ctx.createGain(); gain.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800; lp.Q.value = 0.7;
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const x = (i / 128) - 1; curve[i] = Math.tanh(x * 2.2); }
  shaper.curve = curve;
  shaper.connect(lp).connect(gain).connect(pan).connect(master);
  const oscs = [[1, "sawtooth", 0.5], [2.003, "sawtooth", 0.25], [0.5, "square", 0.3], [3.01, "triangle", 0.12]].map(([m, type, v]) => {
    const o = ctx.createOscillator(); o.type = type;
    const g = ctx.createGain(); g.gain.value = v;
    o.connect(g).connect(shaper); o.start();
    return { o, m };
  });
  return {
    set(freq, level, p = 0, bright = 1800) {
      const t = ctx.currentTime;
      oscs.forEach(({ o, m }) => o.frequency.setTargetAtTime(freq * m, t, 0.03));
      gain.gain.setTargetAtTime(level, t, 0.05);
      lp.frequency.setTargetAtTime(bright, t, 0.05);
      if (pan.pan) pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, p)), t, 0.05);
    },
    stop() { oscs.forEach(({ o }) => { try { o.stop(); } catch { } }); },
  };
}
