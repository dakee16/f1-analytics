import { useEffect, useRef, useState } from 'react'
import { motion, useMotionValueEvent, useScroll, useTransform } from 'framer-motion'
import { MODEL, ALB_STINTS, TOTAL_LAPS, COMPOUND, STRATEGY, SEASONS, RACES, ALB, ALB_FASTEST_LAP, fmt } from '../data'
import { DASHBOARD_URL, scene } from '../store'
import * as sfx from '../sfx'
import { Kicker, NumberTicker, RevealWords, SpotlightCard, ShimmerButton, TyreDot } from '../ui'

/* ---------- 87,079 dots: one per training lap ---------- */
function LapField({ progress }) {
  const ref = useRef(null)
  const order = useRef(null)
  const shown = useRef(0)
  const [count, setCount] = useState(0)

  useEffect(() => {
    const c = ref.current
    const ctx = c.getContext('2d')
    let cols, cell, dpr
    const N = MODEL.laps
    // deterministic shuffle so dots appear scattered, not row by row
    if (!order.current) {
      const a = new Uint32Array(N)
      for (let i = 0; i < N; i++) a[i] = i
      let s = 1337
      for (let i = N - 1; i > 0; i--) {
        s = (s * 1664525 + 1013904223) >>> 0
        const j = s % (i + 1)
        const t = a[i]; a[i] = a[j]; a[j] = t
      }
      order.current = a
    }
    const size = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = c.clientWidth
      cell = Math.sqrt((w * w * 0.62) / N)
      cols = Math.floor(w / cell)
      const rows = Math.ceil(N / cols)
      c.style.height = rows * cell + 'px'
      c.width = w * dpr
      c.height = rows * cell * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.fillStyle = 'rgba(255,255,255,0.03)'
      ctx.fillRect(0, 0, w, rows * cell)
      draw(0, shown.current, true)
    }
    const draw = (from, to, all) => {
      const o = order.current
      for (let k = from; k < to; k++) {
        const i = o[k]
        const x = (i % cols) * cell, y = Math.floor(i / cols) * cell
        const r = (i * 2654435761) % 100
        ctx.fillStyle = r < 2 ? '#ff2a20' : r < 22 ? '#d4d4d8' : '#52525b'
        ctx.fillRect(x, y, cell * 0.78, cell * 0.78)
      }
      if (all) return
    }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(c)
    const unsub = progress.on('change', (v) => {
      const target = Math.floor(Math.min(1, Math.max(0, v)) * N)
      if (target > shown.current) {
        draw(shown.current, target)
        shown.current = target
        setCount(target)
      }
    })
    return () => {
      ro.disconnect()
      unsub()
    }
  }, [progress])

  return (
    <div>
      <canvas ref={ref} className="block w-full rounded-xl" aria-label="Grid of 87,079 dots, one for each lap the model was trained on" />
      <div className="mt-3 flex justify-between text-[13px] text-dim">
        <span>
          <span className="tnum text-ink">{count.toLocaleString('en-US')}</span> laps loaded
        </span>
        <span>one dot = one lap</span>
      </div>
    </div>
  )
}

/* ---------- Predictor controls (mirror of the dashboard panel) ---------- */
function Segmented({ value, onChange, options }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/60 p-1">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={`relative min-h-11 rounded-lg text-[14px] font-semibold transition-colors ${value === o ? 'text-night' : 'text-mute hover:text-ink'}`}
        >
          {value === o && <motion.span layoutId={'seg' + options.join('')} className="absolute inset-0 rounded-lg" style={{ background: COMPOUND[o].color }} transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
          <span className="relative">{COMPOUND[o].name}</span>
        </button>
      ))}
    </div>
  )
}

