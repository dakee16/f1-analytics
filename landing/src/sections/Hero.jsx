import { useRef } from 'react'
import { motion, useMotionValueEvent, useScroll, useTransform } from 'framer-motion'
import { scene, DASHBOARD_URL } from '../store'
import { RACES, SEASONS } from '../data'
import { ShimmerButton, GhostButton, NumberTicker } from '../ui'

const ease = [0.16, 1, 0.3, 1]

export function Hero({ ready }) {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  useMotionValueEvent(scrollYProgress, 'change', (v) => (scene.hero = v))
  const y = useTransform(scrollYProgress, [0, 1], [0, -160])
  const blur = useTransform(scrollYProgress, [0, 0.6], ['blur(0px)', 'blur(12px)'])
  const op = useTransform(scrollYProgress, [0, 0.6], [1, 0])

  const lines = ['Every lap,', 'decoded.']
  return (
    <section id="top" ref={ref} className="relative z-10 h-[115svh]">
      <motion.div style={{ y, filter: blur, opacity: op }} className="band sticky top-0 flex h-svh flex-col justify-end pb-[9vh] pt-24">
        <div className="wrap w-full">
          <h1 className="display text-[clamp(52px,9.2vw,148px)] [font-stretch:125%]" aria-label="Every lap, decoded.">
            {lines.map((l, i) => (
              <span key={l} className="block overflow-hidden pb-[0.06em]">
                <motion.span
                  className={`block ${i === 1 ? 'text-transparent [-webkit-text-stroke:2px_#fff]' : ''}`}
                  initial={{ y: '105%' }}
                  animate={ready ? { y: '0%' } : {}}
                  transition={{ duration: 1.2, delay: 0.25 + i * 0.12, ease }}
                >
                  {l}
                </motion.span>
              </span>
            ))}
          </h1>
          <div className="mt-8 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={ready ? { opacity: 1, y: 0 } : {}} transition={{ duration: 1, delay: 0.7, ease }} className="max-w-[520px]">
              <p className="text-[17px] text-mute">
                Lap times, race positions, tyre stints and a machine-learning lap-time predictor for every Grand Prix from 2023 to 2026, on one pit wall.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <ShimmerButton href={DASHBOARD_URL}>Open the dashboard</ShimmerButton>
                <GhostButton href="#anatomy">Take the car apart</GhostButton>
              </div>
            </motion.div>
            <motion.dl initial={{ opacity: 0, y: 20 }} animate={ready ? { opacity: 1, y: 0 } : {}} transition={{ duration: 1, delay: 0.9, ease }} className="grid grid-cols-3 gap-6 sm:gap-10">
              {[
                [SEASONS.length, 'seasons'],
                [RACES.length, 'Grands Prix in 2023'],
                [87079, 'laps in the model'],
              ].map(([v, l]) => (
                <div key={l} className="border-l border-white/15 pl-4">
                  <dt className="font-display text-[clamp(26px,3vw,40px)] font-extrabold [font-stretch:115%]">{ready ? <NumberTicker value={v} /> : 0}</dt>
                  <dd className="text-[13px] text-mute">{l}</dd>
                </div>
              ))}
            </motion.dl>
          </div>
        </div>
      </motion.div>
    </section>
  )
}

export function RaceMarquee() {
  const row = (list, cls, dur, rev) => (
    <div className="fade-x overflow-hidden py-2">
      <div className={`marquee ${rev ? 'rev' : ''}`} style={{ '--dur': dur }}>
        {[...list, ...list].map((r, i) => (
          <span key={i} className={`flex items-center gap-6 pr-6 font-display text-[clamp(34px,5vw,72px)] font-extrabold [font-stretch:120%] ${cls}`}>
            {r}
            <span className="inline-block size-3 rotate-45 bg-red" />
          </span>
        ))}
      </div>
    </div>
  )
  return (
    <section aria-label="Every race on the calendar" className="relative z-10 overflow-hidden border-y border-line bg-night py-10">
      {row(RACES.slice(0, 11), 'text-ink', '60s')}
      {row(RACES.slice(11), 'text-transparent [-webkit-text-stroke:1.5px_#52525b]', '70s', true)}
    </section>
  )
}
