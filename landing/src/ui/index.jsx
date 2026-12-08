import { useEffect, useRef, useState } from 'react'
import { motion, useInView, useMotionValue, useSpring, useTransform, animate } from 'framer-motion'

/* ---------- Shimmer button (Magic UI–style) ---------- */
export function ShimmerButton({ href, children, className = '', ...rest }) {
  return (
    <motion.a
      href={href}
      target={href?.startsWith('http') ? '_blank' : undefined}
      rel="noreferrer"
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      className={`shimmer inline-flex min-h-12 items-center gap-2 rounded-full bg-red px-6 font-display text-[15px] font-bold text-white shadow-[0_10px_40px_-10px_rgba(225,6,0,0.9),inset_0_1px_0_rgba(255,255,255,0.35)] [font-stretch:110%] ${className}`}
      {...rest}
    >
      {children}
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M3 8h9M8.5 4l4 4-4 4" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </motion.a>
  )
}

export function GhostButton({ href, children, className = '' }) {
  return (
    <motion.a
      href={href}
      whileHover={{ backgroundColor: 'rgba(255,255,255,0.1)' }}
      className={`inline-flex min-h-12 items-center rounded-full border border-white/15 bg-white/5 px-6 text-[15px] font-medium text-ink backdrop-blur-md ${className}`}
    >
      {children}
    </motion.a>
  )
}

/* ---------- Number ticker ---------- */
export function NumberTicker({ value, format = (v) => Math.round(v).toLocaleString('en-US'), duration = 1.8, className = '' }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, margin: '-10% 0px' })
  const [text, setText] = useState(format(0))
  useEffect(() => {
    if (!inView) return
    const c = animate(0, value, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setText(format(v)) })
    return () => c.stop()
  }, [inView]) // eslint-disable-line
  return (
    <span ref={ref} className={`tnum ${className}`}>
      {text}
    </span>
  )
}

/* ---------- Word-by-word masked reveal ---------- */
export function RevealWords({ text, className = '', delay = 0, play = true, as: Tag = 'h2' }) {
  const words = text.split(' ')
  return (
    <Tag className={className} aria-label={text}>
      {words.map((w, i) => (
        <span key={i} aria-hidden className="inline-block overflow-hidden pb-[0.12em] align-top">
          <motion.span
            className="inline-block"
            initial={{ y: '110%', rotate: 4 }}
            animate={play ? undefined : { y: '110%' }}
            whileInView={play ? { y: '0%', rotate: 0 } : undefined}
            viewport={{ once: true, margin: '-5% 0px' }}
            transition={{ duration: 0.9, delay: delay + i * 0.06, ease: [0.16, 1, 0.3, 1] }}
          >
            {w}
            {i < words.length - 1 ? ' ' : ''}
          </motion.span>
        </span>
      ))}
    </Tag>
  )
}

/* ---------- Spotlight card (Aceternity-style) ---------- */
export function SpotlightCard({ children, className = '' }) {
  const ref = useRef(null)
  const x = useMotionValue(-400)
  const y = useMotionValue(-400)
  const bg = useTransform([x, y], ([a, b]) => `radial-gradient(420px circle at ${a}px ${b}px, rgba(225,6,0,0.16), transparent 60%)`)
  const border = useTransform([x, y], ([a, b]) => `radial-gradient(260px circle at ${a}px ${b}px, rgba(255,90,80,0.7), transparent 60%)`)
  return (
    <div
      ref={ref}
      onPointerMove={(e) => {
        const r = ref.current.getBoundingClientRect()
        x.set(e.clientX - r.left)
        y.set(e.clientY - r.top)
      }}
      onPointerLeave={() => {
        x.set(-400)
        y.set(-400)
      }}
      className={`group relative overflow-hidden rounded-3xl border border-line bg-pit ${className}`}
    >
      <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-3xl p-px" style={{ background: border, WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' }} />
      <motion.div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: bg }} />
      <div className="relative h-full">{children}</div>
    </div>
  )
}

/* ---------- 3D tilt card ---------- */
export function TiltCard({ children, className = '', max = 10 }) {
  const ref = useRef(null)
  const rx = useSpring(0, { stiffness: 180, damping: 18 })
  const ry = useSpring(0, { stiffness: 180, damping: 18 })
  const glareX = useMotionValue(50)
  const glare = useTransform(glareX, (g) => `linear-gradient(${105}deg, transparent ${g - 30}%, rgba(255,255,255,0.12) ${g}%, transparent ${g + 30}%)`)
  return (
    <div style={{ perspective: 1000 }} className={className}>
      <motion.div
        ref={ref}
        style={{ rotateX: rx, rotateY: ry, transformStyle: 'preserve-3d' }}
        onPointerMove={(e) => {
          const r = ref.current.getBoundingClientRect()
          const px = (e.clientX - r.left) / r.width
          const py = (e.clientY - r.top) / r.height
          ry.set((px - 0.5) * max * 2)
          rx.set(-(py - 0.5) * max * 2)
          glareX.set(px * 100)
        }}
        onPointerLeave={() => {
          rx.set(0)
          ry.set(0)
          glareX.set(-50)
        }}
        className="relative h-full"
      >
        {children}
        <motion.div aria-hidden style={{ background: glare }} className="pointer-events-none absolute inset-0 rounded-[inherit]" />
      </motion.div>
    </div>
  )
}

/* ---------- Section kicker ---------- */
export function Kicker({ children }) {
  return (
    <div className="mb-5 flex items-center gap-3 text-[14px] font-medium text-mute">
      <span className="h-[2px] w-8 bg-red" />
      {children}
    </div>
  )
}

export function TyreDot({ c, size = 22 }) {
  const col = { S: '#ff3b30', M: '#ffd21f', H: '#f2f2f2' }[c]
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-full font-display text-[11px] font-extrabold"
      style={{ width: size, height: size, border: `3px solid ${col}`, background: '#111', color: col }}
    >
      {c}
    </span>
  )
}
