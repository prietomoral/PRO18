import { useMemo, useState } from 'react'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from './useWorkoutStore'
import { useExercisesStore } from '@/features/exercises/useExercisesStore'
import { useVoiceInput } from './useVoiceInput'
import { MUSCLE_NAMES } from '@/domain/exercises'
import { computeWorkoutMetrics, parseWorkoutText } from '@/domain/workoutCalculator'
import { calculateWorkoutXp, computeGamificationStats } from '@/domain/gamification'
import { computeAchievements, detectNewPersonalRecords } from '@/domain/achievements'
import type { MuscleIntensity, MuscleKey, WorkoutSession } from '@/domain/types'
import { BodyHeatmapSvg } from '@/components/charts/BodyHeatmapSvg'
import { launchCelebrationConfetti } from '@/components/gamification/confetti'

const PRESET_WODS = [
  {
    label: '+ Running 5K',
    text: 'Hoy salí a correr 5 km con una media de 6 minutos el km',
  },
  {
    label: '+ Calistenia',
    text: 'Calistenia: 4x10 Dominadas pronas, 4x15 Fondos en paralelas, 3x20 Flexiones, 3x30s L-sit',
  },
  {
    label: '+ WOD Metcon',
    text: "AMRAP 18': 5 Power Clean con 60 kg, 10 Dumbbell Snatch con 20 kg, 15 Wall Balls con 9 kg, 200m Run",
  },
  {
    label: '+ Simulacro Hyrox',
    text: 'Simulacro Hyrox: 1000m Run, 50m Sled Push, 50m Sled Pull, 80m Burpees, 1000m Row, 200m Farmers Carry, 100m Sandbag Lunges, 100 Wall Balls',
  },
]

interface WeightedExerciseRule {
  key: string
  label: string
  pattern: RegExp
  quickKg: number[]
  catalogRmKg?: number
  isBodyweightLoad?: boolean
}

interface DetectedWeightedExercise extends WeightedExerciseRule {
  detectedKg: number | null
}

const BASE_WEIGHTED_EXERCISES: WeightedExerciseRule[] = [
  {
    key: 'pull_up',
    label: 'Dominadas (Goma -kg / Lastre +kg)',
    pattern: /dominadas?|pull\s*ups?/i,
    quickKg: [-20, -15, -10, -5, 0, 5, 10, 15, 20, 30],
    isBodyweightLoad: true,
  },
  {
    key: 'dips',
    label: 'Fondos (Goma -kg / Lastre +kg)',
    pattern: /fondos?|dips?/i,
    quickKg: [-20, -15, -10, -5, 0, 5, 10, 15, 20, 30],
    isBodyweightLoad: true,
  },
  {
    key: 'muscle_up',
    label: 'Muscle-Up (Goma -kg / Lastre +kg)',
    pattern: /muscle\s*ups?/i,
    quickKg: [-20, -15, -10, -5, 0, 2.5, 5, 10, 15],
    isBodyweightLoad: true,
  },
  { key: 'wall_ball', label: 'Wall Ball', pattern: /wall\s*balls?|bal[oó]n\s*medicinal/i, quickKg: [4, 6, 9, 12] },
  {
    key: 'kettlebell',
    label: 'Kettlebell',
    pattern: /(?:kettlebells?|kb\b|pesa\s*rusa)(?:\s+(?:swings?|snatch(?:es)?|cleans?|thrusters?|goblet\s*squats?))?/i,
    quickKg: [12, 16, 20, 24, 32],
  },
  {
    key: 'dumbbell',
    label: 'Mancuerna / Dumbbell',
    pattern: /(?:dumbbells?|mancuernas?|db\b)(?:\s+(?:snatch(?:es)?|cleans?|thrusters?|press(?:es)?|lunges?|rows?))?/i,
    quickKg: [10, 15, 20, 22.5, 25],
  },
  { key: 'power_clean', label: 'Clean / Cargada', pattern: /power\s*cleans?|squat\s*cleans?|cleans?|cargadas?/i, quickKg: [40, 50, 60, 70, 80] },
  { key: 'snatch', label: 'Snatch / Arrancada', pattern: /snatch(es)?|arrancadas?/i, quickKg: [20, 30, 40, 50, 60] },
  { key: 'thruster', label: 'Thruster', pattern: /thrusters?/i, quickKg: [30, 40, 45, 50, 60] },
  { key: 'squat', label: 'Sentadilla con peso', pattern: /back\s*squats?|front\s*squats?|sentadillas?/i, quickKg: [40, 60, 80, 100, 120] },
  { key: 'deadlift', label: 'Peso muerto', pattern: /deadlifts?|peso\s*muerto/i, quickKg: [60, 80, 100, 120, 140] },
  { key: 'press', label: 'Press hombro / banca', pattern: /push\s*press|shoulder\s*press|bench\s*press|press\s*militar|press\s*banca/i, quickKg: [30, 40, 50, 60, 80] },
  { key: 'sled_push', label: 'Sled Push (Trineo)', pattern: /sled\s*push|empuje\s*de\s*trineo/i, quickKg: [80, 102, 125, 152, 202] },
  { key: 'sled_pull', label: 'Sled Pull (Trineo)', pattern: /sled\s*pull|arrastre\s*de\s*trineo/i, quickKg: [60, 78, 103, 128] },
  { key: 'farmers_carry', label: 'Farmers Carry', pattern: /farmers?\s*carry|paseo\s*del\s*granjero/i, quickKg: [16, 24, 32] },
  { key: 'sandbag', label: 'Sandbag (Saco)', pattern: /sandbags?|saco/i, quickKg: [10, 20, 30] },
]

const PACE_PRESETS = ['3:30/km', '4:00/km', '4:30/km', '5:00/km', '5:30/km', '6:00/km']

function getIsoDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().split('T')[0]
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function formatSignedKg(kg: number, isBodyweightLoad?: boolean): string {
  if (!isBodyweightLoad) return `${kg} kg`
  if (kg < 0) return `🪢 ${kg} kg (Goma)`
  if (kg === 0) return '0 kg (Corporal)'
  return `+${kg} kg`
}

