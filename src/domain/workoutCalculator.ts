import { EXERCISE_DB } from './exercises'
import type {
  ModalityBreakdown,
  MuscleIntensity,
  MuscleKey,
  ParsedExercise,
  UserProfile,
  WorkoutSession,
} from './types'

export type ComputedWorkoutPayload = Omit<
  WorkoutSession,
  'id' | 'userId' | 'userName' | 'createdAt'
>

export function calculateAge(birthDate?: string): number {
  if (!birthDate) return 30
  const birth = new Date(birthDate)
  if (Number.isNaN(birth.getTime())) return 30
  const now = new Date()
  let age = now.getFullYear() - birth.getFullYear()
  const m = now.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--
  return Math.max(14, Math.min(95, age))
}

export function getProfileMetabolicFactor(profile?: UserProfile | null): number {
  if (!profile) return 1.0
  const weightFactor = (profile.weightKg || 75) / 75
  const sexFactor = profile.sex === 'female' ? 0.9 : 1.0
  const age = calculateAge(profile.birthDate)
  const ageFactor = Math.max(0.85, 1 - Math.max(0, age - 30) * 0.004)
  return +(weightFactor * sexFactor * ageFactor).toFixed(3)
}

export interface RunAnalysis {
  isRun: boolean
  distanceKm: number
  paceMinPerKm: number
  durationMin: number
  kcal: number
}

export function parseRunningSession(text: string, profile?: UserProfile | null): RunAnalysis | null {
  const lower = text.toLowerCase()
  const runKeywords = ['correr', 'corriendo', 'carrera', 'running', 'run', 'trote', 'rodaje', 'km']
  if (!runKeywords.some((k) => lower.includes(k))) return null

  const weightKg = profile?.weightKg ?? 75

  const kmMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*km\b/)
  const mMatch = !kmMatch ? lower.match(/\b(\d{4,5})\s*m\b/) : null

  let distanceKm = 0
  if (kmMatch) {
    distanceKm = parseFloat(kmMatch[1].replace(',', '.'))
  } else if (mMatch) {
    distanceKm = parseInt(mMatch[1], 10) / 1000
  }

  const paceMatch = lower.match(
    /(?:ritmo\s*(?:de)?\s*|media\s*(?:de)?\s*)?(\d{1,2})(?:[:.,](\d{1,2}))?\s*(?:min(?:uto|utos)?\s*(?:\/|el|por)?\s*km|\/km|el\s*km)/
  )
  const timeMatch = lower.match(/\b(\d{1,3})\s*(?:min|minutos)\b/)

  if (distanceKm <= 0 && !paceMatch && !timeMatch) return null

  let paceMinPerKm = 5.5
  if (paceMatch) {
    const mins = parseInt(paceMatch[1], 10)
    const secOrDec = paceMatch[2]
      ? paceMatch[0].includes(':')
        ? parseInt(paceMatch[2], 10) / 60
        : parseInt(paceMatch[2], 10) / 100
      : 0
    if (mins >= 2 && mins <= 12) {
      paceMinPerKm = +(mins + secOrDec).toFixed(2)
    }
  }

  let durationMin = 0
  if (distanceKm > 0 && paceMatch) {
    durationMin = Math.round(distanceKm * paceMinPerKm)
  } else if (distanceKm > 0 && timeMatch) {
    durationMin = parseInt(timeMatch[1], 10)
    paceMinPerKm = +(durationMin / distanceKm).toFixed(2)
  } else if (distanceKm > 0) {
    durationMin = Math.round(distanceKm * paceMinPerKm)
  } else if (timeMatch) {
    durationMin = parseInt(timeMatch[1], 10)
    distanceKm = +(durationMin / paceMinPerKm).toFixed(2)
  }

  if (distanceKm <= 0) return null

  const speedIntensity =
    paceMinPerKm <= 4.2 ? 1.14 : paceMinPerKm <= 5.0 ? 1.07 : paceMinPerKm <= 6.2 ? 1.0 : 0.92
  const kcal = Math.max(40, Math.round(distanceKm * weightKg * 1.03 * speedIntensity))

  return {
    isRun: true,
    distanceKm,
    paceMinPerKm,
    durationMin,
    kcal,
  }
}

