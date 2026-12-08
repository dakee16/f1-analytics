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

// unlock on the first gesture; anything waiting for sound runs once the context is live
const waiting = new Set();
function flush() {
  if (!ctx || ctx.state !== "running") return;
  loadWorklet();
  const fns = [...waiting]; waiting.clear(); fns.forEach((f) => f());
}
if (typeof window !== "undefined") {
  const unlock = () => {
    if (!ensure()) { const fns = [...waiting]; waiting.clear(); fns.forEach((f) => f()); return; }
    if (ctx.state !== "running") ctx.resume().then(flush, flush); else flush();
  };
  ["pointerdown", "keydown", "touchend"].forEach((e) => window.addEventListener(e, unlock, { passive: true }));
}
/** True when sound is on but the browser still needs a click or key press before it can play. */
export function needsGesture() {
  const AC = window.AudioContext || window.webkitAudioContext;
  return enabled && !!AC && (!ctx || ctx.state !== "running");
}
/** Run f once sound can play (now, if it already can or sound is off). Returns a cancel function. */
export function afterUnlock(f) {
  if (!needsGesture()) { f(); return () => { }; }
  waiting.add(f);
  return () => waiting.delete(f);
}

export function isEnabled() { return enabled; }
export function setEnabled(on) {
  enabled = on;
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { }
  if (ensure()) { ctx.resume().then(flush, flush); master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05); }
  if (!on) { const fns = [...waiting]; waiting.clear(); fns.forEach((f) => f()); }
  listeners.forEach((f) => f(on));
}
export function onChange(f) { listeners.add(f); return () => listeners.delete(f); }

function noise() { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }

/** Start-light beep. */
export function beep(freq = 880, dur = 0.2, vol = 0.3) {
  if (!ready()) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "triangle"; o.frequency.value = freq;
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

/**
 * The grid while the lights come on: a few cars holding revs with the clutch in, blipping. go() is lights out:
 * clutch bite, then each car screams up through first, second and third and fades down to turn 1.
 */
export function grid(vol = 0.34) {
  if (!ready()) return null;
  loadWorklet();
  if (worklet !== true) return null; // engine synth still loading; the caller tries again on the next light
  const t0 = ctx.currentTime;
  const bus = ctx.createGain(); bus.gain.setValueAtTime(0, t0); bus.gain.linearRampToValueAtTime(vol * 0.55, t0 + 0.8);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 7000;
  bus.connect(lp).connect(master);
  const cars = [-0.7, -0.3, 0.05, 0.4, 0.75].map((p) => {
    const node = new AudioWorkletNode(ctx, "f1-engine", { numberOfInputs: 0, outputChannelCount: [1] });
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    if (pan.pan) pan.pan.value = p;
    const g = ctx.createGain(); g.gain.value = 0.55 + Math.random() * 0.3;
    node.connect(g).connect(pan).connect(bus);
    const rpm = node.parameters.get("rpm"), load = node.parameters.get("load");
    rpm.value = 9600 + Math.random() * 900; load.value = 0.55;
    return { node, rpm, load, pan };
  });
  const blip = setInterval(() => {
    const t = ctx.currentTime;
    cars.forEach((c) => {
      if (Math.random() < 0.35) { c.rpm.setTargetAtTime(10400 + Math.random() * 1500, t, 0.03); c.load.setTargetAtTime(0.9, t, 0.02); }
      else { c.rpm.setTargetAtTime(9300 + Math.random() * 600, t, 0.08); c.load.setTargetAtTime(0.4, t, 0.05); }
    });
  }, 170);
  let done = false;
  const end = (at) => setTimeout(() => cars.forEach((c) => { c.node.port.postMessage("stop"); try { c.node.disconnect(); } catch { } }), at);
  return {
    go() {
      if (done) return; done = true; clearInterval(blip);
      const t = ctx.currentTime;
      bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t);
      bus.gain.linearRampToValueAtTime(vol, t + 0.25); bus.gain.setValueAtTime(vol, t + 1.6);
      bus.gain.exponentialRampToValueAtTime(0.0005, t + 6.5);
      lp.frequency.setValueAtTime(7000, t + 1.2); lp.frequency.exponentialRampToValueAtTime(900, t + 6.5);
      cars.forEach((c) => {
        const d = t + Math.random() * 0.18; // reaction times
        c.rpm.cancelScheduledValues(t); c.load.cancelScheduledValues(t);
        c.rpm.setValueAtTime(11200, t); c.rpm.linearRampToValueAtTime(8600, d + 0.12); // clutch bite
        c.load.setValueAtTime(1, d);
        let r = d + 0.12;
        [[0.95, 9200], [1.25, 9600], [1.5, 9900], [1.8, 10100]].forEach(([dur, drop]) => { // up through the gears
          c.rpm.linearRampToValueAtTime(12000, r + dur); r += dur;
          c.rpm.setValueAtTime(drop, r + 0.03); r += 0.03;
        });
        c.rpm.linearRampToValueAtTime(11800, r + 1.5);
        if (c.pan.pan) { c.pan.pan.setValueAtTime(c.pan.pan.value, d + 1); c.pan.pan.linearRampToValueAtTime(c.pan.pan.value * 0.3, d + 6); }
      });
      end(7000);
    },
    cancel() { if (done) return; done = true; clearInterval(blip); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.1); end(600); },
  };
}

