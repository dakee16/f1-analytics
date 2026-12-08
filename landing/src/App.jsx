import { useEffect, useRef, useState } from 'react'
import { animate, motion, useMotionValue } from 'framer-motion'
import Lenis from 'lenis'
import Scene from './three/Scene'
import PartLabels from './three/PartLabels'
import { scene } from './store'
import { Preloader, Nav, Footer } from './sections/Chrome'
import { Hero, RaceMarquee } from './sections/Hero'
import { Anatomy, Overview } from './sections/Anatomy'
import { LapTrace, StrategyReplay } from './sections/Telemetry'
import { Machine, Bento, Finale } from './sections/Machine'

if (typeof window !== 'undefined') window.__scene = scene

export default function App() {
  const [ready, setReady] = useState(false)
  const [active, setActive] = useState(true)
  const lenis = useRef(null)
  const canvasOpacity = useMotionValue(1)

  // smooth scroll
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const l = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 })
    lenis.current = l
    window.__lenis = l
    let id
    const raf = (t) => {
      l.raf(t)
      id = requestAnimationFrame(raf)
    }
    id = requestAnimationFrame(raf)
    return () => {
      cancelAnimationFrame(id)
      l.destroy()
    }
  }, [])

  // pointer + scroll velocity + canvas visibility
  useEffect(() => {
    const onMove = (e) => {
      scene.mx = (e.clientX / innerWidth) * 2 - 1
      scene.my = (e.clientY / innerHeight) * 2 - 1
    }
    let lastY = scrollY, lastT = performance.now()
    let on = true
    const onScroll = () => {
      const now = performance.now()
      const v = ((scrollY - lastY) / Math.max(1, now - lastT)) * 1000
      scene.velocity = scene.velocity * 0.6 + v * 0.4
      lastY = scrollY
      lastT = now
      const an = document.getElementById('anatomy')?.getBoundingClientRect()
      const fin = document.getElementById('finale')?.getBoundingClientRect()
      const showTop = an ? an.bottom > 0 : true
      const showEnd = fin ? fin.top < innerHeight : false
      const vis = showTop || showEnd
      if (vis !== on) {
        on = vis
        setActive(vis)
      }
    }
    const decay = setInterval(() => (scene.velocity *= 0.85), 60)
    addEventListener('pointermove', onMove, { passive: true })
    addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => {
      removeEventListener('pointermove', onMove)
      removeEventListener('scroll', onScroll)
      clearInterval(decay)
    }
  }, [])

  const start = () => {
    setReady(true)
    animate(0, 1, { duration: 2.6, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => (scene.intro = v) })
  }

  return (
    <div className="grain">
      <Preloader onDone={start} />
      <motion.div aria-hidden style={{ opacity: canvasOpacity }} className="fixed inset-0 z-0">
        <Scene active={active} />
      </motion.div>
      <PartLabels />
      {/* soft floor-level gradient so text over the 3D stays readable */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-[1] h-[45vh] bg-gradient-to-t from-night/85 via-night/40 to-transparent" />
      <Nav lenis={lenis} />
      <main>
        <Hero ready={ready} />
        <RaceMarquee />
        <Anatomy />
        <Overview />
        <LapTrace />
        <StrategyReplay />
        <Machine />
        <Bento />
        <div id="finale">
          <Finale />
        </div>
      </main>
      <Footer />
    </div>
  )
}
