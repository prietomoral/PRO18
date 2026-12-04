import { EXERCISE_DB } from './exercises'
import type {
  ExerciseDefinition,
  Modality,
  MuscleIntensity,
  MuscleKey,
  ParsedExercise,
  UserProfile,
  WorkoutSession,
} from './types'

function calculateAge(birthDate: string): number {
  const today = new Date()
  const birth = new Date(birthDate)
  let age = today.getFullYear() - birth.getFullYear()
  const m = today.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--
  }
  return Math.max(14, Math.min(90, age))
}

/**
 * Factor metabólico personalizado basado en el perfil del atleta
 * Referencia base: hombre 75kg (~1.00)
 */
export function getProfileMetabolicFactor(profile?: UserProfile | null): number {
  if (!profile) return 1.0
  const weightFactor = profile.weightKg / 75
  const sexFactor = profile.sex === 'female' ? 0.92 : 1.0
  const age = calculateAge(profile.birthDate)
  const ageFactor = age > 35 ? Math.max(0.88, 1 - (age - 35) * 0.003) : 1.0
  return +(weightFactor * sexFactor * ageFactor).toFixed(3)
}

export function extractRepetitionCount(text: string, exerciseObj: ExerciseDefinition): number {
  const lower = text.toLowerCase()
  const ladderMatch = lower.match(/\b(\d{1,2})-(\d{1,2})-(\d{1,2})\b/)
  if (ladderMatch) {
    return parseInt(ladderMatch[1], 10) + parseInt(ladderMatch[2], 10) + parseInt(ladderMatch[3], 10)
  }

  for (const key of exerciseObj.keys) {
    const idx = lower.indexOf(key)
    if (idx !== -1) {
      const snippet = lower.slice(Math.max(0, idx - 18), idx + key.length + 12)
      const setsReps = snippet.match(/(\d+)\s*[xX×]\s*(\d+)/)
      if (setsReps) {
        return parseInt(setsReps[1], 10) * parseInt(setsReps[2], 10)
      }
      const singleNum = snippet.match(/\b(\d{1,3})\b/)
      if (singleNum) {
        let n = parseInt(singleNum[1], 10)
        const roundsMatch = lower.match(/(\d+)\s*(rounds|rondas)/)
        if (roundsMatch && n <= 30) {
          n *= parseInt(roundsMatch[1], 10)
        } else if (lower.includes('amrap') && n <= 25) {
          n *= 4
        }
        return n
      }
    }
  }
  return exerciseObj.defaultReps || 20
}

export function parseWorkoutText(text: string): ParsedExercise[] {
  const lower = text.toLowerCase()
  const matched: ParsedExercise[] = []

  for (const ex of EXERCISE_DB) {
    if (ex.keys.some((k) => lower.includes(k))) {
      matched.push({
        ...ex,
        estReps: extractRepetitionCount(text, ex),
      })
    }
  }

  if (matched.length === 0) {
    matched.push({
      keys: [],
      name: 'Entrenamiento Metabólico General',
      modality: 'M',
      defaultReps: 30,
      estReps: 30,
      weighted: false,
      kcalBase: 380,
      muscles: { quads: 2, core: 2, shoulders: 2, back: 2 },
    })
  }

  return matched
}

export function computeWorkoutMetrics(params: {
  rawText: string
  date: string
  exercises: ParsedExercise[]
  weights: Record<string, number>
  repsMap: Record<string, number>
  profile?: UserProfile | null
}): Omit<WorkoutSession, 'id' | 'userId' | 'userName' | 'createdAt'> {
  const { rawText, date, exercises, weights, repsMap, profile } = params
  const metabolicFactor = getProfileMetabolicFactor(profile)
  const athleteWeight = profile?.weightKg || 75

  let rawKcal = 120
  let totalTonnage = 0
  const muscleRaw: Partial<Record<MuscleKey, number>> = {}
  const modalities: Record<Modality, number> = { M: 0, W: 0, G: 0 }

  for (const ex of exercises) {
    const w = weights[ex.name] || 0
    const reps = repsMap[ex.name] || ex.estReps || 15

    if (w > 0) {
      totalTonnage += Math.round(w * reps)
    }
    modalities[ex.modality] += 1

    let intensityFactor = 1.0
    if (ex.weighted) {
      const repRatio = Math.min(1.5, Math.max(0.35, reps / (ex.defaultReps || 20)))
      // Relación de carga relativa al peso corporal del usuario
      const relativeLoad = w > 0 ? w / athleteWeight : 0.4
      const weightRatio = w > 0 ? Math.min(1.6, 0.55 + relativeLoad * 0.75) : 0.65
      intensityFactor = repRatio * weightRatio
    } else {
      const baseRef = ex.defaultReps || 25
      intensityFactor = Math.min(1.4, Math.max(0.3, reps / baseRef))
    }

    rawKcal +=
      Math.round(ex.kcalBase * Math.min(1.35, Math.max(0.4, intensityFactor))) +
      Math.round(w * 1.1)

    for (const [mKey, baseLvl] of Object.entries(ex.muscles) as [MuscleKey, number][]) {
      muscleRaw[mKey] = (muscleRaw[mKey] || 0) + baseLvl * intensityFactor
    }
  }

  const totalKcal = Math.round(rawKcal * metabolicFactor)

  const muscles: Partial<Record<MuscleKey, MuscleIntensity>> = {}
  for (const [mKey, score] of Object.entries(muscleRaw) as [MuscleKey, number][]) {
    if (score >= 2.45) muscles[mKey] = 3
    else if (score >= 1.35) muscles[mKey] = 2
    else if (score >= 0.35) muscles[mKey] = 1
  }

  return {
    date,
    rawText,
    weights,
    repsMap,
    tonnage: totalTonnage,
    modalities,
    kcal: totalKcal,
    burgers: +(totalKcal / 500).toFixed(2),
    beers: +(totalKcal / 150).toFixed(2),
    muscles,
  }
}