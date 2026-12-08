import { EXERCISE_DB } from './exercises'
import type {
  ModalityBreakdown,
  MuscleIntensity,
  MuscleKey,
  ParsedExercise,
  RunningData,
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

export function formatSecondsToClock(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export function formatPaceFromSec(paceSecPerKm: number): string {
  const safe = Math.max(120, Math.round(paceSecPerKm))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${mins}:${String(secs).padStart(2, '0')}/km`
}

export interface RunAnalysis extends RunningData {
  isRun: boolean
  paceMinPerKm: number
  durationMin: number
  kcal: number
}

export function parseRunningSession(text: string, profile?: UserProfile | null): RunAnalysis | null {
  const lower = text.toLowerCase()
  const runKeywords = [
    'correr',
    'corriendo',
    'carrera',
    'running',
    'run',
    'trote',
    'rodaje',
    'maraton',
    'maratón',
    'fartlek',
    'km',
  ]
  if (!runKeywords.some((k) => lower.includes(k))) return null

  const weightKg = profile?.weightKg ?? 75

  const hasExplicitRunWord = /\b(run|running|correr|corriendo|carrera|trote|rodaje|marat[oó]n|fartlek)\b/i.test(lower)
  const isMediaMaraton = /\bmedia\s*marat[oó]n\b|\bhalf\s*marathon\b|\b21k\b/i.test(lower)
  const isMaraton = !isMediaMaraton && /\bmarat[oó]n\b|\b42k\b/i.test(lower)

  const kmMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:km|kil[oó]metros?)\b/)
  const shortKMatch = !kmMatch ? lower.match(/\b(\d+(?:[.,]\d+)?)\s*k\b/) : null
  const mMatch = !kmMatch && !shortKMatch ? lower.match(/\b(\d{3,5})\s*(?:m|metros?)\b/) : null

  let distanceKm = 0
  if (isMediaMaraton) {
    distanceKm = 21.1
  } else if (isMaraton) {
    distanceKm = 42.2
  } else if (kmMatch) {
    distanceKm = parseFloat(kmMatch[1].replace(',', '.'))
  } else if (shortKMatch) {
    distanceKm = parseFloat(shortKMatch[1].replace(',', '.'))
  } else if (mMatch) {
    if (!hasExplicitRunWord) {
      const idx = mMatch.index ?? 0
      const around = lower.slice(Math.max(0, idx - 12), Math.min(lower.length, idx + mMatch[0].length + 22))
      if (/sled|burpee|farmers|sandbag|lunge|zancada|row|remo|ski/i.test(around)) {
        return null
      }
    }
    distanceKm = parseInt(mMatch[1], 10) / 1000
  }

  // Detectar ritmo: "5:58/km", "5:58 km", "tiempo medio 5:58", "ritmo 5:58", "media de 5:58", "a 5:58"
  const paceMatch = lower.match(
    /(?:(?:ritmo|tiempo)\s*(?:medio\s*)?(?:de\s*)?|media\s*(?:de\s*)?|a\s+)(\d{1,2})\s*[:'.,]\s*(\d{2})(?:\s*(?:\/km|el\s*km|por\s*km|min\/km|km))?\b|\b(\d{1,2})\s*[:'.,]\s*(\d{2})\s*(?:\/km|el\s*km|por\s*km|min\/km|km)\b/
  )

  // Detectar tiempo total explícito: "1h 42m", "1:42:10", "en 29:50", "tiempo total 29:50"
  const hmsMatch = lower.match(/\b(\d{1,2})\s*h(?:oras?)?\s*(\d{1,2})\s*(?:m|min)?(?:\s*(\d{1,2})\s*s)?\b/)
  const clockTotalMatch = lower.match(
    /(?:en\s+|tiempo\s*(?:total\s*)?(?:de\s*)?|tard[eé]\s+)(\d{1,2}):(\d{2})(?::(\d{2}))?\b/
  )
  const minOnlyMatch = lower.match(/\b(\d{1,3})\s*(?:min|minutos)\b/)

  if (distanceKm <= 0 && !paceMatch && !hmsMatch && !clockTotalMatch && !minOnlyMatch) {
    return null
  }

  let paceSecPerKm = 330 // 5:30/km por defecto solo si el atleta no da ni ritmo ni tiempo
  let hasExplicitPace = false

  if (paceMatch) {
    const mins = parseInt(paceMatch[1] ?? paceMatch[3], 10)
    const secs = parseInt(paceMatch[2] ?? paceMatch[4], 10)
    if (mins >= 2 && mins <= 12 && secs < 60) {
      paceSecPerKm = mins * 60 + secs
      hasExplicitPace = true
    }
  }

  let durationSec = 0
  if (hmsMatch) {
    const h = parseInt(hmsMatch[1], 10)
    const m = parseInt(hmsMatch[2], 10)
    const s = hmsMatch[3] ? parseInt(hmsMatch[3], 10) : 0
    durationSec = h * 3600 + m * 60 + s
  } else if (clockTotalMatch) {
    const p1 = parseInt(clockTotalMatch[1], 10)
    const p2 = parseInt(clockTotalMatch[2], 10)
    const p3 = clockTotalMatch[3] ? parseInt(clockTotalMatch[3], 10) : null
    const candidateSec = p3 !== null ? p1 * 3600 + p2 * 60 + p3 : p1 * 60 + p2
    // Solo tratar como tiempo total si no es el mismo número ya detectado como ritmo
    if (!hasExplicitPace || candidateSec !== paceSecPerKm) {
      durationSec = candidateSec
    }
  } else if (minOnlyMatch && !hasExplicitPace) {
    durationSec = parseInt(minOnlyMatch[1], 10) * 60
  }

  if (distanceKm > 0 && hasExplicitPace) {
    durationSec = Math.round(distanceKm * paceSecPerKm)
  } else if (distanceKm > 0 && durationSec > 0) {
    paceSecPerKm = Math.round(durationSec / distanceKm)
  } else if (distanceKm > 0) {
    durationSec = Math.round(distanceKm * paceSecPerKm)
  } else if (durationSec > 0) {
    distanceKm = +(durationSec / paceSecPerKm).toFixed(2)
  }

  if (distanceKm <= 0) return null

  const elevMatch = lower.match(/(?:\+|desnivel\s*(?:positivo\s*)?(?:de\s*)?)(\d{2,4})\s*m\b/)
  const elevationGainM = elevMatch ? parseInt(elevMatch[1], 10) : undefined

  const runType: RunningData['runType'] =
    /trail|monta[ñn]a|desnivel/i.test(lower) || (elevationGainM && elevationGainM >= 150)
      ? 'trail'
      : /series|fartlek|intervalos|cambios\s*de\s*ritmo/i.test(lower)
        ? 'series'
        : /carrera\s*popular|competi|10k|5k|media\s*marat|marat[oó]n/i.test(lower)
          ? 'competicion'
          : 'continuo'

  const paceMinPerKm = +(paceSecPerKm / 60).toFixed(2)
  const durationMin = Math.max(1, Math.round(durationSec / 60))

  // Coste energético fisiológico estándar de carrera (~1.03 kcal/kg/km) con ajuste suave por ritmo
  const speedIntensity =
    paceSecPerKm <= 270 ? 1.05 : paceSecPerKm <= 375 ? 1.0 : 0.95
  const elevationBonusKcal = elevationGainM ? Math.round((elevationGainM / 100) * weightKg * 0.15) : 0
  const kcal = Math.max(40, Math.round(distanceKm * weightKg * 1.03 * speedIntensity) + elevationBonusKcal)

  return {
    isRun: true,
    distanceKm: +distanceKm.toFixed(2),
    durationSec,
    paceSecPerKm,
    paceFormatted: formatPaceFromSec(paceSecPerKm),
    durationFormatted: formatSecondsToClock(durationSec),
    elevationGainM,
    runType,
    paceMinPerKm,
    durationMin,
    kcal,
  }
}

export function extractRepetitionCount(text: string, exerciseKeys: string[], defaultReps: number): number {
  const lower = text
    .toLowerCase()
    .replace(/\buna\b/g, '1')
    .replace(/\bdos\b/g, '2')
    .replace(/\btres\b/g, '3')
    .replace(/\bcuatro\b/g, '4')
    .replace(/\bcinco\b/g, '5')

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
      const snippet = lower.slice(Math.max(0, idx - 25), idx + key.length + 45)

      const seriesSecs = snippet.match(/(\d+)\s*series?\s*(?:de\s*)?(\d+)\s*(?:s|seg|segundos?)\b/)
      if (seriesSecs) {
        const totalSecs = parseInt(seriesSecs[1], 10) * parseInt(seriesSecs[2], 10)
        return Math.max(10, Math.round(totalSecs / 2.5))
      }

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
  const hasStrengthOrGym = exercises.some(
    (ex) => ex.modality === 'W' || ex.modality === 'G' || ex.weighted
  )

  if (runInfo && !hasStrengthOrGym) {
    const calfIntensity: MuscleIntensity = runInfo.distanceKm >= 8 ? 3 : 2
    const quadIntensity: MuscleIntensity =
      runInfo.distanceKm >= 12 || (runInfo.elevationGainM ?? 0) >= 150 ? 3 : 2
    const runMuscles: Partial<Record<MuscleKey, MuscleIntensity>> = {
      calves: calfIntensity,
      quads: quadIntensity,
      hamstrings: 2,
      glutes: 2,
      core: 1,
    }

    const runningData: RunningData = {
      distanceKm: runInfo.distanceKm,
      durationSec: runInfo.durationSec,
      paceSecPerKm: runInfo.paceSecPerKm,
      paceFormatted: runInfo.paceFormatted,
      durationFormatted: runInfo.durationFormatted,
      elevationGainM: runInfo.elevationGainM,
      runType: runInfo.runType,
    }

    return {
      date,
      rawText: rawText.trim(),
      weights: {},
      repsMap: {},
      tonnage: 0,
      modalities: { M: 0, W: 0, G: 0, R: 1 },
      kcal: runInfo.kcal,
      burgers: +(runInfo.kcal / 500).toFixed(2),
      beers: +(runInfo.kcal / 150).toFixed(2),
      muscles: runMuscles,
      runningData,
    }
  }

  const metabolicFactor = getProfileMetabolicFactor(profile)
  let rawKcal = 15
  let totalTonnage = 0
  const muscleRaw: Partial<Record<MuscleKey, number>> = {}
  const modalities: ModalityBreakdown = { M: 0, W: 0, G: 0, R: runInfo ? 1 : 0 }

  exercises.forEach((ex) => {
    const w = weights[ex.name] || 0
    const reps = repsMap[ex.name] || ex.estReps || 15

    if (w > 0) {
      totalTonnage += Math.round(w * reps)
    }

    if (ex.modality === 'R') {
      if (runInfo) modalities.R = Math.max(1, modalities.R)
      else modalities.M += 1
    } else {
      modalities[ex.modality] += 1
    }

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

  const hybridRunKcal = runInfo ? runInfo.kcal : 0
  if (runInfo) {
    muscleRaw.calves = (muscleRaw.calves || 0) + 2
    muscleRaw.quads = (muscleRaw.quads || 0) + 1.5
    muscleRaw.hamstrings = (muscleRaw.hamstrings || 0) + 1.5
  }

  const totalKcal = Math.max(15, Math.round(rawKcal * metabolicFactor) + hybridRunKcal)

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
    runningData: runInfo
      ? {
          distanceKm: runInfo.distanceKm,
          durationSec: runInfo.durationSec,
          paceSecPerKm: runInfo.paceSecPerKm,
          paceFormatted: runInfo.paceFormatted,
          durationFormatted: runInfo.durationFormatted,
          elevationGainM: runInfo.elevationGainM,
          runType: runInfo.runType,
        }
      : null,
  }
}

export function extractWeightKg(text: string, exerciseKeys: string[]): number | undefined {
  const lower = text.toLowerCase()
  for (const key of exerciseKeys) {
    const idx = lower.indexOf(key)
    if (idx !== -1) {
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