/** Lights out without the engine synth (older browsers). */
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

/* ── F1 engine: a 1.6 L V6 turbo hybrid, synthesised cylinder by cylinder ──
   Six firings per crank revolution pair (rpm / 20 per second: 600 Hz at 12,000 rpm). Each firing is a sharp
   pressure pulse with slight cylinder-to-cylinder variation (the rasp), pushed through exhaust resonances, with
   combustion noise, the turbo / MGU-H whine above it and pops on the overrun when the driver lifts. */
const ENGINE_SRC = `
const TAU = Math.PI * 2;
function bp(f, q) { // RBJ band-pass, constant 0 dB peak
  const w = TAU * f / sampleRate, a = Math.sin(w) / (2 * q), c = Math.cos(w), n = 1 + a;
  return { b0: a / n, b2: -a / n, a1: -2 * c / n, a2: (1 - a) / n, x1: 0, x2: 0, y1: 0, y2: 0 };
}
function run(f, x) { const y = f.b0 * x + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2; f.x2 = f.x1; f.x1 = x; f.y2 = f.y1; f.y1 = y; return y; }
class F1Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: "rpm", defaultValue: 11000, minValue: 1500, maxValue: 16000, automationRate: "k-rate" },
      { name: "load", defaultValue: 1, minValue: 0, maxValue: 1, automationRate: "k-rate" },
    ];
  }
  constructor() {
    super();
    this.ph = 0; this.cyl = 0; this.env = 0; this.noiseEnv = 0; this.lp = 0; this.dc = 0; this.wph = 0; this.alive = true;
    this.amp = [1, 0.84, 0.95, 0.79, 0.97, 0.88];
    this.res = [bp(1050, 1.6), bp(2300, 2.4), bp(4300, 3)];
    this.mix = [0.9, 0.7, 0.3];
    this.port.onmessage = (e) => { if (e.data === "stop") this.alive = false; };
  }
  process(_, outputs, p) {
    const out = outputs[0][0];
    if (!out) return this.alive;
    const rpm = p.rpm[0], load = p.load[0], sr = sampleRate;
    const fire = rpm / 20, decay = Math.exp(-fire * 5.5 / sr), nd = Math.exp(-fire * 9 / sr);
    const whine = 900 + rpm * 0.31;
    for (let i = 0; i < out.length; i++) {
      this.ph += fire / sr;
      if (this.ph >= 1) {
        this.ph -= 1 + (Math.random() - 0.5) * 0.04;
        const k = this.amp[this.cyl] * (1 + (Math.random() - 0.5) * 0.22);
        this.cyl = (this.cyl + 1) % 6;
        if (load > 0.25) { this.env = k * (0.45 + 0.55 * load); this.noiseEnv = 0.5 * load; }
        else if (Math.random() < 0.07) { this.env = 1.7; this.noiseEnv = 1.2; } // overrun pop
        else { this.env = k * 0.18; this.noiseEnv = 0.05; }
      }
      const pulse = this.env * (1 - 2.2 * (1 - Math.exp(-this.ph * 14)) * Math.exp(-this.ph * 6));
      this.env *= decay;
      const nz = (Math.random() * 2 - 1) * this.noiseEnv; this.noiseEnv *= nd;
      const x = pulse + nz * 0.6;
      let y = x * 0.5;
      for (let r = 0; r < 3; r++) y += run(this.res[r], x) * this.mix[r];
      this.wph += whine / sr; if (this.wph > 1) this.wph -= 1;
      y += Math.sin(this.wph * TAU) * 0.05 * (0.3 + load);
      this.dc += (y - this.dc) * 0.002; y -= this.dc;
      out[i] = Math.tanh(y * 1.6) * 0.7;
    }
    for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out);
    return this.alive;
  }
}
registerProcessor("f1-engine", F1Engine);
`;
let worklet = null; // null: not tried, Promise while loading, true / false when done
function loadWorklet() {
  if (worklet !== null || !ctx?.audioWorklet) { if (!ctx?.audioWorklet) worklet = false; return; }
  const url = URL.createObjectURL(new Blob([ENGINE_SRC], { type: "application/javascript" }));
  worklet = ctx.audioWorklet.addModule(url).then(() => (worklet = true)).catch(() => (worklet = false));
}
/** True once engine voices can be created. */
export function engineReady() { if (!ready()) return false; loadWorklet(); return worklet === true || worklet === false; }

