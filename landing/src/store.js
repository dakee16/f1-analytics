// Mutable scroll/pointer state shared between the DOM (framer-motion) and the 3D scene (useFrame).
// Plain object on purpose: written every scroll tick, read every frame, never triggers React renders.
export const scene = {
  hero: 0, // 0 → 1 while the hero scrolls out
  anatomy: 0, // 0 → 1 through the sticky exploded-view section
  finale: 0, // 0 → 1 through the launch section
  velocity: 0, // scroll velocity (px/s), drives wheel spin
  mx: 0, // pointer, -1 → 1
  my: 0,
  intro: 0, // 0 → 1 after the start-lights preloader
}

export const DASHBOARD_URL = 'https://f1-analytics-theta.vercel.app/'