function Predictor() {
  const [c, setC] = useState('S')
  const [age, setAge] = useState(15)
  const [lap, setLap] = useState(30)
  return (
    <SpotlightCard className="beam p-6 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="font-display text-[20px] font-bold [font-stretch:115%]">AI lap time predictor</div>
          <div className="text-[14px] text-mute">XGBoost · trained on {MODEL.laps.toLocaleString('en-US')} laps</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-right">
          <div className="text-[12px] text-dim">Accuracy</div>
          <div className="tnum font-display text-[18px] font-extrabold text-red">±{MODEL.mae}s MAE</div>
        </div>
      </div>
      <div className="mt-6 space-y-5">
        <div>
          <div className="mb-2 text-[14px] text-mute">Tyre compound</div>
          <Segmented value={c} onChange={setC} options={['S', 'M', 'H'].map((x) => x)} />
        </div>
        <label className="block">
          <div className="mb-1 flex justify-between text-[14px] text-mute">
            <span>Tyre age</span>
            <span className="tnum text-ink">{age} laps</span>
          </div>
          <input type="range" min="1" max="50" value={age} onChange={(e) => setAge(+e.target.value)} className="h-11 w-full" />
        </label>
        <label className="block">
          <div className="mb-1 flex justify-between text-[14px] text-mute">
            <span>Race lap</span>
            <span className="tnum text-ink">Lap {lap} of {TOTAL_LAPS}</span>
          </div>
          <input type="range" min="1" max={TOTAL_LAPS} value={lap} onChange={(e) => setLap(+e.target.value)} className="h-11 w-full" />
        </label>
      </div>
      <a href={DASHBOARD_URL} target="_blank" rel="noreferrer" className="mt-6 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white text-[15px] font-semibold text-night transition-transform hover:scale-[1.01]">
        Predict this lap on the dashboard
      </a>
      <p className="mt-3 text-[13px] text-dim">The model runs on the live dashboard; this panel shows its inputs.</p>
    </SpotlightCard>
  )
}

