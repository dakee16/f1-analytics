import { useRef } from 'react'
import { motion, useMotionValueEvent, useScroll, useTransform } from 'framer-motion'
import { scene } from '../store'
import * as sfx from '../sfx'
import { PODIUM, FASTEST } from '../data'
import { Kicker, RevealWords, TiltCard } from '../ui'

/* ---------- Sticky exploded-view chapter ---------- */
export function Anatomy() {
  const ref = useRef(null)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const phase = useRef(0) // 0 assembled, 1 exploded
  useMotionValueEvent(p, 'change', (v) => {
    scene.anatomy = v
    // parts fly apart / lock back together
    const next = v > 0.18 && v < 0.8 ? 1 : 0
    if (next !== phase.current) {
      phase.current = next
      if (next) sfx.whoosh(1.1, 220, 2600, 0.14)
      else { sfx.whoosh(0.7, 2200, 300, 0.1); setTimeout(() => sfx.click(0.14, 420), 550) }
    }
  })

  const aOp = useTransform(p, [0, 0.05, 0.16, 0.22], [0, 1, 1, 0])
  const aY = useTransform(p, [0, 0.05, 0.22], [40, 0, -40])
  const bOp = useTransform(p, [0.24, 0.3, 0.66, 0.72], [0, 1, 1, 0])
  const bY = useTransform(p, [0.24, 0.3, 0.72], [40, 0, -40])
  const cOp = useTransform(p, [0.82, 0.9, 1], [0, 1, 1])
  const cY = useTransform(p, [0.82, 0.9], [40, 0])
  const rail = useTransform(p, [0, 1], ['0%', '100%'])

  return (
    <section id="anatomy" ref={ref} className="relative z-10 h-[560vh]">
      <div className="sticky top-0 h-svh overflow-hidden">
        {/* progress rail */}
        <div className="absolute right-[max(5vw,18px)] top-1/2 hidden h-48 w-[2px] -translate-y-1/2 bg-white/10 md:block">
          <motion.div style={{ height: rail }} className="w-full bg-red" />
        </div>

        <motion.div style={{ opacity: aOp, y: aY }} className="band absolute inset-x-0 bottom-[10vh]">
          <div className="wrap">
            <Kicker>Anatomy</Kicker>
            <h2 className="display max-w-[14ch] text-[clamp(38px,5.4vw,80px)]">Built like the car it measures.</h2>
            <p className="mt-5 max-w-md text-[17px] text-mute">Every system on a race car leaves a trace in the timing data. Keep scrolling to take it apart.</p>
          </div>
        </motion.div>

        <motion.div style={{ opacity: bOp, y: bY }} className="band absolute inset-x-0 top-[14vh]">
          <div className="wrap">
            <div className="max-w-sm rounded-2xl border border-white/10 bg-black/55 p-5 backdrop-blur-xl">
              <p className="font-display text-[22px] font-bold leading-tight [font-stretch:115%]">Six systems, six views.</p>
              <p className="mt-2 text-[15px] text-mute">Each part maps to a panel on the dashboard: tyres to stints, aero to pace, the power unit to the predictor.</p>
            </div>
          </div>
        </motion.div>

        <motion.div style={{ opacity: cOp, y: cY }} className="band absolute inset-x-0 top-[16vh] text-center">
          <h2 className="display mx-auto max-w-[18ch] text-[clamp(36px,5vw,72px)]">Put back together, it&rsquo;s one pit wall.</h2>
        </motion.div>
      </div>
    </section>
  )
}

/* ---------- Race overview: podium + fastest lap ---------- */
const heights = { 1: 'h-[300px]', 2: 'h-[240px]', 3: 'h-[200px]' }
const tone = {
  1: 'from-[#3a2f0a] to-[#14110a] border-[#6b5a1a]',
  2: 'from-[#26272b] to-[#111113] border-[#3d3e44]',
  3: 'from-[#33200f] to-[#120c07] border-[#5c3a1c]',
}
export function Overview() {
  const ref = useRef(null)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start end', 'center center'] })
  const rise = [useTransform(p, [0.2, 1], [180, 0]), useTransform(p, [0.1, 0.9], [220, 0]), useTransform(p, [0.3, 1], [160, 0])]

  return (
    <section ref={ref} className="band relative z-10 bg-night py-[clamp(80px,12vw,160px)]">
      <div className="wrap grid gap-14 lg:grid-cols-[1fr_1.15fr] lg:items-end">
        <div>
          <Kicker>Race overview</Kicker>
          <RevealWords className="display text-[clamp(36px,4.6vw,64px)]" text="The result, before you dig in." />
          <p className="mt-6 max-w-md text-[17px] text-mute">Pick a season and a race, and the page opens on the podium and the fastest lap of the race before any chart.</p>

          <TiltCard className="mt-10 max-w-sm">
            <div className="rounded-3xl border border-red/30 bg-gradient-to-br from-[#2a0605] to-pit p-7">
              <div className="text-[13px] text-mute">Fastest lap of the race</div>
              <div className="mt-2 font-display text-[clamp(44px,5vw,64px)] font-extrabold leading-none text-red [font-stretch:110%]">
                {FASTEST.time}
              </div>
              <div className="mt-3 text-[15px] text-ink">
                {FASTEST.driver} <span className="text-dim">· Lap {FASTEST.lap}</span>
              </div>
            </div>
          </TiltCard>
          <p className="mt-4 text-[13px] text-dim">Figures from the dashboard&rsquo;s Bahrain Grand Prix 2023 view.</p>
        </div>

        <div className="flex items-end justify-center gap-3 sm:gap-5" aria-label="Podium: VER first, PER second, ALO third">
          {PODIUM.map((d, i) => (
            <motion.div key={d.code} style={{ y: rise[i] }} className="w-[30%] max-w-[190px]">
              <TiltCard max={14}>
                <div className={`relative flex ${heights[d.pos]} flex-col justify-between overflow-hidden rounded-t-3xl border border-b-0 bg-gradient-to-b p-5 ${tone[d.pos]}`}>
                  <div>
                    <div className="font-display text-[clamp(24px,3vw,38px)] font-extrabold [font-stretch:120%]">{d.code}</div>
                    <div className="text-[13px] text-mute">P{d.pos}</div>
                  </div>
                  <div className="font-display text-[clamp(64px,9vw,120px)] font-black leading-[0.8] text-white/10 [font-stretch:125%]">{d.pos}</div>
                </div>
              </TiltCard>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