/** Genera un feedback breve tipo entrenador personal a partir de los datos de la sesión */
function buildCoachFeedback(session: WorkoutSession, aiAdvice?: string | null): string {
  if (aiAdvice && aiAdvice.trim().length > 12) {
    return aiAdvice.trim()
  }

  const m = session.muscles || {}
  const upperPush = (m.chest || 0) + (m.shoulders || 0)
  const upperPull = (m.back || 0) + (m.arms || 0)
  const lowerBody = (m.quads || 0) + (m.hamstrings || 0) + (m.glutes || 0) + (m.calves || 0)
  const coreLoad = m.core || 0
  const lowBackLoad = m.lowerback || 0

  const positiveWeights = Object.entries((session.weights || {}) as Record<string, number>).filter(
    ([, kg]) => kg > 0
  )
  const maxKg = positiveWeights.length > 0 ? Math.max(...positiveWeights.map(([, kg]) => kg)) : 0

  let focusMsg = 'Buena sesión de acondicionamiento general y gasto energético.'
  if (lowerBody >= 6 && upperPush + upperPull >= 5) {
    focusMsg = 'Gran sesión global de cuerpo completo combinando fuerza y motor metabólico.'
  } else if (lowerBody >= 5) {
    focusMsg = 'Buen estímulo de tren inferior y potencia de piernas.'
  } else if (upperPush > upperPull && upperPush >= 3) {
    focusMsg = 'Buen trabajo de tren superior centrado en empuje y estabilidad de hombro.'
  } else if (upperPull >= 3) {
    focusMsg = 'Gran trabajo de tracción y espalda para mejorar tu postura y fuerza de agarre.'
  } else if (coreLoad >= 2) {
    focusMsg = 'Buen bloque de control corporal y estabilidad central (core).'
  }

  let cautionMsg = 'Hidrata bien y prioriza el descanso para consolidar la sesión.'
  if ((m.quads || 0) >= 3 || maxKg >= 60) {
    cautionMsg =
      'Cuidado con la carga acumulada en rodillas y cuádriceps: mañana evita impactos fuertes o sentadilla pesada.'
  } else if (lowBackLoad >= 2 || /deadlift|peso\s*muerto|clean|snatch|sled|sandbag/i.test(session.rawText)) {
    cautionMsg =
      'Has exigido bastante a la cadena posterior y zona lumbar: dedica 5-10 min a movilidad de cadera y descarga.'
  } else if (upperPush >= 4) {
    cautionMsg =
      'Tus hombros han acumulado bastante fatiga hoy: compensa en la próxima sesión con trabajo de tracción o movilidad escapular.'
  } else if (session.kcal >= 700) {
    cautionMsg =
      'Sesión de alta demanda calórica: recarga glucógeno con buena proteína e hidratos en las próximas horas.'
  }

  return `${focusMsg} ${cautionMsg}`
}

