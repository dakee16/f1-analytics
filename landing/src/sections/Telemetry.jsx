import { useMemo, useRef, useState } from 'react'
import { motion, useMotionValueEvent, useScroll, useTransform } from 'framer-motion'
import { ALB, ALB_STINTS, ALB_FASTEST_LAP, ALB_AVG, STRATEGY, TOTAL_LAPS, COMPOUND, fmt } from '../data'
import { Kicker, TyreDot } from '../ui'

/* ======================= Lap trace ======================= */
const W = 1000, H = 400, PL = 0, PR = 0, PT = 16, PB = 16
const YMIN = 96, YMAX = 131
const xOf = (lap) => PL + ((lap - 1) / (TOTAL_LAPS - 1)) * (W - PL - PR)
const yOf = (t) => PT + (1 - (Math.min(t, YMAX) - YMIN) / (YMAX - YMIN)) * (H - PT - PB)

function smoothPath(pts) {
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`
  }
  return d
}

const stintAt = (lap) => ALB_STINTS.find(([, a, b]) => lap >= a && lap <= b)
const PITS = [12, 27, 41]

export function LapTrace() {
  const ref = useRef(null)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const lapMV = useTransform(p, [0.08, 0.88], [1, TOTAL_LAPS], { clamp: true })
  const clipW = useTransform(lapMV, (l) => xOf(l))
  const dotX = useTransform(lapMV, (l) => (xOf(l) / W) * 100 + '%')
  const dotY = useTransform(lapMV, (l) => {
    const i = Math.floor(l) - 1
    const f = l - Math.floor(l)
    const a = ALB[i], b = ALB[Math.min(i + 1, ALB.length - 1)]
    return (yOf(a + (b - a) * f) / H) * 100 + '%'
  })
  const [lap, setLap] = useState(1)
  useMotionValueEvent(lapMV, 'change', (v) => setLap(Math.max(1, Math.min(TOTAL_LAPS, Math.floor(v)))))

  const path = useMemo(() => smoothPath(ALB.map((t, i) => [xOf(i + 1), yOf(t)])), [])
  const area = path + ` L${xOf(TOTAL_LAPS)},${H} L${xOf(1)},${H} Z`
  const st = stintAt(lap)
  const age = lap - st[1] + 1
  const t = ALB[lap - 1]
  const best = Math.min(...ALB)

  return (
    <section id="trace" ref={ref} className="relative z-10 h-[340vh] bg-night">
      <div className="band sticky top-0 flex h-svh flex-col justify-center py-20">
        <div className="wrap w-full">
          <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <Kicker>Lap time comparison</Kicker>
              <h2 className="display max-w-[16ch] text-[clamp(34px,4.4vw,60px)]">Scroll, and the race plays back.</h2>
              <p className="mt-4 max-w-lg text-[16px] text-mute">Alexander Albon&rsquo;s 57 laps of Bahrain 2023. The spikes are pit stops; the flat stretches are tyre management.</p>
            </div>
            {/* live readout */}
            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-line bg-line text-left">
              <div className="bg-pit px-3 py-3 sm:px-5 sm:py-4">
                <div className="text-[13px] text-dim">Lap</div>
                <div className="tnum font-display text-[22px] font-extrabold [font-stretch:115%] sm:text-[30px]">
                  {lap}<span className="text-[16px] text-dim">/{TOTAL_LAPS}</span>
                </div>
              </div>
              <div className="bg-pit px-3 py-3 sm:px-5 sm:py-4">
                <div className="text-[13px] text-dim">Lap time</div>
                <div className={`tnum whitespace-nowrap font-display text-[22px] font-extrabold [font-stretch:105%] sm:text-[30px] ${t === best ? 'text-red' : ''}`}>{fmt(t)}</div>
              </div>
              <div className="bg-pit px-3 py-3 sm:px-5 sm:py-4">
                <div className="text-[13px] text-dim">Tyre</div>
                <div className="mt-1.5 flex items-center gap-2 whitespace-nowrap text-[15px]">
                  <TyreDot c={st[0]} /> {age} {age === 1 ? 'lap' : 'laps'}
                </div>
              </div>
            </div>
          </div>

          <div className="relative mt-10">
            {/* y labels */}
            <div className="tnum pointer-events-none absolute inset-y-0 left-0 z-10 text-[12px] text-dim">
              {[100, 110, 120, 130].map((v) => (
                <div key={v} className="absolute -translate-y-1/2" style={{ top: (yOf(v) / H) * 100 + '%' }}>
                  {fmt(v).slice(0, 4)}
                </div>
              ))}
            </div>
            <div className="relative ml-10 h-[clamp(240px,42svh,420px)]">
              <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-label="Lap time chart, Albon, Bahrain 2023">
                <defs>
                  <linearGradient id="fillg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#e10600" stopOpacity="0.35" />
                    <stop offset="1" stopColor="#e10600" stopOpacity="0" />
                  </linearGradient>
                  <clipPath id="reveal">
                    <motion.rect x="0" y="-20" height={H + 40} style={{ width: clipW }} />
                  </clipPath>
                </defs>
                {[100, 110, 120, 130].map((v) => (
                  <line key={v} x1="0" x2={W} y1={yOf(v)} y2={yOf(v)} stroke="#1f1f23" vectorEffect="non-scaling-stroke" />
                ))}
                {/* stint bands */}
                {ALB_STINTS.map(([c, a, b]) => (
                  <rect key={a} x={xOf(a)} width={xOf(b) - xOf(a)} y={H - 6} height="6" fill={COMPOUND[c].color} opacity="0.85" />
                ))}
                <path d={path} fill="none" stroke="#2a2a2f" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                <g clipPath="url(#reveal)">
                  <path d={area} fill="url(#fillg)" />
                  <path d={path} fill="none" stroke="#ff2a20" strokeWidth="2.5" vectorEffect="non-scaling-stroke" style={{ filter: 'drop-shadow(0 0 6px rgba(255,30,20,0.8))' }} />
                </g>
              </svg>
              {/* annotations */}
              {PITS.map((l) => (
                <motion.div
                  key={l}
                  initial={false}
                  animate={{ opacity: lap >= l ? 1 : 0, y: lap >= l ? 0 : 8 }}
                  className="absolute -translate-x-1/2 -translate-y-[130%] whitespace-nowrap rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-[12px] text-ink backdrop-blur"
                  style={{ left: (xOf(l) / W) * 100 + '%', top: (yOf(ALB[l - 1]) / H) * 100 + '%' }}
                >
                  Pit · lap {l}
                </motion.div>
              ))}
              <motion.div
                initial={false}
                animate={{ opacity: lap >= ALB_FASTEST_LAP ? 1 : 0, scale: lap >= ALB_FASTEST_LAP ? 1 : 0.8 }}
                className="absolute -translate-x-1/2 translate-y-3 whitespace-nowrap rounded-full bg-red px-2.5 py-1 text-[12px] font-semibold text-white"
                style={{ left: (xOf(ALB_FASTEST_LAP) / W) * 100 + '%', top: (yOf(best) / H) * 100 + '%' }}
              >
                Fastest · {fmt(best)}
              </motion.div>
              {/* playhead */}
              <motion.div style={{ left: dotX }} className="absolute inset-y-0 w-px bg-gradient-to-b from-transparent via-white/30 to-transparent" />
              <motion.div style={{ left: dotX, top: dotY }} className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-red shadow-[0_0_20px_4px_rgba(255,30,20,0.7)]" />
            </div>
            <div className="ml-10 mt-3 flex justify-between text-[12px] text-dim">
              <span>Lap 1</span>
              <span>Average lap {ALB_AVG}</span>
              <span>Lap {TOTAL_LAPS}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ======================= Tyre strategy replay ======================= */
function Stint({ lapMV, c, a, b }) {
  const width = useTransform(lapMV, (l) => (Math.max(0, Math.min(l, b) - (a - 1)) / TOTAL_LAPS) * 100 + '%')
  const left = ((a - 1) / TOTAL_LAPS) * 100 + '%'
  const len = b - a + 1
  return (
    <motion.div className="absolute inset-y-0 overflow-hidden" style={{ left, width }} title={`${COMPOUND[c].name} · Laps ${a}–${b}`}>
      <div className="absolute inset-y-0 left-0 rounded-[5px]" style={{ width: 'calc(100% - 2px)', background: COMPOUND[c].color }} />
      {len >= 4 && <span className="absolute left-1.5 top-1/2 -translate-y-1/2 font-display text-[11px] font-extrabold" style={{ color: COMPOUND[c].ink }}>{c}</span>}
    </motion.div>
  )
}

function Row({ lapMV, row, lap }) {
  const end = row.s[row.s.length - 1][2]
  const out = row.dnf && lap > end
  const done = lap >= end
  const pits = row.s.length - 1
  return (
    <div className="grid grid-cols-[46px_minmax(0,1fr)_56px] items-center gap-3 sm:grid-cols-[56px_minmax(0,1fr)_74px]">
      <div className={`font-display text-[13px] font-bold [font-stretch:110%] ${['VER', 'PER', 'ALO'].includes(row.d) ? 'text-ink' : 'text-mute'}`}>{row.d}</div>
      <div className="relative h-[clamp(12px,2.2svh,20px)] rounded-[5px] bg-white/[0.04]">
        {row.s.map(([c, a, b]) => (
          <Stint key={a} lapMV={lapMV} c={c} a={a} b={b} />
        ))}
      </div>
      <div className="text-right text-[12px]">
        {out ? <span className="font-semibold text-red">DNF</span> : done ? <span className="text-dim">{pits} {pits === 1 ? 'stop' : 'stops'}</span> : null}
      </div>
    </div>
  )
}

export function StrategyReplay() {
  const ref = useRef(null)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const lapMV = useTransform(p, [0.06, 0.86], [0, TOTAL_LAPS], { clamp: true })
  const [lap, setLap] = useState(0)
  useMotionValueEvent(lapMV, 'change', (v) => setLap(Math.floor(v)))
  const clock = useTransform(lapMV, [0, TOTAL_LAPS], ['0%', '100%'])

  return (
    <section id="strategy" ref={ref} className="relative z-10 h-[320vh] bg-[#08080a]">
      <div className="band sticky top-0 flex h-svh flex-col justify-center pb-6 pt-20">
        <div className="wrap grid w-full gap-6 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:gap-10">
          <div>
            <Kicker>Tire strategy</Kicker>
            <h2 className="display max-w-[12ch] text-[clamp(30px,4.4vw,60px)]">Every stint, every driver.</h2>
            <p className="mt-4 hidden max-w-md text-[16px] text-mute sm:block">Twenty cars, one race clock. Scroll to run Bahrain 2023 from lights out to the flag and watch the pit windows open.</p>
            <div className="mt-4 font-display font-extrabold [font-stretch:120%] sm:mt-8">
              <span className="tnum text-[clamp(56px,9vw,128px)] leading-none">{String(Math.max(lap, 1)).padStart(2, '0')}</span>
              <span className="tnum text-[28px] text-dim">/{TOTAL_LAPS}</span>
            </div>
            <div className="mt-2 h-[3px] max-w-xs overflow-hidden rounded bg-white/10">
              <motion.div style={{ width: clock }} className="h-full bg-red" />
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-[14px] text-mute sm:mt-6">
              {Object.entries(COMPOUND).map(([k, v]) => (
                <span key={k} className="flex items-center gap-2">
                  <TyreDot c={k} size={20} /> {v.name}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-[clamp(4px,0.8svh,8px)]">
            {STRATEGY.map((row) => (
              <Row key={row.d} row={row} lapMV={lapMV} lap={lap} />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