/** A continuously running engine voice for one car: set(rpm, level, pan, brightness, load) every frame. */
export function engineVoice() {
  if (!ensure()) return null;
  if (worklet === true) {
    const node = new AudioWorkletNode(ctx, "f1-engine", { numberOfInputs: 0, outputChannelCount: [1] });
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    const gain = ctx.createGain(); gain.gain.value = 0;
    const air = ctx.createBiquadFilter(); air.type = "lowpass"; air.Q.value = 0.5; air.frequency.value = 8000; // air absorption with distance
    node.connect(air).connect(gain).connect(pan).connect(master);
    const rpmP = node.parameters.get("rpm"), loadP = node.parameters.get("load");
    return {
      set(rpm, level, p = 0, bright = 8000, load = 1) {
        const t = ctx.currentTime;
        rpmP.setTargetAtTime(Math.max(1500, Math.min(16000, rpm)), t, 0.012);
        loadP.setTargetAtTime(load, t, 0.03);
        gain.gain.setTargetAtTime(level, t, 0.03);
        air.frequency.setTargetAtTime(bright, t, 0.05);
        if (pan.pan) pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, p)), t, 0.05);
      },
      stop() { node.port.postMessage("stop"); try { node.disconnect(); } catch { } },
    };
  }
  return oscVoice();
}

/* Fallback for browsers without AudioWorklet: oscillators at the firing frequency. */
function oscVoice() {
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
    set(rpm, level, p = 0, bright = 1800) {
      const t = ctx.currentTime, freq = rpm / 40;
      oscs.forEach(({ o, m }) => o.frequency.setTargetAtTime(freq * m, t, 0.03));
      gain.gain.setTargetAtTime(level, t, 0.05);
      lp.frequency.setTargetAtTime(bright, t, 0.05);
      if (pan.pan) pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, p)), t, 0.05);
    },
    stop() { oscs.forEach(({ o }) => { try { o.stop(); } catch { } }); },
  };
}
