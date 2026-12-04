import type { MuscleKey, WorkoutSession } from './types'

export interface Achievement {
  id: string
  title: string
  icon: string
  description: string
  unlocked: boolean
  progressLabel: string
  progressPercent: number
  tier: 'bronze' | 'silver' | 'gold' | 'legend'
}

function extractKmFromText(text: string): number {
  const lower = text.toLowerCase()
  const kmMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:km|kil[oó]metros?)\b/)
  if (kmMatch) return parseFloat(kmMatch[1].replace(',', '.')) || 0

  const mMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:m|metros?)\s*(?:run|carrera|correr)?\b/)
  if (mMatch) {
    const meters = parseFloat(mMatch[1].replace(',', '.')) || 0
    if (meters >= 200) return meters / 1000
  }
  return 0
}

export function computeAchievements(workouts: WorkoutSession[], streakDays: number): Achievement[] {
  const totalSessions = workouts.length
  const totalKcal = workouts.reduce((s, w) => s + w.kcal, 0)
  const totalTonnage = workouts.reduce((s, w) => s + w.tonnage, 0)
  const totalKm = workouts.reduce((s, w) => s + extractKmFromText(w.rawText), 0)

  const hasEarlyWorkout = workouts.some((w) => {
    if (!w.createdAt) return false
    const hour = new Date(w.createdAt).getHours()
    return hour >= 5 && hour < 9
  })

  const hasNightOwlWorkout = workouts.some((w) => {
    if (!w.createdAt) return false
    const hour = new Date(w.createdAt).getHours()
    return hour >= 21 || hour < 2
  })

  const hyroxCount = workouts.filter((w) => w.rawText.toLowerCase().includes('hyrox')).length

  const hybridCount = workouts.filter((w) => {
    const active = [w.modalities?.M ?? 0, w.modalities?.W ?? 0, w.modalities?.G ?? 0].filter((v) => v > 0).length
    return active >= 3
  }).length

  const allMusclesWorked = new Set<MuscleKey>()
  workouts.forEach((w) => {
    ;(Object.entries(w.muscles ?? {}) as [MuscleKey, number][]).forEach(([k, v]) => {
      if (v > 0) allMusclesWorked.add(k)
    })
  })

  const maxSingleSessionKcal = workouts.reduce((max, w) => Math.max(max, w.kcal), 0)
  const maxSingleWeight = workouts.reduce((max, w) => {
    const weights = Object.values(w.weights ?? {})
    return Math.max(max, ...weights, 0)
  }, 0)

  const pct = (val: number, target: number) => Math.min(100, Math.round((val / target) * 100))

  return [
    {
      id: 'first-blood',
      title: 'Primer Paso',
      icon: '🎯',
      description: 'Registra tu primer entrenamiento en PRO 18.',
      unlocked: totalSessions >= 1,
      progressLabel: `${Math.min(1, totalSessions)} / 1 sesión`,
      progressPercent: pct(totalSessions, 1),
      tier: 'bronze',
    },
    {
      id: 'early-bird',
      title: 'Madrugador',
      icon: '🌅',
      description: 'Completa y registra un entreno antes de las 9:00 de la mañana.',
      unlocked: hasEarlyWorkout,
      progressLabel: hasEarlyWorkout ? 'Completado' : 'Entrena antes de 09:00',
      progressPercent: hasEarlyWorkout ? 100 : 0,
      tier: 'silver',
    },
    {
      id: 'night-owl',
      title: 'Búho Nocturno',
      icon: '🦉',
      description: 'Registra un entrenamiento a partir de las 21:00.',
      unlocked: hasNightOwlWorkout,
      progressLabel: hasNightOwlWorkout ? 'Completado' : 'Entrena tras las 21:00',
      progressPercent: hasNightOwlWorkout ? 100 : 0,
      tier: 'silver',
    },
    {
      id: 'streak-7',
      title: 'Semana Imparable',
      icon: '🔥',
      description: 'Mantén una racha de 7 días seguidos entrenando.',
      unlocked: streakDays >= 7,
      progressLabel: `${Math.min(7, streakDays)} / 7 días`,
      progressPercent: pct(streakDays, 7),
      tier: 'gold',
    },
    {
      id: 'club-10t',
      title: 'Club de las 10 Toneladas',
      icon: '🏋️',
      description: 'Acumula 10.000 kg levantados entre tus sesiones.',
      unlocked: totalTonnage >= 10_000,
      progressLabel: `${Math.min(10_000, Math.round(totalTonnage)).toLocaleString('es-ES')} / 10.000 kg`,
      progressPercent: pct(totalTonnage, 10_000),
      tier: 'gold',
    },
    {
      id: 'centurion-100',
      title: 'Club de los 100 kg',
      icon: '🦾',
      description: 'Mueve 100 kg o más en un ejercicio.',
      unlocked: maxSingleWeight >= 100,
      progressLabel: `${Math.min(100, maxSingleWeight)} / 100 kg`,
      progressPercent: pct(maxSingleWeight, 100),
      tier: 'gold',
    },
    {
      id: 'runner-50k',
      title: 'Corredor 50K',
      icon: '🏃',
      description: 'Suma 50 km recorridos en tus entrenamientos.',
      unlocked: totalKm >= 50,
      progressLabel: `${Math.min(50, Number(totalKm.toFixed(1)))} / 50 km`,
      progressPercent: pct(totalKm, 50),
      tier: 'gold',
    },
    {
      id: 'hyrox-finisher',
      title: 'Finisher Hyrox',
      icon: '⚡',
      description: 'Completa una sesión o simulacro Hyrox.',
      unlocked: hyroxCount >= 1,
      progressLabel: `${Math.min(1, hyroxCount)} / 1 Hyrox`,
      progressPercent: pct(hyroxCount, 1),
      tier: 'gold',
    },
    {
      id: 'triple-threat',
      title: 'Atleta Completo (M+W+G)',
      icon: '🧬',
      description: 'Combina cardio, pesas y gimnásticos en una misma sesión.',
      unlocked: hybridCount >= 1,
      progressLabel: `${Math.min(1, hybridCount)} / 1 WOD híbrido`,
      progressPercent: pct(hybridCount, 1),
      tier: 'silver',
    },
    {
      id: 'full-anatomy',
      title: 'Mapa Anatómico Completo',
      icon: '🫀',
      description: 'Activa al menos 8 grupos musculares distintos.',
      unlocked: allMusclesWorked.size >= 8,
      progressLabel: `${Math.min(8, allMusclesWorked.size)} / 8 grupos`,
      progressPercent: pct(allMusclesWorked.size, 8),
      tier: 'silver',
    },
    {
      id: 'furnace-800',
      title: 'Horno Metabólico',
      icon: '🌋',
      description: 'Quema 800 kcal o más en una sola sesión.',
      unlocked: maxSingleSessionKcal >= 800,
      progressLabel: `${Math.min(800, maxSingleSessionKcal)} / 800 kcal`,
      progressPercent: pct(maxSingleSessionKcal, 800),
      tier: 'gold',
    },
    {
      id: 'furnace-15k',
      title: 'Motor 15.000 kcal',
      icon: '👑',
      description: 'Alcanza 15.000 kcal quemadas acumuladas.',
      unlocked: totalKcal >= 15_000,
      progressLabel: `${Math.min(15_000, totalKcal).toLocaleString('es-ES')} / 15.000 kcal`,
      progressPercent: pct(totalKcal, 15_000),
      tier: 'legend',
    },
  ]
}

/** Detecta si la sesión recién guardada ha batido algún Récord Personal (PR) */
export function detectNewPersonalRecords(
  saved: WorkoutSession,
  previousWorkouts: WorkoutSession[]
): string[] {
  const newPrs: string[] = []

  // 1. Récord de peso máximo por ejercicio
  Object.entries(saved.weights ?? {}).forEach(([exercise, kg]) => {
    if (kg <= 0) return
    const prevBest = previousWorkouts.reduce((max, w) => {
      const val = w.weights?.[exercise] ?? 0
      return val > max ? val : max
    }, 0)

    if (prevBest > 0 && kg > prevBest) {
      newPrs.push(`Nuevo PR en ${exercise}: ${kg} kg (anterior: ${prevBest} kg)`)
    }
  })

  // 2. Récord de calorías en una sola sesión (si ya tenía al menos 2 entrenos)
  if (previousWorkouts.length >= 2) {
    const prevMaxKcal = previousWorkouts.reduce((max, w) => Math.max(max, w.kcal), 0)
    if (saved.kcal > prevMaxKcal) {
      newPrs.push(`Récord de gasto en una sesión: ${saved.kcal} kcal`)
    }
  }

  return newPrs
}