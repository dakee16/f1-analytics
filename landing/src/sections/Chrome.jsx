import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion'
import { DASHBOARD_URL } from '../store'
import * as sfx from '../sfx'

/* ---------- Start-lights preloader ---------- */
export function Preloader({ onDone }) {
  const [lit, setLit] = useState(0)
  const [out, setOut] = useState(false)
  const [gone, setGone] = useState(false)
  const [waiting, setWaiting] = useState(false) // sound is on but the browser needs a click before it can play
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      setGone(true)
      onDone()
      return
    }
    const timers = []
    let grid = null
    const revs = () => { if (!grid) grid = sfx.grid(0.3) }
    const run = () => {
      setWaiting(false)
      timers.push(setTimeout(revs, 120))
      for (let i = 1; i <= 5; i++) timers.push(setTimeout(() => { setLit(i); sfx.beep(i === 5 ? 880 : 760); if (i < 5) revs() }, 200 + i * 700))
      const go = 200 + 5 * 700 + 450 + Math.random() * 700
      timers.push(setTimeout(() => { setOut(true); if (grid) grid.go(); else sfx.launch(0.28) }, go))
      timers.push(setTimeout(() => { setGone(true); onDone() }, go + 450))
    }
    let cancel = () => { }
    if (sfx.needsGesture()) { setWaiting(true); cancel = sfx.afterUnlock(run) }
    else run()
    return () => { cancel(); timers.forEach(clearTimeout); grid?.cancel() }
  }, []) // eslint-disable-line

  return (
    <AnimatePresence>
      {!gone && (
        <motion.div
          key="pre"
          className={`fixed inset-0 z-[100] grid place-items-center bg-night ${waiting ? 'cursor-pointer' : ''}`}
          exit={{ clipPath: 'inset(0 0 100% 0)' }}
          initial={{ clipPath: 'inset(0 0 0% 0)' }}
          transition={{ duration: 0.9, ease: [0.76, 0, 0.24, 1] }}
        >
          <div className="flex flex-col items-center gap-8">
            <div className="flex gap-3 rounded-2xl border border-white/10 bg-[#0d0d0f] p-3 shadow-2xl sm:gap-4 sm:p-4">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="flex flex-col gap-2 rounded-xl bg-black p-2 sm:p-2.5">
                  {[0, 1].map((r) => {
                    const on = lit > i && !out && r === 1
                    return (
                      <div
                        key={r}
                        className="size-9 rounded-full transition-all duration-100 sm:size-12"
                        style={{
                          background: on ? 'radial-gradient(circle at 40% 35%, #ff8a80, #ff1a0d 45%, #a00000)' : '#1a1a1d',
                          boxShadow: on ? '0 0 30px 6px rgba(255,20,10,0.7)' : 'inset 0 2px 6px rgba(0,0,0,0.8)',
                        }}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
            <div className="h-6 font-display text-[15px] font-semibold text-mute [font-stretch:115%]">
              {out ? <span className="text-ink">Lights out.</span> : waiting ? <span className="text-ink">Click anywhere to start the engines</span> : 'Loading the garage'}
            </div>
            {waiting && (
              <button
                className="-mt-4 text-[13px] text-mute underline decoration-white/20 underline-offset-4 hover:text-ink"
                onPointerDown={(e) => { e.stopPropagation(); sfx.setEnabled(false) }}
              >
                Enter without sound
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ---------- Sound toggle (sound starts after the first click or key press) ---------- */
function SoundToggle() {
  const [on, setOn] = useState(sfx.isEnabled())
  useEffect(() => sfx.onChange(setOn), [])
  return (
    <button
      onClick={() => { sfx.setEnabled(!on); if (!on) setTimeout(() => sfx.click(0.1), 60) }}
      aria-label={on ? 'Mute sound' : 'Turn sound on'}
      aria-pressed={on}
      title={on ? 'Sound on' : 'Sound off'}
      className="grid size-10 place-items-center rounded-full border border-white/15 bg-white/5 text-mute backdrop-blur hover:bg-white/10 hover:text-ink"
    >
      {on ? (
        <svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 6h2.5L8 3v10L4.5 10H2z" fill="currentColor" /><path d="M10.5 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6.5 6.5 0 0 1 0 9" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" /></svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 16 16"><path d="M2 6h2.5L8 3v10L4.5 10H2z" fill="currentColor" /><path d="M11 6l4 4M15 6l-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
      )}
    </button>
  )
}

/* ---------- Nav + scroll progress ---------- */
export function Nav({ lenis }) {
  const { scrollYProgress, scrollY } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30 })
  const [solid, setSolid] = useState(false)
  useEffect(() => scrollY.on('change', (v) => setSolid(v > 40)), [scrollY])
  const go = (id) => (e) => {
    e.preventDefault()
    lenis?.current ? lenis.current.scrollTo('#' + id, { offset: 0, duration: 1.6 }) : document.getElementById(id)?.scrollIntoView()
  }
  const links = [
    ['anatomy', 'Anatomy'],
    ['trace', 'Lap trace'],
    ['strategy', 'Strategy'],
    ['model', 'Predictor'],
  ]
  return (
    <motion.header
      initial={{ y: -80 }}
      animate={{ y: 0 }}
      transition={{ delay: 2.9, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-x-0 top-0 z-50"
    >
      <div className={`transition-colors duration-500 ${solid ? 'bg-night/70 backdrop-blur-xl' : ''}`}>
        <nav className="band wrap flex h-16 items-center justify-between gap-6">
          <a href="#top" onClick={go('top')} className="flex items-center gap-3">
            <span className="h-7 w-[5px] rounded-full bg-red" />
            <span className="font-display text-[17px] font-extrabold [font-stretch:115%]">F1 Analytics</span>
          </a>
          <div className="hidden items-center gap-1 md:flex">
            {links.map(([id, l]) => (
              <a key={id} href={'#' + id} onClick={go(id)} className="rounded-full px-4 py-2 text-[14px] text-mute transition-colors hover:bg-white/5 hover:text-ink">
                {l}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-2">
          <SoundToggle />
          <a href={DASHBOARD_URL} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-full border border-white/15 bg-white/5 px-4 text-[14px] font-medium backdrop-blur hover:bg-white/10">
            Open dashboard
          </a>
          </div>
        </nav>
      </div>
      <motion.div style={{ scaleX, transformOrigin: '0 50%' }} className="h-[2px] bg-red" />
    </motion.header>
  )
}

/* ---------- Footer ---------- */
export function Footer() {
  return (
    <footer className="band relative z-10 border-t border-line bg-night py-12">
      <div className="wrap flex flex-col justify-between gap-6 text-[14px] text-dim sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="h-6 w-[4px] rounded-full bg-red" />
          <span className="font-display font-extrabold text-ink [font-stretch:115%]">F1 Analytics</span>
        </div>
        <p className="max-w-md">An independent fan-made analytics project. Not affiliated with Formula 1 or any team.</p>
        <a href={DASHBOARD_URL} target="_blank" rel="noreferrer" className="text-ink underline decoration-red underline-offset-4">
          f1-analytics-theta.vercel.app
        </a>
      </div>
    </footer>
  )
}
