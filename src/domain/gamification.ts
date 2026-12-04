import type { WorkoutSession } from './types'

export interface AthleteRank {
  id: string
  title: string
  icon: string
  minLevel: number
  color: string
}

export interface GamificationStats {
  totalXp: number
  level: number
  currentLevelXp: number
  nextLevelXp: number
  progressPercent: number
  rank: AthleteRank
  nextRank: AthleteRank | null
  streakDays: number
  longestStreak: number
  trainedToday: boolean
  lastWorkoutXp: number
}

export const ATHLETE_RANKS: AthleteRank[] = [
  { id: 'recruit', title: 'Recluta', icon: '🥉', minLevel: 1, color: '#94a3b8' },
  { id: 'box-athlete', title: 'Atleta de Box', icon: '🏋️', minLevel: 3, color: '#38bdf8' },
  { id: 'firebreather', title: 'Motor Metabólico', icon: '🔥', minLevel: 6, color: '#f97316' },
  { id: 'hyrox-contender', title: 'Competidor Hyrox', icon: '⚡', minLevel: 10, color: '#eab308' },
  { id: 'iron-hybrid', title: 'Híbrido de Hierro', icon: '🛡️', minLevel: 15, color: '#a855f7' },
  { id: 'elite-pro18', title: 'Élite PRO 18', icon: '👑', minLevel: 22, color: '#f43f5e' },
  { id: 'legend', title: 'Leyenda Sierra la Mesta', icon: '🏆', minLevel: 30, color: '#22c55e' },
]

/** Calcula los XP ganados en una sesión individual */
export function calculateWorkoutXp(workout: WorkoutSession): number {
  const baseSessionXp = 120
  const kcalXp = Math.round(workout.kcal * 0.45)
  const tonnageXp = Math.round(workout.tonnage * 0.04)

  // Bonus por sesión híbrida (trabajar varias modalidades M/W/G a la vez)
  const activeModalities = [
    workout.modalities?.M ?? 0,
    workout.modalities?.W ?? 0,
    workout.modalities?.G ?? 0,
  ].filter((v) => v > 0).length
  const hybridBonus = activeModalities >= 2 ? activeModalities * 35 : 0

  return baseSessionXp + kcalXp + tonnageXp + hybridBonus
}

/** Calcula los XP necesarios para pasar del nivel `lvl` al siguiente */
export function xpRequiredForLevel(lvl: number): number {
  return 400 + (lvl - 1) * 140
}

function getIsoOffset(daysAgo: number): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return d.toISOString().split('T')[0]
}

/** Calcula racha actual y racha máxima a partir de las fechas únicas entrenadas */
function computeStreaks(workouts: WorkoutSession[]): {
  streakDays: number
  longestStreak: number
  trainedToday: boolean
} {
  if (workouts.length === 0) {
    return { streakDays: 0, longestStreak: 0, trainedToday: false }
  }

  const uniqueDates = Array.from(new Set(workouts.map((w) => w.date))).sort()
  const today = getIsoOffset(0)
  const yesterday = getIsoOffset(1)
  const trainedToday = uniqueDates.includes(today)

  // Racha histórica máxima
  let longest = 1
  let run = 1
  for (let i = 1; i < uniqueDates.length; i++) {
    const prev = new Date(uniqueDates[i - 1] + 'T00:00:00')
    const curr = new Date(uniqueDates[i] + 'T00:00:00')
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000)
    if (diffDays === 1) {
      run += 1
      if (run > longest) longest = run
    } else {
      run = 1
    }
  }

  // Racha activa (cuenta hacia atrás desde hoy o ayer)
  const dateSet = new Set(uniqueDates)
  let currentStreak = 0
  let cursor = trainedToday ? 0 : dateSet.has(yesterday) ? 1 : -1

  if (cursor >= 0) {
    while (dateSet.has(getIsoOffset(cursor))) {
      currentStreak += 1
      cursor += 1
    }
  }

  return {
    streakDays: currentStreak,
    longestStreak: Math.max(longest, currentStreak),
    trainedToday,
  }
}

export function computeGamificationStats(workouts: WorkoutSession[]): GamificationStats {
  const totalXp = workouts.reduce((sum, w) => sum + calculateWorkoutXp(w), 0)

  let level = 1
  let remainingXp = totalXp
  while (remainingXp >= xpRequiredForLevel(level)) {
    remainingXp -= xpRequiredForLevel(level)
    level += 1
  }

  const nextLevelXp = xpRequiredForLevel(level)
  const progressPercent = Math.min(100, Math.round((remainingXp / nextLevelXp) * 100))

  let rankIndex = 0
  for (let i = 0; i < ATHLETE_RANKS.length; i++) {
    if (level >= ATHLETE_RANKS[i].minLevel) {
      rankIndex = i
    }
  }

  const rank = ATHLETE_RANKS[rankIndex]
  const nextRank = ATHLETE_RANKS[rankIndex + 1] ?? null
  const { streakDays, longestStreak, trainedToday } = computeStreaks(workouts)

  const sortedByRecent = [...workouts].sort((a, b) => b.date.localeCompare(a.date))
  const lastWorkoutXp = sortedByRecent[0] ? calculateWorkoutXp(sortedByRecent[0]) : 0

  return {
    totalXp,
    level,
    currentLevelXp: remainingXp,
    nextLevelXp,
    progressPercent,
    rank,
    nextRank,
    streakDays,
    longestStreak,
    trainedToday,
    lastWorkoutXp,
  }
}