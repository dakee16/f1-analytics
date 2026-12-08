// Real figures read from the live dashboard (Bahrain Grand Prix 2023 view) — no invented numbers.
export const SEASONS = ['2023', '2024', '2025', '2026']

export const RACES = [
  'Bahrain', 'Saudi Arabian', 'Australian', 'Azerbaijan', 'Miami', 'Monaco', 'Spanish', 'Canadian',
  'Austrian', 'British', 'Hungarian', 'Belgian', 'Dutch', 'Italian', 'Singapore', 'Japanese', 'Qatar',
  'United States', 'Mexico City', 'São Paulo', 'Las Vegas', 'Abu Dhabi',
]

export const PODIUM = [
  { code: 'PER', pos: 2 },
  { code: 'VER', pos: 1 },
  { code: 'ALO', pos: 3 },
]
export const FASTEST = { time: '1:33.996', ms: 93996, driver: 'ZHO', lap: 56 }

export const MODEL = { laps: 87079, mae: 0.86 }

// ALB lap times (s) and compound for every lap, Bahrain 2023
const t = (m, s) => m * 60 + s
export const ALB = [
  t(1, 46.812), t(1, 40.43), t(1, 40.143), t(1, 39.761), t(1, 40.606), t(1, 40.744), t(1, 40.646), t(1, 40.918),
  t(1, 40.969), t(1, 41.119), t(1, 43.948), t(1, 59.445), t(1, 38.649), t(1, 38.472), t(1, 39.158), t(1, 39.253),
  t(1, 39.094), t(1, 39.049), t(1, 39.272), t(1, 39.299), t(1, 39.591), t(1, 39.588), t(1, 39.802), t(1, 39.89),
  t(1, 39.832), t(1, 42.61), t(1, 59.87), t(1, 37.503), t(1, 38.127), t(1, 37.931), t(1, 38.104), t(1, 37.919),
  t(1, 38.104), t(1, 37.961), t(1, 37.984), t(1, 38.176), t(1, 38.038), t(1, 38.33), t(1, 38.346), t(1, 50.177),
  t(2, 8.659), t(1, 37.211), t(1, 37.144), t(1, 37.327), t(1, 37.503), t(1, 37.577), t(1, 37.545), t(1, 37.684),
  t(1, 37.609), t(1, 37.695), t(1, 37.727), t(1, 37.861), t(1, 37.778), t(1, 37.78), t(1, 37.803), t(1, 38.159),
  t(1, 38.137),
]
export const ALB_STINTS = [
  ['S', 1, 11], ['S', 12, 26], ['H', 27, 40], ['S', 41, 57],
]
export const ALB_FASTEST_LAP = 43
export const ALB_AVG = '1:40.471'

export const TOTAL_LAPS = 57

// Tyre stints for every driver: [compound, fromLap, toLap]
export const STRATEGY = [
  { d: 'ALB', s: [['S', 1, 11], ['S', 12, 26], ['H', 27, 40], ['S', 41, 57]] },
  { d: 'ALO', s: [['S', 1, 14], ['H', 15, 34], ['H', 35, 57]] },
  { d: 'BOT', s: [['S', 1, 11], ['H', 12, 29], ['H', 30, 57]] },
  { d: 'DEV', s: [['S', 1, 11], ['H', 12, 27], ['H', 28, 56]] },
  { d: 'GAS', s: [['S', 1, 9], ['H', 10, 25], ['H', 26, 40], ['S', 41, 57]] },
  { d: 'HAM', s: [['S', 1, 12], ['H', 13, 30], ['H', 31, 57]] },
  { d: 'HUL', s: [['S', 1, 11], ['H', 12, 26], ['H', 27, 40], ['S', 41, 56]] },
  { d: 'LEC', dnf: true, s: [['S', 1, 13], ['H', 14, 33], ['H', 34, 39]] },
  { d: 'MAG', s: [['H', 1, 15], ['H', 16, 29], ['S', 30, 40], ['S', 41, 56]] },
  { d: 'NOR', s: [['S', 1, 10], ['H', 11, 17], ['S', 18, 27], ['M', 28, 37], ['H', 38, 47], ['S', 48, 54], ['S', 55, 55]] },
  { d: 'OCO', dnf: true, s: [['S', 1, 12], ['H', 13, 15], ['H', 16, 32], ['H', 33, 41]] },
  { d: 'PER', s: [['S', 1, 17], ['S', 18, 34], ['H', 35, 57]] },
  { d: 'PIA', dnf: true, s: [['S', 1, 13]] },
  { d: 'RUS', s: [['S', 1, 13], ['H', 14, 31], ['H', 32, 57]] },
  { d: 'SAI', s: [['S', 1, 13], ['H', 14, 31], ['H', 32, 57]] },
  { d: 'SAR', s: [['S', 1, 12], ['S', 13, 30], ['H', 31, 40], ['S', 41, 56]] },
  { d: 'STR', s: [['S', 1, 15], ['H', 16, 30], ['H', 31, 57]] },
  { d: 'TSU', s: [['S', 1, 10], ['H', 11, 26], ['H', 27, 40], ['S', 41, 57]] },
  { d: 'VER', s: [['S', 1, 14], ['S', 15, 36], ['H', 37, 57]] },
  { d: 'ZHO', s: [['S', 1, 12], ['H', 13, 32], ['S', 33, 54], ['S', 55, 56]] },
]

export const COMPOUND = {
  S: { name: 'Soft', color: '#ff3b30', ink: '#fff' },
  M: { name: 'Medium', color: '#ffd21f', ink: '#111' },
  H: { name: 'Hard', color: '#f2f2f2', ink: '#111' },
}

export const fmt = (sec) => {
  const m = Math.floor(sec / 60)
  const s = sec - m * 60
  return `${m}:${s.toFixed(3).padStart(6, '0')}`
}