/* ---------- Strategy simulator teaser ---------- */
function StintBar({ stints, label }) {
  return (
    <div>
      <div className="mb-2 text-[13px] text-mute">{label}</div>
      <div className="relative h-7 rounded-md bg-white/5">
        {stints.map(([c, a, b], i) => (
          <motion.div
            key={i + c + a}
            layout
            transition={{ type: 'spring', stiffness: 260, damping: 30 }}
            className="absolute inset-y-0 flex items-center rounded-md border-r-2 border-pit pl-2 font-display text-[12px] font-extrabold"
            style={{ left: ((a - 1) / TOTAL_LAPS) * 100 + '%', width: ((b - a + 1) / TOTAL_LAPS) * 100 + '%', background: COMPOUND[c].color, color: COMPOUND[c].ink }}
          >
            {c}
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function Simulator() {
  const [s1, setS1] = useState('S')
  const [s2, setS2] = useState('H')
  const [pit, setPit] = useState(30)
  const pick = (v, set) => (
    <div className="flex gap-1.5">
      {['S', 'M', 'H'].map((c) => (
        <button key={c} onClick={() => set(c)} className={`grid size-11 place-items-center rounded-full transition-transform ${v === c ? 'scale-110' : 'opacity-40 hover:opacity-80'}`} aria-label={COMPOUND[c].name} aria-pressed={v === c}>
          <TyreDot c={c} size={30} />
        </button>
      ))}
    </div>
  )
  return (
    <SpotlightCard className="p-6 sm:p-8">
      <div className="font-display text-[20px] font-bold [font-stretch:115%]">Pit stop strategy simulator</div>
      <div className="text-[14px] text-mute">Compare a driver&rsquo;s actual strategy against your own, powered by the same model.</div>
      <div className="mt-6 space-y-4">
        <StintBar label="ALB · actual, Bahrain 2023" stints={ALB_STINTS} />
        <StintBar label="Your plan" stints={[[s1, 1, pit], [s2, pit + 1, TOTAL_LAPS]]} />
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <div className="mb-2 text-[13px] text-mute">Stint 1</div>
          {pick(s1, setS1)}
        </div>
        <div>
          <div className="mb-2 text-[13px] text-mute">Stint 2</div>
          {pick(s2, setS2)}
        </div>
      </div>
      <label className="mt-4 block">
        <div className="mb-1 flex justify-between text-[14px] text-mute">
          <span>Pit on lap</span>
          <span className="tnum text-ink">{pit}</span>
        </div>
        <input type="range" min="5" max="52" value={pit} onChange={(e) => setPit(+e.target.value)} className="h-11 w-full" />
      </label>
      <a href={DASHBOARD_URL} target="_blank" rel="noreferrer" className="mt-4 flex min-h-12 items-center justify-center rounded-xl border border-white/15 text-[15px] font-semibold hover:bg-white/5">
        Simulate it on the dashboard
      </a>
    </SpotlightCard>
  )
}

export function Machine() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.8', 'center 0.45'] })
  return (
    <section id="model" ref={ref} className="band relative z-10 bg-night py-[clamp(90px,12vw,170px)]">
      <div className="wrap">
        <div className="grid gap-12 lg:grid-cols-[1fr_1fr] lg:items-start">
          <div className="lg:sticky lg:top-28">
            <Kicker>Machine learning</Kicker>
            <RevealWords className="display text-[clamp(36px,4.6vw,64px)]" text="A model that has seen 87,079 laps." />
            <p className="mt-5 max-w-md text-[17px] text-mute">
              An XGBoost model predicts lap time from compound, tyre age and race lap, with a mean absolute error of{' '}
              <span className="text-ink">
                ±<NumberTicker value={MODEL.mae} format={(v) => v.toFixed(2)} />s
              </span>
              .
            </p>
            <div className="mt-8 max-w-lg">
              <LapField progress={scrollYProgress} />
            </div>
          </div>
          <div className="grid gap-6">
            <Predictor />
            <Simulator />
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------- Bento: the rest of the pit wall ---------- */
const DRIVERS = STRATEGY.map((r) => r.d)
const PICK_COLORS = ['#e10600', '#00d2be', '#ff8700']

export function Bento() {
  const [sel, setSel] = useState(['ALB', 'ALO', 'BOT'])
  const [season, setSeason] = useState('2023')
  const toggle = (d) => setSel((s) => (s.includes(d) ? s.filter((x) => x !== d) : [...s.slice(-2), d]))
  const rows = [40, 41, 42, 43, 44]
  const best = ALB[ALB_FASTEST_LAP - 1]

  return (
    <section id="bento" className="band relative z-10 bg-night pb-[clamp(90px,12vw,170px)]">
      <div className="wrap">
        <Kicker>Everything on the pit wall</Kicker>
        <RevealWords className="display max-w-[18ch] text-[clamp(34px,4.4vw,60px)]" text="One race at a time, in depth." />
        <div className="mt-12 grid gap-4 md:grid-cols-6">
          {/* race picker */}
          <SpotlightCard className="p-6 md:col-span-4">
            <div className="font-display text-[20px] font-bold [font-stretch:115%]">Pick any race</div>
            <p className="text-[14px] text-mute">Four seasons in the selector; every view below follows the race you choose.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {SEASONS.map((s) => (
                <button key={s} onClick={() => setSeason(s)} className={`min-h-11 rounded-full px-5 text-[14px] font-semibold transition-colors ${season === s ? 'bg-red text-white' : 'bg-white/5 text-mute hover:text-ink'}`}>
                  {s}
                </button>
              ))}
            </div>
            <div className="fade-x mt-5 overflow-hidden">
              <div className="marquee gap-2" style={{ '--dur': '50s' }}>
                {[...RACES, ...RACES].map((r, i) => (
                  <span key={i} className="mr-2 whitespace-nowrap rounded-lg border border-line bg-black/40 px-3 py-2 text-[14px] text-mute">
                    {r} Grand Prix
                  </span>
                ))}
              </div>
            </div>
          </SpotlightCard>

          {/* race position */}
          <SpotlightCard className="p-6 md:col-span-2">
            <div className="font-display text-[20px] font-bold [font-stretch:115%]">Race position</div>
            <p className="text-[14px] text-mute">Position every lap. Dips show pit stops, climbs show overtakes.</p>
            <svg viewBox="0 0 300 110" className="mt-4 w-full" aria-hidden>
              {[
                ['#e10600', 'M0,20 C40,22 60,18 80,26 S110,70 130,40 S190,30 220,34 S270,22 300,18'],
                ['#00d2be', 'M0,50 C30,46 70,40 100,44 S140,90 160,60 S230,50 300,46'],
              ].map(([c, d]) => (
                <motion.path key={c} d={d} fill="none" stroke={c} strokeWidth="2.5" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 2, ease: 'easeInOut' }} />
              ))}
            </svg>
            <p className="mt-1 text-[12px] text-dim">Illustration</p>
          </SpotlightCard>

          {/* driver chips */}
          <SpotlightCard className="p-6 md:col-span-3">
            <div className="font-display text-[20px] font-bold [font-stretch:115%]">Compare drivers</div>
            <p className="text-[14px] text-mute">Choose up to three; the same selection drives every chart.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {DRIVERS.map((d) => {
                const i = sel.indexOf(d)
                const on = i >= 0
                return (
                  <motion.button
                    key={d}
                    layout
                    onClick={() => toggle(d)}
                    aria-pressed={on}
                    className="min-h-10 rounded-full border px-3.5 text-[13px] font-bold"
                    style={{ borderColor: on ? PICK_COLORS[i] : '#2a2a2e', color: on ? PICK_COLORS[i] : '#a1a1aa', background: on ? PICK_COLORS[i] + '22' : 'transparent' }}
                  >
                    {d}
                  </motion.button>
                )
              })}
            </div>
          </SpotlightCard>

          {/* lap detail table */}
          <SpotlightCard className="p-6 md:col-span-3">
            <div className="flex items-baseline justify-between gap-4">
              <div className="font-display text-[20px] font-bold [font-stretch:115%]">Driver lap detail</div>
              <div className="text-[13px] text-dim">ALB, laps 40–44</div>
            </div>
            <table className="tnum mt-4 w-full text-[14px]">
              <thead>
                <tr className="text-left text-[12px] text-dim">
                  <th className="pb-2 font-medium">Lap</th>
                  <th className="pb-2 font-medium">Time</th>
                  <th className="pb-2 font-medium">Tyre</th>
                  <th className="pb-2 text-right font-medium">Δ fastest</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => {
                  const t = ALB[l - 1]
                  const st = ALB_STINTS.find(([, a, b]) => l >= a && l <= b)
                  const isBest = l === ALB_FASTEST_LAP
                  return (
                    <tr key={l} className="border-t border-line">
                      <td className="py-2 text-mute">{l}</td>
                      <td className={`py-2 ${isBest ? 'font-semibold text-red' : ''}`}>{fmt(t)}</td>
                      <td className="py-2">
                        <span className="flex items-center gap-2 whitespace-nowrap">
                          <TyreDot c={st[0]} size={18} /> {l - st[1] + 1}
                        </span>
                      </td>
                      <td className="py-2 text-right text-mute">{isBest ? '—' : '+' + (t - best).toFixed(3) + 's'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </SpotlightCard>
        </div>
      </div>
    </section>
  )
}

/* ---------- Finale: launch ---------- */
export function Finale() {
  const ref = useRef(null)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start end', 'end end'] })
  const launched = useRef(false)
  useMotionValueEvent(p, 'change', (v) => {
    scene.finale = v
    if (v > 0.55 && !launched.current) { launched.current = true; const g = sfx.grid(0.36); if (g) g.go(); else sfx.launch(0.36) }
    if (v < 0.3) launched.current = false
  })
  const op = useTransform(p, [0.3, 0.45], [0, 1])
  const y = useTransform(p, [0.3, 0.5], [60, 0])
  const scale = useTransform(p, [0.3, 1], [0.9, 1.04])
  return (
    <section ref={ref} className="relative z-10 h-[260vh]">
      <div className="band sticky top-0 flex h-svh items-start justify-center pt-[16vh] text-center">
        <motion.div style={{ opacity: op, y, scale }}>
          <h2 className="display text-[clamp(64px,13vw,200px)] [font-stretch:125%]">Lights out.</h2>
          <p className="mx-auto mt-4 max-w-md text-[17px] text-mute">Pick a race and start reading it like an engineer.</p>
          <div className="mt-8 flex justify-center">
            <ShimmerButton href={DASHBOARD_URL}>Open the dashboard</ShimmerButton>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