/** Detecta todos los ejercicios con carga, lastre (+kg) o asistencia con goma (-kg) sin duplicar ejercicios compuestos */
function detectWeightedExercises(text: string, rules: WeightedExerciseRule[]): DetectedWeightedExercise[] {
  if (!text.trim()) return []
  const results: DetectedWeightedExercise[] = []
  const claimedRanges: Array<[number, number]> = []

  const orderedRules = [...rules].sort((a, b) => {
    const aCompound = a.key === 'dumbbell' || a.key === 'kettlebell' ? 1 : 0
    const bCompound = b.key === 'dumbbell' || b.key === 'kettlebell' ? 1 : 0
    return bCompound - aCompound
  })

  for (const rule of orderedRules) {
    const globalPattern = new RegExp(rule.pattern.source, 'gi')
    let match: RegExpExecArray | null

    while ((match = globalPattern.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length

      const isOverlapping = claimedRanges.some(([cStart, cEnd]) => start >= cStart && end <= cEnd)
      if (isOverlapping) continue

      const afterSlice = text.slice(start, Math.min(text.length, end + 40))
      const kgMatch = afterSlice.match(/([+-]?\s*\d+(?:[.,]\d+)?)\s*(?:kg|kilos?|lb|libras?)\b/i)
      let detectedKg: number | null = null

      if (kgMatch) {
        const rawNum = parseFloat(kgMatch[1].replace(/\s+/g, '').replace(',', '.'))
        if (!Number.isNaN(rawNum)) {
          const hasBandContext = /\b(?:gomas?|asistid[ao]s?|band)\b/i.test(afterSlice)
          detectedKg = hasBandContext && rawNum > 0 ? -rawNum : rawNum
        }
      }

      const claimEnd = kgMatch ? start + (kgMatch.index ?? 0) + kgMatch[0].length : end + 12
      claimedRanges.push([start, claimEnd])

      results.push({ ...rule, detectedKg })
      break
    }
  }

  return results
}

/** Detecta cualquier carrera/distancia y extrae su ritmo o tiempo si ya viene en el texto */
function detectCardioSession(text: string): {
  detected: boolean
  distanceLabel: string
  detectedPaceOrTime: string | null
} {
  if (!text.trim()) return { detected: false, distanceLabel: '', detectedPaceOrTime: null }
  const distMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(km|kil[oó]metros?|m|metros?)\b/i)
  const hasRunWord = /\b(run|running|correr|corriendo|carrera|trote|sprint|series)\b/i.test(text)
  if (!distMatch && !hasRunWord) return { detected: false, distanceLabel: '', detectedPaceOrTime: null }

  if (distMatch && !hasRunWord) {
    const around = text.slice(
      Math.max(0, (distMatch.index ?? 0) - 10),
      Math.min(text.length, (distMatch.index ?? 0) + distMatch[0].length + 20)
    )
    if (/sled|burpee|farmers|sandbag|lunge|zancada/i.test(around)) {
      return { detected: false, distanceLabel: '', detectedPaceOrTime: null }
    }
  }

  let detectedPaceOrTime: string | null = null
  const colonMatch = text.match(/\b(\d{1,2}\s*[:']\s*\d{2}(?:\s*\/km)?)\b/i)
  const minKmMatch = text.match(/\b(\d{1,2})(?:[.,](\d+))?\s*minutos?\s*(?:el|por|\/)\s*km\b/i)
  const timeMatch = text.match(/\ben\s+(\d+\s*(?:min(?:utos?)?|seg(?:undos?)?|s\b))\b/i)

  if (colonMatch) {
    detectedPaceOrTime = colonMatch[1].replace(/\s+/g, '')
  } else if (minKmMatch) {
    const mins = minKmMatch[1]
    const secs = minKmMatch[2]
      ? String(Math.round(parseFloat(`0.${minKmMatch[2]}`) * 60)).padStart(2, '0')
      : '00'
    detectedPaceOrTime = `${mins}:${secs}/km`
  } else if (timeMatch) {
    detectedPaceOrTime = timeMatch[1]
  }

  return {
    detected: true,
    distanceLabel: distMatch ? distMatch[0] : 'la carrera',
    detectedPaceOrTime,
  }
}

/** Extrae pesos o asistencias (-kg / +kg) explícitos del texto sin solapar compuestos */
function extractWeightsFromText(text?: string, rules: WeightedExerciseRule[] = BASE_WEIGHTED_EXERCISES): Record<string, number> {
  const found: Record<string, number> = {}
  if (!text) return found

  const claimedRanges: Array<[number, number]> = []
  const orderedRules = [...rules].sort((a, b) => {
    const aCompound = a.key === 'dumbbell' || a.key === 'kettlebell' ? 1 : 0
    const bCompound = b.key === 'dumbbell' || b.key === 'kettlebell' ? 1 : 0
    return bCompound - aCompound
  })

  for (const rule of orderedRules) {
    const regex = new RegExp(
      `(?:${rule.pattern.source})([^\\d+\\n-]{0,28})([+-]?\\s*\\d+(?:[.,]\\d+)?)\\s*(?:kg|kilos?)`,
      'gi'
    )
    let m: RegExpExecArray | null
    while ((m = regex.exec(text)) !== null) {
      const start = m.index
      const end = start + m[0].length
      if (claimedRanges.some(([cStart, cEnd]) => start >= cStart && end <= cEnd)) continue

      const between = m[m.length - 2] ?? ''
      const rawNumber = m[m.length - 1]
      const val = parseFloat(rawNumber.replace(/\s+/g, '').replace(',', '.'))
      if (!Number.isNaN(val) && val !== 0) {
        const isBand = /\b(?:gomas?|asistid[ao]s?|band)\b/i.test(between)
        const signedVal = isBand && val > 0 ? -val : val
        found[rule.key] = signedVal
        claimedRanges.push([start, end])
        break
      }
    }
  }
  return found
}

/** Calcula el peso máximo histórico combinando sesiones previas y RMs del catálogo */
function computeHistoricalMaxWeights(
  workouts: WorkoutSession[],
  rules: WeightedExerciseRule[]
): Record<string, number> {
  const maxMap: Record<string, number> = {}

  for (const r of rules) {
    if (r.catalogRmKg && r.catalogRmKg > 0) {
      maxMap[r.key] = r.catalogRmKg
    }
  }

  for (const w of workouts) {
    const stored = (w.weights ?? {}) as Record<string, number>
    for (const [k, v] of Object.entries(stored)) {
      if (typeof v === 'number' && v > 0 && v > (maxMap[k] ?? 0)) {
        maxMap[k] = v
      }
    }
    const parsedFromText = extractWeightsFromText(w.rawText || '', rules)
    for (const [k, v] of Object.entries(parsedFromText)) {
      if (v > 0 && v > (maxMap[k] ?? 0)) {
        maxMap[k] = v
      }
    }
  }
  return maxMap
}

export function LogWorkoutPage() {
  const { user, profile } = useAuthStore()
  const { workouts, selectedWorkout, addWorkout, deleteWorkout } = useWorkoutStore()
  const { exercises: catalogExercises, userRms, syncWeightsToRms } = useExercisesStore()

  const [date, setDate] = useState(getIsoDaysAgo(0))
  const [rawText, setRawText] = useState('')
  const [saving, setSaving] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [lastAiAdvice, setLastAiAdvice] = useState<string | null>(null)
  const [lastSavedSession, setLastSavedSession] = useState<WorkoutSession | null>(null)

  const [customWeights, setCustomWeights] = useState<Record<string, string>>({})
  const [cardioPaceOrTime, setCardioPaceOrTime] = useState('')
  const [showMissingPrompt, setShowMissingPrompt] = useState(false)

  // Combina las reglas base con los ejercicios cargados desde Supabase (y sus RMs)
  const weightedRules = useMemo<WeightedExerciseRule[]>(() => {
    const merged: WeightedExerciseRule[] = BASE_WEIGHTED_EXERCISES.map((base) => {
      const catMatch = catalogExercises.find(
        (c) =>
          c.slug.includes(base.key.replace('_', '-')) ||
          c.synonyms.some((s) => base.pattern.test(s))
      )
      const rmKg = catMatch ? userRms[catMatch.id]?.maxWeightKg ?? undefined : undefined
      return { ...base, catalogRmKg: rmKg }
    })

    for (const cat of catalogExercises) {
      if (cat.modality !== 'W') continue
      const terms = [cat.name, ...cat.synonyms].filter((t) => t.trim().length >= 3)
      if (terms.length === 0) continue

      const alreadyCovered = merged.some((r) => terms.some((t) => r.pattern.test(t)))
      if (alreadyCovered) continue

      const pattern = new RegExp(terms.map(escapeRegExp).join('|'), 'i')
      const quickSet = new Set<number>([20, 40, 60])
      if (cat.scaledWeight) quickSet.add(cat.scaledWeight)
      if (cat.rxWeightFemale) quickSet.add(cat.rxWeightFemale)
      if (cat.rxWeightMale) quickSet.add(cat.rxWeightMale)
      const rmKg = userRms[cat.id]?.maxWeightKg ?? undefined
      if (rmKg) quickSet.add(rmKg)

      merged.push({
        key: cat.slug.replace(/-/g, '_'),
        label: cat.name,
        pattern,
        quickKg: Array.from(quickSet).sort((a, b) => a - b),
        catalogRmKg: rmKg,
      })
    }

    return merged
  }, [catalogExercises, userRms])

  const myWorkouts = useMemo(
    () => workouts.filter((w) => w.userId === user?.id),
    [workouts, user?.id]
  )
  const historicalMaxWeights = useMemo(
    () => computeHistoricalMaxWeights(myWorkouts, weightedRules),
    [myWorkouts, weightedRules]
  )

  const detectedWeights = useMemo(
    () => detectWeightedExercises(rawText, weightedRules),
    [rawText, weightedRules]
  )
  const cardioSession = useMemo(() => detectCardioSession(rawText), [rawText])
  const hasPendingQuestions = detectedWeights.length > 0 || cardioSession.detected
  const effectiveCardioPace =
    cardioPaceOrTime.trim() || cardioSession.detectedPaceOrTime || ''

  const rpgStats = computeGamificationStats(myWorkouts)
  const achievements = computeAchievements(myWorkouts, rpgStats.streakDays)

  const {
    isSupported,
    isListening,
    interimText,
    voiceError,
    toggleListening,
    stopListening,
  } = useVoiceInput((spokenChunk) => {
    setRawText((prev) => {
      const base = prev.trim()
      return base ? `${base} ${spokenChunk}` : spokenChunk
    })
  })

  const todayIso = getIsoDaysAgo(0)
  const yesterdayIso = getIsoDaysAgo(1)

  // Sin setTimeout: permanece visible hasta que el usuario pulse ✕ o guarde otro entreno
  function showBanner(msg: string) {
    setToastMsg(msg)
  }

  function formatBodyweightDescriptor(numVal: number): string {
    if (numVal < 0) return `asistidas con goma (${numVal} kg)`
    return `lastradas (+${numVal} kg)`
  }

  function handleSelectExerciseWeight(rule: DetectedWeightedExercise, value: string) {
    setCustomWeights((prev) => ({ ...prev, [rule.key]: value }))

    const numVal = parseFloat(value.replace(',', '.'))
    if (Number.isNaN(numVal)) return
    if (!rule.isBodyweightLoad && numVal <= 0) return

    setRawText((prev) => {
      const replaceExistingMod = new RegExp(
        `(${rule.pattern.source})(?:\\s*(?:lastrad[ao]s?|asistid[ao]s?|con\\s+gomas?|goma\\s*el[aá]stica|\\([^)]*\\)|[^\\d+\\n-]{0,20}[+-]?\\s*\\d+(?:[.,]\\d+)?\\s*(?:kg|kilos?)))+`,
        'i'
      )
      if (replaceExistingMod.test(prev)) {
        if (numVal === 0 && rule.isBodyweightLoad) {
          return prev.replace(replaceExistingMod, '$1')
        }
        return prev.replace(
          replaceExistingMod,
          rule.isBodyweightLoad
            ? `$1 ${formatBodyweightDescriptor(numVal)}`
            : `$1 con ${numVal} kg`
        )
      }
      return prev
    })
  }

  function buildEnrichedWorkoutData(baseText: string) {
    let enrichedText = baseText.trim()
    const finalWeights: Record<string, number> = extractWeightsFromText(enrichedText, weightedRules)
    const addedNotes: string[] = []

    for (const item of detectedWeights) {
      const rawVal = customWeights[item.key]?.trim()
      const numVal = rawVal ? parseFloat(rawVal.replace(',', '.')) : NaN

      if (!Number.isNaN(numVal)) {
        if (numVal === 0) {
          delete finalWeights[item.key]
          continue
        }

        finalWeights[item.key] = numVal
        const replaceExistingMod = new RegExp(
          `(${item.pattern.source})(?:\\s*(?:lastrad[ao]s?|asistid[ao]s?|con\\s+gomas?|goma\\s*el[aá]stica|\\([^)]*\\)|[^\\d+\\n-]{0,20}[+-]?\\s*\\d+(?:[.,]\\d+)?\\s*(?:kg|kilos?)))+`,
          'i'
        )
        const insertNewMod = new RegExp(`(${item.pattern.source})`, 'i')

        if (replaceExistingMod.test(enrichedText)) {
          enrichedText = enrichedText.replace(
            replaceExistingMod,
            item.isBodyweightLoad
              ? `$1 ${formatBodyweightDescriptor(numVal)}`
              : `$1 con ${numVal} kg`
          )
        } else if (insertNewMod.test(enrichedText)) {
          enrichedText = enrichedText.replace(
            insertNewMod,
            item.isBodyweightLoad
              ? `$1 ${formatBodyweightDescriptor(numVal)}`
              : `$1 (${numVal} kg)`
          )
        } else {
          addedNotes.push(`${item.label}: ${numVal > 0 && item.isBodyweightLoad ? `+${numVal}` : numVal} kg`)
        }
      }
    }

    if (cardioSession.detected && cardioPaceOrTime.trim()) {
      const cleanPace = cardioPaceOrTime.trim()
      const isPaceFormat = /\/km|el\s*km|por\s*km/i.test(cleanPace)
      addedNotes.push(isPaceFormat ? `ritmo medio ${cleanPace}` : `tiempo medio ${cleanPace}`)
    }

    if (addedNotes.length > 0) {
      enrichedText = `${enrichedText} (${addedNotes.join(', ')})`
    }

    const newMaxRecords: string[] = []
    for (const [key, kg] of Object.entries(finalWeights)) {
      if (kg <= 0) continue
      const prevMax = historicalMaxWeights[key] ?? 0
      if (kg > prevMax) {
        const label = weightedRules.find((r) => r.key === key)?.label ?? key
        newMaxRecords.push(
          prevMax > 0
            ? `Máx. ${label}: ${kg} kg (antes ${prevMax} kg)`
            : `Máx. ${label}: ${kg} kg`
        )
      }
    }

    return { enrichedText, finalWeights, newMaxRecords }
  }

  async function handleAnalyzeAndSave(skipPrompts = false) {
    if (isListening) stopListening()

    const trimmed = rawText.trim()
    if (!trimmed) {
      showBanner('⚠️ Escribe o dicta primero el entrenamiento de hoy.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (!user) {
      showBanner('⚠️ No se detectó sesión de usuario activa.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    const unfilledWeights = detectedWeights.some(
      (r) =>
        !r.isBodyweightLoad &&
        r.detectedKg === null &&
        !(parseFloat((customWeights[r.key] || '').replace(',', '.')) > 0)
    )

    if (!skipPrompts && unfilledWeights) {
      setShowMissingPrompt(true)
      showBanner('💡 Completa el peso usado abajo para un cálculo exacto, o pulsa "Guardar igualmente".')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    setSaving(true)
    setLastAiAdvice(null)
    try {
      const prevLevel = rpgStats.level
      const prevUnlockedIds = new Set(achievements.filter((a) => a.unlocked).map((a) => a.id))

      const { enrichedText, finalWeights, newMaxRecords } = buildEnrichedWorkoutData(trimmed)

      // 1. Primero reconocimiento local (instantáneo y exacto)
      const matched = parseWorkoutText(enrichedText)
      let metrics: ReturnType<typeof computeWorkoutMetrics> | undefined
      let aiFallbackNotice: string | null = null
      let aiFeedbackText: string | null = null

      if (matched.length > 0) {
        metrics = computeWorkoutMetrics({
          rawText: enrichedText,
          date: date || todayIso,
          exercises: matched,
          weights: finalWeights,
          repsMap: {},
          profile,
        })
      } else {
        // 2. Si el texto es libre/ambiguo, delegamos en la Edge Function con IA
        try {
          const { data: aiData, error: aiError } = await supabase.functions.invoke('analyze-workout', {
            body: {
              rawText: enrichedText,
              text: enrichedText,
              weightKg: profile?.weightKg ?? 75,
            },
          })

          if (!aiError && aiData && !aiData.error && typeof aiData.kcal === 'number') {
            aiFeedbackText =
              typeof aiData.feedback === 'string'
                ? aiData.feedback
                : typeof aiData.coachFeedback === 'string'
                  ? aiData.coachFeedback
                  : typeof aiData.summary === 'string'
                    ? aiData.summary
                    : null

            metrics = {
              rawText: enrichedText,
              date: date || todayIso,
              kcal: aiData.kcal,
              tonnage: aiData.tonnage ?? 0,
              burgers: aiData.burgers ?? 0,
              beers: aiData.beers ?? 0,
              muscles: aiData.muscles ?? {},
              weights: finalWeights,
              repsMap: {},
              modalities: { G: 0, M: 0, W: 0 },
            }
          } else {
            const rawErr = String(aiData?.error || aiError?.message || '')
            const isOverloaded = /high demand|overloaded|429|503|quota/i.test(rawErr)
            aiFallbackNotice = isOverloaded
              ? 'ℹ️ IA saturada en este momento: se guardó con análisis local.'
              : 'ℹ️ IA no disponible: el entreno se guardó con análisis local.'
          }
        } catch {
          aiFallbackNotice =
            'ℹ️ Sin conexión con el servicio de IA: el entreno se guardó con análisis local.'
        }

        // 3. Respaldo garantizado si la IA falló o estaba saturada
        if (!metrics) {
          metrics = computeWorkoutMetrics({
            rawText: enrichedText,
            date: date || todayIso,
            exercises: [],
            weights: finalWeights,
            repsMap: {},
            profile,
          })
        }
      }

      if (metrics && (metrics.tonnage || 0) <= 0) {
        const estimatedTon = Object.entries(finalWeights)
          .filter(([, kg]) => kg > 0)
          .reduce((sum, [key, kg]) => sum + kg * (metrics?.repsMap?.[key] || 15), 0)
        if (estimatedTon > 0) {
          metrics = { ...metrics, tonnage: Math.round(estimatedTon) }
        }
      }

      const saved = await addWorkout(user.id, profile?.fullName || 'Atleta', metrics)
      const coachAdvice = buildCoachFeedback(saved, aiFeedbackText)
      setLastSavedSession(saved)
      setLastAiAdvice(coachAdvice)

      // Sincroniza como RM solo cargas positivas (> 0 kg)
      let syncedCatalogRms: string[] = []
      try {
        const positiveWeightsOnly = Object.fromEntries(
          Object.entries(finalWeights).filter(([, kg]) => kg > 0)
        )
        syncedCatalogRms = await syncWeightsToRms(user.id, enrichedText, positiveWeightsOnly)
      } catch (rmErr) {
        console.warn('No se pudieron actualizar RMs en catálogo:', rmErr)
      }

      const allMyUpdated = [saved, ...myWorkouts]
      const gainedXp = calculateWorkoutXp(saved)
      const updatedStats = computeGamificationStats(allMyUpdated)
      const updatedAchievements = computeAchievements(allMyUpdated, updatedStats.streakDays)

      const newlyUnlocked = updatedAchievements.filter((a) => a.unlocked && !prevUnlockedIds.has(a.id))
      const newPrs = detectNewPersonalRecords(saved, myWorkouts)
      const leveledUp = updatedStats.level > prevLevel

      if (
        leveledUp ||
        newPrs.length > 0 ||
        newlyUnlocked.length > 0 ||
        newMaxRecords.length > 0 ||
        syncedCatalogRms.length > 0
      ) {
        launchCelebrationConfetti()
      }

      const extras: string[] = []
      if (leveledUp) extras.push(`🎉 ¡SUBISTE AL NIVEL ${updatedStats.level} (${updatedStats.rank.title})!`)
      if (syncedCatalogRms.length > 0) extras.push(`📚 ${syncedCatalogRms.join(' · ')}`)
      else if (newMaxRecords.length > 0) extras.push(`💪 ${newMaxRecords.join(' · ')}`)
      if (newPrs.length > 0) extras.push(`🏆 ${newPrs.join(' · ')}`)
      if (newlyUnlocked.length > 0) {
        extras.push(`🏅 Medalla: ${newlyUnlocked.map((b) => `${b.icon} ${b.title}`).join(', ')}`)
      }

      setRawText('')
      setCustomWeights({})
      setCardioPaceOrTime('')
      setShowMissingPrompt(false)

      const baseSuccess =
        `✅ +${gainedXp} XP · ${saved.kcal} kcal` +
        (saved.tonnage > 0 ? ` · ${saved.tonnage.toLocaleString('es-ES')} kg movidos` : '') +
        (extras.length > 0 ? ` | ${extras.join(' · ')}` : '')

      showBanner(
        [baseSuccess, `🧠 Coach: ${coachAdvice}`, aiFallbackNotice]
          .filter(Boolean)
          .join('\n')
      )
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      showBanner(`⚠️ Error al guardar: ${err instanceof Error ? err.message : 'Revisa la conexión con Supabase'}`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteWorkout(id)
      if (lastSavedSession?.id === id) {
        setLastSavedSession(null)
        setLastAiAdvice(null)
      }
      showBanner('🗑️ Entrenamiento eliminado')
    } catch (err) {
      showBanner(`⚠️ ${err instanceof Error ? err.message : 'No se pudo borrar'}`)
    }
  }

  const displayedWorkout = selectedWorkout ?? lastSavedSession

  const sortedMuscles = displayedWorkout
    ? (Object.entries(displayedWorkout.muscles) as [MuscleKey, MuscleIntensity][])
        .filter(([, lvl]) => lvl > 0)
        .sort((a, b) => b[1] - a[1])
    : []

  const selectedWeightsEntries = displayedWorkout
    ? Object.entries((displayedWorkout.weights ?? {}) as Record<string, number>).filter(([, kg]) => kg !== 0)
    : []

  const activeCoachFeedback = displayedWorkout
    ? buildCoachFeedback(
        displayedWorkout,
        displayedWorkout.id === lastSavedSession?.id ? lastAiAdvice : null
      )
    : null

  return (
    <div>
      {toastMsg && (
        <div
          style={{
            marginBottom: 14,
            padding: '12px 16px',
            borderRadius: 12,
            background: 'var(--surface-2)',
            border: '1px solid var(--accent)',
            fontWeight: 700,
            fontSize: '0.9rem',
            whiteSpace: 'pre-line',
            lineHeight: 1.45,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
          }}
        >
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            title="Cerrar aviso"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--muted)',
              fontWeight: 900,
              fontSize: '1rem',
              cursor: 'pointer',
              padding: '0 4px',
              lineHeight: 1,
            }}
          >
            ✕
          </button>
        </div>
      )}

      <div className="grid-2">
        {/* COLUMNA IZQUIERDA: REGISTRO LIMPIO DE ENTRENAMIENTO */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2>🏋️ Nuevo Entrenamiento</h2>
            <span className="brand-pill">IA · VOZ + TEXTO</span>
          </div>

          <label>Fecha de la sesión</label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
            <input
              type="date"
              max={todayIso}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              style={{ width: 'auto', marginBottom: 0 }}
            />
            <button
              type="button"
              className={`chip-btn ${date === todayIso ? 'active' : ''}`}
              onClick={() => setDate(todayIso)}
            >
              Hoy
            </button>
            <button
              type="button"
              className={`chip-btn ${date === yesterdayIso ? 'active' : ''}`}
              onClick={() => setDate(yesterdayIso)}
            >
              Ayer
            </button>
          </div>

          <label>Ejemplos (Running, Calistenia, WOD, Hyrox):</label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
            {PRESET_WODS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setRawText(preset.text)
                  setCustomWeights({})
                  setCardioPaceOrTime('')
                  setShowMissingPrompt(false)
                }}
                style={{
                  background: 'rgba(59,130,246,0.12)',
                  border: '1px solid rgba(59,130,246,0.35)',
                  color: '#2563eb',
                  fontSize: '0.78rem',
                  padding: '6px 10px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 }}>
            <label style={{ marginBottom: 0 }}>Describe o dicta qué has entrenado</label>
            <button
              type="button"
              onClick={toggleListening}
              style={{
                background: isListening ? '#ef4444' : 'rgba(249,115,22,0.16)',
                border: `1px solid ${isListening ? '#f87171' : 'var(--accent)'}`,
                color: isListening ? '#fff' : 'var(--accent)',
                padding: '6px 12px',
                borderRadius: 99,
                fontSize: '0.8rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {isListening ? '⏹️ Detener voz' : '🎙️ Dictar entreno'}
            </button>
          </div>

          {!isSupported && (
            <div
              style={{
                background: 'rgba(59,130,246,0.1)',
                border: '1px solid rgba(59,130,246,0.3)',
                color: '#2563eb',
                padding: '8px 12px',
                borderRadius: 10,
                fontSize: '0.78rem',
                marginBottom: 8,
              }}
            >
              💡 En este navegador de escritorio puedes usar el dictado del teclado (<kbd>Win + H</kbd> en Windows o <kbd>Fn</kbd> x2 en Mac) directamente dentro del cuadro de texto, o abrir la web en Chrome/Safari móvil para usar el botón 🎙️.
            </div>
          )}

          {isListening && (
            <div
              style={{
                background: 'rgba(239,68,68,0.12)',
                border: '1px solid rgba(239,68,68,0.4)',
                color: '#dc2626',
                padding: '8px 12px',
                borderRadius: 10,
                fontSize: '0.82rem',
                marginBottom: 8,
                fontWeight: 600,
              }}
            >
              🔴 Escuchando en español... {interimText ? `"${interimText}"` : 'Habla ahora (ej: "4x8 dominadas con goma de 10 kg" o "100 Wall Balls")'}
            </div>
          )}

          {voiceError && (
            <div
              style={{
                background: 'rgba(234,179,8,0.12)',
                border: '1px solid rgba(234,179,8,0.35)',
                color: '#b45309',
                padding: '8px 12px',
                borderRadius: 10,
                fontSize: '0.8rem',
                marginBottom: 8,
              }}
            >
              ⚠️ {voiceError}
            </div>
          )}

          <textarea
            rows={4}
            placeholder="Pulsa '🎙️ Dictar entreno' al acabar de entrenar o escríbelo aquí..."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
          />

          {/* PANEL DINÁMICO: PREGUNTA Y PERMITE AJUSTAR PESOS, GOMA (-kg), LASTRE (+kg) Y TIEMPOS */}
          {hasPendingQuestions && (
            <div
              style={{
                marginTop: 10,
                marginBottom: 12,
                padding: '12px 14px',
                borderRadius: 12,
                background: 'rgba(249, 115, 22, 0.08)',
                border: `1px solid ${showMissingPrompt ? '#f97316' : 'rgba(249, 115, 22, 0.35)'}`,
              }}
            >
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--accent)', marginBottom: 8 }}>
                🎯 Detalles para afinar el cálculo y tu RM en la biblioteca:
              </div>

              {cardioSession.detected && (
                <div style={{ marginBottom: detectedWeights.length > 0 ? 12 : 0 }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text)', marginBottom: 6, fontWeight: 600 }}>
                    ⏱️ Tiempo o ritmo medio en <strong>{cardioSession.distanceLabel}</strong>:
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                    {PACE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCardioPaceOrTime(preset)}
                        style={{
                          padding: '4px 9px',
                          borderRadius: 8,
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: '1px solid var(--border)',
                          background: effectiveCardioPace === preset ? 'var(--accent)' : 'var(--surface-2)',
                          color: effectiveCardioPace === preset ? '#fff' : 'var(--text)',
                        }}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    placeholder="Ej: 1:55 (tiempo total) o 4:15/km (ritmo medio)"
                    value={cardioPaceOrTime || cardioSession.detectedPaceOrTime || ''}
                    onChange={(e) => setCardioPaceOrTime(e.target.value)}
                    style={{ marginBottom: 0, fontSize: '0.84rem' }}
                  />
                </div>
              )}

              {detectedWeights.map((rule) => {
                const hasCustomOverride = Object.prototype.hasOwnProperty.call(customWeights, rule.key)
                const currentVal = hasCustomOverride
                  ? customWeights[rule.key]
                  : rule.detectedKg !== null
                    ? String(rule.detectedKg)
                    : ''
                const effectiveKg = currentVal !== '' ? parseFloat(currentVal) : null
                const prevMax = historicalMaxWeights[rule.key] ?? 0
                return (
                  <div key={rule.key} style={{ marginTop: 8 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 4,
                        marginBottom: 6,
                      }}
                    >
                      <span style={{ fontSize: '0.8rem', color: 'var(--text)', fontWeight: 600 }}>
                        🏋️ {rule.isBodyweightLoad ? 'Asistencia goma (-kg) / Lastre (+kg) en' : 'Peso usado en'}{' '}
                        <strong>{rule.label}</strong>:
                      </span>
                      {prevMax > 0 && (
                        <span style={{ fontSize: '0.74rem', color: 'var(--green)', fontWeight: 700 }}>
                          🏆 RM / Máx: {rule.isBodyweightLoad ? `+${prevMax} kg` : `${prevMax} kg`}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      {rule.quickKg.map((kg) => {
                        const active = effectiveKg === kg
                        const isBandBtn = Boolean(rule.isBodyweightLoad && kg < 0)
                        const btnText = formatSignedKg(kg, rule.isBodyweightLoad)
                        return (
                          <button
                            key={kg}
                            type="button"
                            onClick={() => handleSelectExerciseWeight(rule, String(kg))}
                            style={{
                              padding: '4px 10px',
                              borderRadius: 8,
                              fontSize: '0.78rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              border: '1px solid var(--border)',
                              background: active
                                ? isBandBtn
                                  ? '#3b82f6'
                                  : 'var(--accent)'
                                : 'var(--surface-2)',
                              color: active ? '#fff' : isBandBtn ? '#2563eb' : 'var(--text)',
                            }}
                          >
                            {btnText}
                          </button>
                        )
                      })}
                      <input
                        type="number"
                        step="0.5"
                        placeholder={rule.isBodyweightLoad ? '-12 o +15' : 'Otro kg'}
                        value={currentVal}
                        onChange={(e) => handleSelectExerciseWeight(rule, e.target.value)}
                        style={{ width: 96, marginBottom: 0, padding: '5px 8px', fontSize: '0.82rem' }}
                      />
                    </div>
                  </div>
                )
              })}

              {showMissingPrompt && (
                <div style={{ marginTop: 10, textAlign: 'right' }}>
                  <button
                    type="button"
                    onClick={() => handleAnalyzeAndSave(true)}
                    disabled={saving}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--muted)',
                      fontSize: '0.78rem',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                    }}
                  >
                    Guardar igualmente sin completar estos datos →
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className="btn-primary"
            onClick={() => handleAnalyzeAndSave(false)}
            disabled={saving}
            style={{ width: '100%' }}
          >
            {saving ? 'Analizando sesión...' : '⚡ Analizar y Guardar Sesión'}
          </button>
        </div>

        {/* COLUMNA DERECHA: RESUMEN JERARQUIZADO SEGÚN PRIORIDAD DEL ATLETA */}
        <div className="card">
          <h2 style={{ marginBottom: 14 }}>🔥 Resumen de la Sesión</h2>

          {!displayedWorkout ? (
            <div style={{ color: 'var(--muted)', padding: '36px 12px', textAlign: 'center', fontSize: '0.9rem' }}>
              Dicta o escribe tu carrera, sesión de calistenia o WOD para calcular calorías según tu perfil ({profile?.weightKg ?? 75} kg), recibir feedback del entrenador y ver el mapa muscular.
            </div>
          ) : (
            (() => {
              const displayTonnage =
                (displayedWorkout.tonnage || 0) > 0
                  ? displayedWorkout.tonnage
                  : Math.round(
                      Object.entries((displayedWorkout.weights ?? {}) as Record<string, number>)
                        .filter(([, kg]) => kg > 0)
                        .reduce((sum, [k, kg]) => sum + kg * (displayedWorkout.repsMap?.[k] || 15), 0)
                    )

              const recordWeightsEntries = selectedWeightsEntries.filter(([k, kg]) => {
                if (kg <= 0) return false
                const allTimeMax = historicalMaxWeights[k] ?? 0
                return kg >= allTimeMax
              })

              return (
                <div>
                  {/* 1. CABECERA: FECHA Y BOTÓN BORRAR */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      marginBottom: 12,
                    }}
                  >
                    <div style={{ fontSize: '0.86rem', color: 'var(--accent)', fontWeight: 800 }}>
                      📅 {displayedWorkout.date}
                    </div>
                    {displayedWorkout.userId === user?.id && (
                      <button
                        type="button"
                        className="btn-danger"
                        onClick={() => handleDelete(displayedWorkout.id)}
                      >
                        🗑️ Borrar
                      </button>
                    )}
                  </div>

                  {/* 2. FEEDBACK DEL ENTRENADOR (LO PRIMERO Y MÁS RELEVANTE) */}
                  {activeCoachFeedback && (
                    <div
                      style={{
                        background: 'rgba(249, 115, 22, 0.09)',
                        border: '1px solid rgba(249, 115, 22, 0.35)',
                        borderRadius: 12,
                        padding: '12px 14px',
                        marginBottom: 14,
                        fontSize: '0.88rem',
                        lineHeight: 1.45,
                      }}
                    >
                      <div style={{ fontWeight: 800, color: 'var(--accent)', fontSize: '0.78rem', marginBottom: 4, textTransform: 'uppercase' }}>
                        🧠 Feedback del Entrenador
                      </div>
                      <div style={{ color: 'var(--text)' }}>{activeCoachFeedback}</div>
                    </div>
                  )}

                  {/* 3. CALORÍAS, TONELAJE (SI LO HAY), HAMBURGUESAS Y CERVEZAS */}
                  <div className="equiv-boxes">
                    <div className="equiv-box">
                      <div className="equiv-val">{displayedWorkout.kcal}</div>
                      <div className="equiv-lbl">Calorías (kcal)</div>
                    </div>
                    {displayTonnage > 0 && (
                      <div className="equiv-box">
                        <div className="equiv-val" style={{ color: 'var(--green)' }}>
                          {displayTonnage >= 1000
                            ? `${(displayTonnage / 1000).toFixed(2)} t`
                            : `${displayTonnage.toLocaleString('es-ES')} kg`}
                        </div>
                        <div className="equiv-lbl">🏋️ Tonelaje</div>
                      </div>
                    )}
                    <div className="equiv-box">
                      <div className="equiv-val">{displayedWorkout.burgers.toFixed(1)}</div>
                      <div className="equiv-lbl">🍔 Hamburguesas</div>
                    </div>
                    <div className="equiv-box">
                      <div className="equiv-val">{displayedWorkout.beers.toFixed(1)}</div>
                      <div className="equiv-lbl">🍺 Cervezas</div>
                    </div>
                  </div>

                  {/* 4. MÚSCULOS IMPLICADOS + MAPA ANATÓMICO */}
                  <div style={{ marginTop: 18 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                        marginBottom: 10,
                      }}
                    >
                      <h4 style={{ fontSize: '0.84rem', color: 'var(--muted)', margin: 0 }}>
                        Músculos implicados
                      </h4>
                      <div
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--muted)',
                          display: 'flex',
                          gap: 10,
                        }}
                      >
                        <span>🔴 Alto</span>
                        <span>🟠 Medio</span>
                        <span>🟡 Bajo</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                      {sortedMuscles.map(([mKey, lvl]) => {
                        const dotColor = lvl === 3 ? '#ef4444' : lvl === 2 ? '#f97316' : '#eab308'
                        return (
                          <span
                            key={mKey}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              background: 'var(--surface-2)',
                              border: '1px solid var(--border)',
                              padding: '5px 10px',
                              borderRadius: 8,
                              fontSize: '0.8rem',
                            }}
                          >
                            <span
                              style={{
                                width: 9,
                                height: 9,
                                borderRadius: '50%',
                                background: dotColor,
                                display: 'inline-block',
                              }}
                            />
                            {MUSCLE_NAMES[mKey] || mKey}
                          </span>
                        )
                      })}
                    </div>

                    <div
                      style={{
                        textAlign: 'center',
                        background: 'var(--bg)',
                        padding: '16px 12px',
                        borderRadius: 14,
                        border: '1px solid var(--border)',
                      }}
                    >
                      <BodyHeatmapSvg muscles={displayedWorkout.muscles} />
                    </div>
                  </div>

                  {/* 5. PESOS MÁXIMOS SI SE IGUALAN O SUPERAN */}
                  {recordWeightsEntries.length > 0 && (
                    <div style={{ marginTop: 16 }}>
                      <h4 style={{ fontSize: '0.82rem', color: 'var(--muted)', marginBottom: 8 }}>
                        🏆 Pesos máximos alcanzados
                      </h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {recordWeightsEntries.map(([k, kg]) => {
                          const rule = weightedRules.find((r) => r.key === k)
                          const label = rule?.label ?? k
                          const prefix = rule?.isBodyweightLoad && kg > 0 ? '+' : ''
                          return (
                            <span
                              key={k}
                              style={{
                                fontSize: '0.78rem',
                                fontWeight: 800,
                                padding: '5px 10px',
                                borderRadius: 8,
                                background: 'rgba(34, 197, 94, 0.14)',
                                border: '1px solid rgba(34, 197, 94, 0.35)',
                                color: '#15803d',
                              }}
                            >
                              🏅 {label}: {prefix}{kg} kg (Máximo)
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* 6. AL FINAL: ENTRENAMIENTO REGISTRADO */}
                  <div
                    style={{
                      marginTop: 18,
                      paddingTop: 14,
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--muted)', marginBottom: 4, textTransform: 'uppercase' }}>
                      📝 Entrenamiento registrado
                    </div>
                    <div style={{ fontSize: '0.88rem', color: 'var(--muted)', lineHeight: 1.45 }}>
                      {displayedWorkout.rawText}
                    </div>
                  </div>
                </div>
              )
            })()
          )}
        </div>
      </div>
    </div>
  )
}