export function extractRepetitionCount(text: string, exerciseKeys: string[], defaultReps: number): number {
  const lower = text.toLowerCase()

  const ladderMatch = lower.match(/\b(\d{1,2})-(\d{1,2})-(\d{1,2})\b/)
  if (ladderMatch) {
    return (
      parseInt(ladderMatch[1], 10) +
      parseInt(ladderMatch[2], 10) +
      parseInt(ladderMatch[3], 10)
    )
  }

  for (const key of exerciseKeys) {
    const idx = lower.indexOf(key)
    if (idx !== -1) {
      const snippet = lower.slice(Math.max(0, idx - 20), idx + key.length + 16)
      const setsReps = snippet.match(/(\d+)\s*[xX×]\s*(\d+)\b(?!\s*s\b)/)
      if (setsReps) {
        return parseInt(setsReps[1], 10) * parseInt(setsReps[2], 10)
      }
      const setsSecs = snippet.match(/(\d+)\s*[xX×]\s*(\d+)\s*s\b/)
      if (setsSecs) {
        const totalSecs = parseInt(setsSecs[1], 10) * parseInt(setsSecs[2], 10)
        return Math.max(6, Math.round(totalSecs / 2.5))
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
  return defaultReps
}

export function parseWorkoutText(text: string): ParsedExercise[] {
  const lower = text.toLowerCase()
  const matched: ParsedExercise[] = []

  EXERCISE_DB.forEach((ex) => {
    if (ex.keys.some((k) => lower.includes(k))) {
      const estReps = extractRepetitionCount(text, ex.keys, ex.defaultReps)
      const hasAddedLoad =
        !ex.weighted &&
        ex.modality === 'G' &&
        (lower.includes('lastrad') || lower.includes('chaleco') || /\+\s*\d+\s*kg/.test(lower))
      matched.push({ ...ex, weighted: ex.weighted || hasAddedLoad, estReps })
    }
  })

  if (matched.length === 0) {
    matched.push({
      name: 'Entrenamiento Metabólico General',
      keys: [],
      modality: 'M',
      defaultReps: 30,
      estReps: 30,
      weighted: false,
      kcalBase: 320,
      muscles: { quads: 2, core: 2, shoulders: 2, back: 2 },
    })
  }

  return matched
}

export interface ComputeWorkoutInput {
  rawText: string
  date: string
  exercises: ParsedExercise[]
  weights: Record<string, number>
  repsMap: Record<string, number>
  profile?: UserProfile | null
}

export function computeWorkoutMetrics({
  rawText,
  date,
  exercises,
  weights,
  repsMap,
  profile,
}: ComputeWorkoutInput): ComputedWorkoutPayload {
  const runInfo = parseRunningSession(rawText, profile)
  const isPureRun =
    runInfo &&
    exercises.every((ex) => ex.modality === 'M' && !ex.weighted)

  if (isPureRun && runInfo) {
    const calfIntensity: MuscleIntensity = runInfo.distanceKm >= 8 ? 3 : 2
    const runMuscles: Partial<Record<MuscleKey, MuscleIntensity>> = {
      calves: calfIntensity,
      quads: 2,
      hamstrings: 2,
      glutes: 2,
      core: 1,
    }
    return {
      date,
      rawText: `${rawText.trim()} (${runInfo.distanceKm} km · ${runInfo.paceMinPerKm} min/km · ~${runInfo.durationMin} min)`,
      weights: {},
      repsMap: {},
      tonnage: 0,
      modalities: { M: 1, W: 0, G: 0 },
      kcal: runInfo.kcal,
      burgers: +(runInfo.kcal / 500).toFixed(2),
      beers: +(runInfo.kcal / 150).toFixed(2),
      muscles: runMuscles,
    }
  }

  const metabolicFactor = getProfileMetabolicFactor(profile)
  let rawKcal = 60
  let totalTonnage = 0
  const muscleRaw: Partial<Record<MuscleKey, number>> = {}
  const modalities: ModalityBreakdown = { M: 0, W: 0, G: 0 }

  exercises.forEach((ex) => {
    const w = weights[ex.name] || 0
    const reps = repsMap[ex.name] || ex.estReps || 15

    if (w > 0) {
      totalTonnage += Math.round(w * reps)
    }
    modalities[ex.modality] += 1

    let intensityFactor = 1.0
    if (ex.weighted) {
      const repRatio = Math.min(1.6, Math.max(0.35, reps / (ex.defaultReps || 20)))
      const weightRatio = w > 0 ? Math.min(1.5, 0.55 + w / 100) : 0.65
      intensityFactor = repRatio * weightRatio
    } else {
      const baseRef = ex.defaultReps || 25
      intensityFactor = Math.min(1.5, Math.max(0.35, reps / baseRef))
    }

    rawKcal +=
      Math.round(ex.kcalBase * Math.min(1.4, Math.max(0.4, intensityFactor))) +
      Math.round(w * 1.1)

    Object.entries(ex.muscles).forEach(([m, baseLvl]) => {
      const key = m as MuscleKey
      muscleRaw[key] = (muscleRaw[key] || 0) + (baseLvl ?? 0) * intensityFactor
    })
  })

  const totalKcal = Math.max(45, Math.round(rawKcal * metabolicFactor))

  const muscles: Partial<Record<MuscleKey, MuscleIntensity>> = {}
  Object.entries(muscleRaw).forEach(([m, score]) => {
    const key = m as MuscleKey
    const val = score ?? 0
    if (val >= 2.45) muscles[key] = 3
    else if (val >= 1.35) muscles[key] = 2
    else if (val >= 0.35) muscles[key] = 1
  })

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

export function extractWeightKg(text: string, exerciseKeys: string[]): number | undefined {
  const lower = text.toLowerCase()
  for (const key of exerciseKeys) {
    const idx = lower.indexOf(key)
    if (idx !== -1) {
      // Busca "60 kg", "60kg", "60 kilos", "22,5 kilos" cerca del ejercicio
      const snippet = lower.slice(Math.max(0, idx - 12), idx + key.length + 26)
      const weightMatch = snippet.match(
        /(?:con|a|de)?\s*(\d+(?:[.,]\d+)?)\s*(?:kg|kilos?|kilogramos?)\b/
      )
      if (weightMatch) {
        const val = parseFloat(weightMatch[1].replace(',', '.'))
        if (!Number.isNaN(val) && val > 0 && val <= 500) {
          return val
        }
      }
    }
  }
  return undefined
}