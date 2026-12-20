import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from './useWorkoutStore'
import { useExercisesStore } from '@/features/exercises/useExercisesStore'
import { useVoiceInput } from './useVoiceInput'
import { AiSetupModal } from '@/features/ai/AiSetupModal'
import { MUSCLE_NAMES } from '@/domain/exercises'
import {
  computeWorkoutMetrics,
  normalizeSpanishNumbers,
  parseStructuredExercises,
  parseWorkoutText,
  type StructuredExerciseItem,
} from '@/domain/workoutCalculator'
import { detectNewPersonalRecords } from '@/domain/achievements'
import type { EffortLevel, MuscleIntensity, MuscleKey, WorkoutSession } from '@/domain/types'
import { BodyHeatmapSvg } from '@/components/charts/BodyHeatmapSvg'
import { launchCelebrationConfetti } from '@/components/gamification/confetti'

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
  detectedSummary: string | null
  detectedReps: number | null
  detectedBlocks: Array<{ sets: number; reps: number; kg: number }>
}

interface ProgressiveSetRow {
  id: string
  sets: string
  reps: string
  kg: string
}

interface SynthesizedExerciseDraft {
  id: string
  key: string
  name: string
  modality: 'W' | 'G' | 'M' | 'R'
  sets: number
  repsPerSet: number
  totalReps: number
  weightKg: number
  isBodyweightLoad: boolean
  needsWeight: boolean
  needsReps: boolean
  summary: string
  notes?: string
}

interface SynthesizedCardioDraft {
  hasCardio: boolean
  distanceKm: number
  paceOrTime: string
  needsPaceOrTime: boolean
}

interface WorkoutSynthesisState {
  source: 'ai' | 'local'
  exercises: SynthesizedExerciseDraft[]
  cardio: SynthesizedCardioDraft
}

interface EffortOption {
  id: EffortLevel
  emoji: string
  label: string
  rpe: number
  hint: string
  activeColor: string
}

interface StoredCoachFeedback {
  text: string
  source: 'ai' | 'local'
}

const EFFORT_OPTIONS: EffortOption[] = [
  {
    id: 'comodo',
    emoji: '🟢',
    label: 'Cómodo',
    rpe: 6,
    hint: 'RPE 6 · Buen margen',
    activeColor: '#16a34a',
  },
  {
    id: 'exigente',
    emoji: '🟡',
    label: 'Exigente',
    rpe: 7.5,
    hint: 'RPE 7-8 · Ritmo sólido',
    activeColor: '#d97706',
  },
  {
    id: 'duro',
    emoji: '🟠',
    label: 'Duro',
    rpe: 9,
    hint: 'RPE 9 · Alta fatiga',
    activeColor: '#ea580c',
  },
  {
    id: 'limite',
    emoji: '🔴',
    label: 'Al límite',
    rpe: 10,
    hint: 'RPE 10 · Esfuerzo máximo',
    activeColor: '#dc2626',
  },
]

const BASE_WEIGHTED_EXERCISES: WeightedExerciseRule[] = [
  {
    key: 'pull_up',
    label: 'Dominadas (Goma -kg / Lastre +kg)',
    pattern: /dominadas?|pull[\s-]*ups?/i,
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
    pattern: /(?:bar\s*|ring\s*)?muscle[\s-]*ups?|\bbmu\b|\brmu\b/i,
    quickKg: [-35, -25, -15, -10, 0, 2.5, 5, 10, 15],
    isBodyweightLoad: true,
  },
  {
    key: 'box_step_up',
    label: 'Subidas al cajón (Box Step-Ups)',
    pattern: /subidas?\s*(?:al\s*)?caj[oó]n|box\s*step[\s-]*ups?/i,
    quickKg: [0, 10, 15, 20, 24, 30],
    isBodyweightLoad: true,
  },
  {
    key: 'lunges',
    label: 'Zancadas / Lunges',
    pattern: /zancadas?|lunges?/i,
    quickKg: [0, 10, 20, 30, 40, 50],
    isBodyweightLoad: true,
  },
  { key: 'wall_ball', label: 'Wall Ball', pattern: /wall[\s-]*balls?|bal[oó]n\s*medicinal/i, quickKg: [4, 6, 9, 12] },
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

const EXTERNAL_LOAD_KEYS = new Set([
  'squat',
  'deadlift',
  'power_clean',
  'snatch',
  'thruster',
  'press',
  'wall_ball',
  'kettlebell',
  'dumbbell',
  'sled_push',
  'sled_pull',
  'farmers_carry',
  'sandbag',
])

const PACE_PRESETS = ['3:30/km', '4:00/km', '4:30/km', '5:00/km', '5:30/km', '6:00/km']
const COACH_FEEDBACK_STORAGE_KEY = 'wod_ai_feedback_v2'
const AI_EXERCISES_STORAGE_KEY = 'wod_ai_exercises_v1'
const WORKOUT_EFFORT_STORAGE_KEY = 'wod_effort_v1'

interface StoredEffortData {
  effortLevel: EffortLevel
  rpe: number
}

function getStoredEffort(workoutId?: string): StoredEffortData | null {
  if (!workoutId) return null
  try {
    const raw = localStorage.getItem(WORKOUT_EFFORT_STORAGE_KEY)
    if (!raw) return null
    const map = JSON.parse(raw) as Record<string, StoredEffortData>
    return map[workoutId] || null
  } catch {
    return null
  }
}

function saveStoredEffort(workoutId: string, data: StoredEffortData) {
  try {
    const raw = localStorage.getItem(WORKOUT_EFFORT_STORAGE_KEY)
    const map = raw ? (JSON.parse(raw) as Record<string, StoredEffortData>) : {}
    map[workoutId] = data
    localStorage.setItem(WORKOUT_EFFORT_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // ignorar errores de cuota
  }
}

function getStoredAiFeedback(workoutId?: string): StoredCoachFeedback | null {
  if (!workoutId) return null
  try {
    const raw = localStorage.getItem(COACH_FEEDBACK_STORAGE_KEY)
    if (!raw) return null
    const map = JSON.parse(raw) as Record<string, StoredCoachFeedback>
    return map[workoutId]?.text ? map[workoutId] : null
  } catch {
    return null
  }
}

function saveStoredAiFeedback(workoutId: string, feedback: StoredCoachFeedback) {
  try {
    const raw = localStorage.getItem(COACH_FEEDBACK_STORAGE_KEY)
    const map = raw ? (JSON.parse(raw) as Record<string, StoredCoachFeedback>) : {}
    map[workoutId] = feedback
    localStorage.setItem(COACH_FEEDBACK_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // ignorar errores de cuota
  }
}

function getStoredAiExercises(workoutId?: string): StructuredExerciseItem[] | null {
  if (!workoutId) return null
  try {
    const raw = localStorage.getItem(AI_EXERCISES_STORAGE_KEY)
    if (!raw) return null
    const map = JSON.parse(raw) as Record<string, StructuredExerciseItem[]>
    return Array.isArray(map[workoutId]) && map[workoutId].length > 0 ? map[workoutId] : null
  } catch {
    return null
  }
}

function saveStoredAiExercises(workoutId: string, items: StructuredExerciseItem[]) {
  if (!items || items.length === 0) return
  try {
    const raw = localStorage.getItem(AI_EXERCISES_STORAGE_KEY)
    const map = raw ? (JSON.parse(raw) as Record<string, StructuredExerciseItem[]>) : {}
    map[workoutId] = items
    localStorage.setItem(AI_EXERCISES_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // ignorar errores de cuota
  }
}

function videoToJpegBase64(video: HTMLVideoElement): string {
  const maxDim = 1400
  let width = video.videoWidth || 1280
  let height = video.videoHeight || 720

  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height)
    width = Math.round(width * scale)
    height = Math.round(height * scale)
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.drawImage(video, 0, 0, width, height)
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.88)
  return dataUrl.split(',')[1] || ''
}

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

function parseProgressiveBlocksFromSummary(
  summary?: string | null
): Array<{ sets: number; reps: number; kg: number }> {
  if (!summary || !summary.includes('+')) return []
  const parts = summary.split(/\s*\+\s*/)
  const blocks: Array<{ sets: number; reps: number; kg: number }> = []

  for (const part of parts) {
    const m = part.match(/(\d+)\s*[xX×]\s*(\d+)\s*\(([+-]?\d+(?:[.,]\d+)?)\s*kg\)/i)
    if (m) {
      blocks.push({
        sets: parseInt(m[1], 10),
        reps: parseInt(m[2], 10),
        kg: parseFloat(m[3].replace(',', '.')),
      })
    }
  }
  return blocks.length >= 2 ? blocks : []
}

function buildLiveExercisePreview(
  rule: DetectedWeightedExercise,
  blocks: ProgressiveSetRow[],
  customWeightStr: string | undefined,
  customRepsStr: string | undefined
): string {
  const validBlocks = blocks.filter((b) => Number(b.sets) > 0 && Number(b.reps) > 0)

  if (validBlocks.length > 0) {
    return validBlocks
      .map((b) => {
        const s = Math.max(1, Math.round(Number(b.sets)))
        const r = Math.max(1, Math.round(Number(b.reps)))
        const k = Number(b.kg) || 0
        const prefix = k > 0 && rule.isBodyweightLoad ? '+' : ''
        return k === 0 ? `${s}×${r} (Corporal)` : `${s}×${r} (${prefix}${k} kg)`
      })
      .join(' + ')
  }

  const hasCustomW = customWeightStr !== undefined && customWeightStr.trim() !== ''
  const hasCustomR = customRepsStr !== undefined && customRepsStr.trim() !== ''

  const effectiveKg = hasCustomW
    ? parseFloat(customWeightStr.replace(',', '.'))
    : rule.detectedKg
  const effectiveReps = hasCustomR
    ? parseInt(customRepsStr.trim(), 10)
    : rule.detectedReps

  const weightChanged =
    hasCustomW && !Number.isNaN(effectiveKg as number) && effectiveKg !== rule.detectedKg
  const repsChanged =
    hasCustomR && !Number.isNaN(effectiveReps as number) && effectiveReps !== rule.detectedReps

  if (!weightChanged && !repsChanged && rule.detectedSummary) {
    if (effectiveKg === null || effectiveKg === 0) {
      return `${rule.detectedSummary} · Peso corporal (0 kg)`
    }
    return rule.detectedSummary
  }

  const basePart =
    !Number.isNaN(effectiveReps as number) && (effectiveReps ?? 0) > 0
      ? `${effectiveReps} reps`
      : rule.detectedSummary?.split('·')[0]?.trim() || '15 reps'

  if (!Number.isNaN(effectiveKg as number) && effectiveKg !== null && effectiveKg !== 0) {
    const prefix = effectiveKg > 0 && rule.isBodyweightLoad ? '+' : ''
    return `${basePart} · ${prefix}${effectiveKg} kg`
  }

  return `${basePart} · Peso corporal (0 kg)`
}

function buildCoachFeedback(
  session: WorkoutSession,
  aiAdvice?: string | null,
  effortData?: StoredEffortData | null,
  skipStorageLookup = false
): StoredCoachFeedback {
  const trimmedAi = aiAdvice?.trim()
  if (trimmedAi && trimmedAi.length > 15) {
    return { text: trimmedAi, source: 'ai' }
  }

  if (!skipStorageLookup) {
    const persisted = getStoredAiFeedback(session.id)
    if (persisted && persisted.text.length > 15) {
      return persisted
    }
  }

  const structured = parseStructuredExercises(session.rawText)
  const hasStrengthOrWod =
    structured.length > 0 ||
    (session.tonnage || 0) > 0 ||
    (session.modalities?.W || 0) > 0 ||
    (session.modalities?.G || 0) > 0

  const effortSuffix =
    effortData?.effortLevel === 'comodo'
      ? ' Como la sensación fue cómoda, en la próxima sesión puedes subir un punto la carga o el ritmo.'
      : effortData?.effortLevel === 'duro' || effortData?.effortLevel === 'limite'
        ? ' Al haber sido un esfuerzo muy exigente, prioriza descanso activo, sueño e hidratación las próximas 24 h.'
        : ''

  if (session.runningData && session.runningData.distanceKm > 0 && !hasStrengthOrWod) {
    const rd = session.runningData
    const isFast = rd.paceSecPerKm <= 275
    const isLong = rd.distanceKm >= 10
    const focus = isLong
      ? `Gran tirada de resistencia de ${rd.distanceKm} km a ritmo medio de ${rd.paceFormatted} (${rd.durationFormatted}).`
      : isFast
        ? `Buena sesión de calidad y ritmo vivo (${rd.paceFormatted}) durante ${rd.distanceKm} km.`
        : `Buen rodaje aeróbico de ${rd.distanceKm} km en ${rd.durationFormatted} (${rd.paceFormatted}).`

    const caution = isLong
      ? 'Rehidrata con electrolitos y realiza estiramientos suaves de gemelos, sóleo e isquios.'
      : isFast
        ? 'Buen estímulo cardiovascular y neuromuscular: mañana prioriza un rodaje regenerativo o movilidad de tobillo y cadera.'
        : 'Mantén esta constancia semanal para construir base aeróbica sin sobrecargar tendones.'

    return { text: `${focus} ${caution}${effortSuffix}`, source: 'local' }
  }

  const topExercises = structured
    .slice(0, 3)
    .map((e) => e.name)
    .join(', ')

  const parts: string[] = []
  if (/hyrox/i.test(session.rawText) || (session.runningData && hasStrengthOrWod)) {
    const runTxt = session.runningData ? ` + ${session.runningData.distanceKm} km de carrera bajo fatiga` : ''
    parts.push(
      `Exigente sesión híbrida de resistencia muscular y motor aeróbico${topExercises ? ` (${topExercises}${runTxt})` : ''}.`
    )
  } else if (topExercises) {
    parts.push(`Buen trabajo estructurado centrado en ${topExercises}.`)
  } else {
    parts.push('Buena sesión de acondicionamiento y gasto energético.')
  }

  if ((session.tonnage || 0) > 0) {
    parts.push(`Has movido ${session.tonnage.toLocaleString('es-ES')} kg de carga externa acumulada (${session.kcal} kcal).`)
  }

  const m = session.muscles || {}
  if ((m.quads || 0) >= 3 || (m.glutes || 0) >= 3) {
    parts.push('Alta demanda en cuádriceps y glúteos: prioriza descarga de tren inferior y buena hidratación en las próximas 24 h.')
  } else if ((m.shoulders || 0) >= 3 || (m.back || 0) >= 3) {
    parts.push('Buena fatiga en tren superior y cintura escapular: incluye movilidad torácica antes de la próxima sesión.')
  } else {
    parts.push('Prioriza proteína e hidratos en las próximas horas para consolidar la recuperación.')
  }

  return { text: `${parts.join(' ')}${effortSuffix}`, source: 'local' }
}

function detectWeightedExercises(text: string, rules: WeightedExerciseRule[]): DetectedWeightedExercise[] {
  if (!text.trim()) return []
  const structured = parseStructuredExercises(text)
  const normalizedText = normalizeSpanishNumbers(text)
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

    while ((match = globalPattern.exec(normalizedText)) !== null) {
      const start = match.index
      const end = start + match[0].length

      const isOverlapping = claimedRanges.some(([cStart, cEnd]) => start >= cStart && end <= cEnd)
      if (isOverlapping) continue

      const structMatch = structured.find((s) => s.key === rule.key)
      let detectedKg: number | null =
        structMatch && structMatch.maxWeightKg !== 0 ? structMatch.maxWeightKg : null

      if (detectedKg === null) {
        const afterSlice = normalizedText.slice(start, Math.min(normalizedText.length, end + 65))
        const allKgMatches = Array.from(
          afterSlice.matchAll(/([+-]?\s*\d+(?:[.,]\d+)?)\s*(?:kg|kilos?|k|lb|libras?)\b/gi)
        )
        if (allKgMatches.length > 0) {
          const parsedNums = allKgMatches
            .map((m) => parseFloat(m[1].replace(/\s+/g, '').replace(',', '.')))
            .filter((n) => !Number.isNaN(n))
          if (parsedNums.length > 0) {
            let maxNum = Math.max(...parsedNums)
            if (/en\s+cada\s+(?:brazo|mano|mancuerna|lado)/i.test(afterSlice) && maxNum > 0) {
              maxNum *= 2
            }
            const hasBandContext = /\b(?:gomas?|asistid[ao]s?|band)\b/i.test(afterSlice)
            detectedKg = hasBandContext && maxNum > 0 ? -maxNum : maxNum
          }
        }
      }

      const detectedBlocks = parseProgressiveBlocksFromSummary(structMatch?.summary)

      claimedRanges.push([start, end + 12])
      results.push({
        ...rule,
        detectedKg,
        detectedSummary: structMatch?.summary ?? null,
        detectedReps: structMatch && structMatch.totalReps > 0 ? structMatch.totalReps : null,
        detectedBlocks,
      })
      break
    }
  }

  return results
}

function detectCardioSession(text: string): {
  detected: boolean
  distanceKm: number
  distanceLabel: string
  detectedPaceOrTime: string | null
} {
  if (!text.trim()) return { detected: false, distanceKm: 0, distanceLabel: '', detectedPaceOrTime: null }
  const hasRunWord = /\b(run|running|correr|corriendo|carrera|trote|rodaje|marat[oó]n|fartlek)\b/i.test(text)
  if (!hasRunWord) return { detected: false, distanceKm: 0, distanceLabel: '', detectedPaceOrTime: null }

  const lines = text.split(/\r?\n+/).map((l) => l.trim()).filter(Boolean)
  let mult = 1
  let totalRunMeters = 0

  for (const line of lines) {
    if (/^(?:bloque|block|finisher|parte|wod|metcon|rest|descanso)\b/i.test(line)) {
      mult = 1
      const inlineR = line.match(/(?:\bx\s*(\d+)|(\d+)\s*(?:rondas?|rounds?|vueltas?|x)\b)/i)
      if (inlineR) mult = Math.max(1, parseInt(inlineR[1] ?? inlineR[2], 10))
      continue
    }
    const standR = line.match(/^(?:[xX×]\s*(\d+)|(\d+)\s*[xX×]|(\d+)\s*(?:rondas?|rounds?|vueltas?))$/i)
    if (standR) {
      mult = Math.max(1, parseInt(standR[1] ?? standR[2] ?? standR[3], 10))
      continue
    }
    if (/\b(?:run|running|correr|carrera|rodaje)\b/i.test(line)) {
      const m = line.match(/(\d+(?:[.,]\d+)?)\s*(km|kil[oó]metros?|m|metros?|k\b)\b/i)
      if (m) {
        const val = parseFloat(m[1].replace(',', '.'))
        const isKm = /^k/i.test(m[2])
        totalRunMeters += Math.round((isKm ? val * 1000 : val) * mult)
      }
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

  const distanceKm = totalRunMeters > 0 ? +(totalRunMeters / 1000).toFixed(2) : 0
  const distanceLabel =
    totalRunMeters >= 1000
      ? `${distanceKm} km acumulados de carrera`
      : totalRunMeters > 0
        ? `${totalRunMeters} m de carrera`
        : 'la carrera'

  return {
    detected: true,
    distanceKm,
    distanceLabel,
    detectedPaceOrTime,
  }
}

function extractWeightsFromText(text?: string, rules: WeightedExerciseRule[] = BASE_WEIGHTED_EXERCISES): Record<string, number> {
  const found: Record<string, number> = {}
  if (!text) return found

  const structured = parseStructuredExercises(text)
  for (const s of structured) {
    if (s.maxWeightKg !== 0) {
      found[s.key] = s.maxWeightKg
    }
  }

  const normalized = normalizeSpanishNumbers(text)
  const claimedRanges: Array<[number, number]> = []
  const orderedRules = [...rules].sort((a, b) => {
    const aCompound = a.key === 'dumbbell' || a.key === 'kettlebell' ? 1 : 0
    const bCompound = b.key === 'dumbbell' || b.key === 'kettlebell' ? 1 : 0
    return bCompound - aCompound
  })

  for (const rule of orderedRules) {
    if (found[rule.key] !== undefined) continue
    const regex = new RegExp(`(?:${rule.pattern.source})`, 'gi')
    let m: RegExpExecArray | null
    while ((m = regex.exec(normalized)) !== null) {
      const start = m.index
      const end = start + m[0].length
      if (claimedRanges.some(([cStart, cEnd]) => start >= cStart && end <= cEnd)) continue

      const afterSlice = normalized.slice(start, Math.min(normalized.length, end + 65))
      const kgMatches = Array.from(
        afterSlice.matchAll(/([+-]?\s*\d+(?:[.,]\d+)?)\s*(?:kg|kilos?|k)\b/gi)
      )
      if (kgMatches.length > 0) {
        const vals = kgMatches
          .map((km) => parseFloat(km[1].replace(/\s+/g, '').replace(',', '.')))
          .filter((v) => !Number.isNaN(v) && v !== 0)
        if (vals.length > 0) {
          let maxVal = Math.max(...vals)
          if (/en\s+cada\s+(?:brazo|mano|mancuerna|lado)/i.test(afterSlice) && maxVal > 0) {
            maxVal *= 2
          }
          const isBand = /\b(?:gomas?|asistid[ao]s?|band)\b/i.test(afterSlice)
          found[rule.key] = isBand && maxVal > 0 ? -maxVal : maxVal
          claimedRanges.push([start, end + 15])
          break
        }
      }
    }
  }
  return found
}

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

function buildLocalSynthesis(text: string): WorkoutSynthesisState {
  const structured = parseStructuredExercises(text)
  const cardioInfo = detectCardioSession(text)

  const exercises: SynthesizedExerciseDraft[] = structured.map((item, idx) => {
    const needsWeight = EXTERNAL_LOAD_KEYS.has(item.key) && item.maxWeightKg === 0
    const needsReps = !item.isTimeBased && !item.isErgOrDistance && item.totalReps <= 0
    return {
      id: `local-${item.key}-${idx}`,
      key: item.key,
      name: item.name,
      modality: item.modality,
      sets: 1,
      repsPerSet: item.totalReps || 10,
      totalReps: item.totalReps || 10,
      weightKg: item.maxWeightKg,
      isBodyweightLoad: Boolean(item.isBodyweightLoad),
      needsWeight,
      needsReps,
      summary: item.summary,
    }
  })

  return {
    source: 'local',
    exercises,
    cardio: {
      hasCardio: cardioInfo.detected,
      distanceKm: cardioInfo.distanceKm,
      paceOrTime: cardioInfo.detectedPaceOrTime || '',
      needsPaceOrTime: cardioInfo.detected && !cardioInfo.detectedPaceOrTime,
    },
  }
}

export function LogWorkoutPage() {
  const { user, profile } = useAuthStore()
  const { workouts, selectedWorkout, addWorkout, deleteWorkout } = useWorkoutStore()
  const { exercises: catalogExercises, userRms, syncWeightsToRms, syncRunningPrs } = useExercisesStore()

  const toastBannerRef = useRef<HTMLDivElement | null>(null)
  const synthesisCardRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const lastSynthesizedTextRef = useRef<string>('')
  const synthesisSeqRef = useRef<number>(0)

  const [date, setDate] = useState(getIsoDaysAgo(0))
  const [rawText, setRawText] = useState('')
  const [effortLevel, setEffortLevel] = useState<EffortLevel | null>('exigente')
  const [showCameraModal, setShowCameraModal] = useState(false)
  const [scanningBoard, setScanningBoard] = useState(false)
  const [synthesizing, setSynthesizing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [lastAiExercises, setLastAiExercises] = useState<StructuredExerciseItem[] | null>(null)
  const [lastSavedSession, setLastSavedSession] = useState<WorkoutSession | null>(null)

  // Paso 2: Síntesis previa confirmable por el atleta
  const [synthesisState, setSynthesisState] = useState<WorkoutSynthesisState | null>(null)
  const [showAdvancedEditor, setShowAdvancedEditor] = useState(false)

  const [customWeights, setCustomWeights] = useState<Record<string, string>>({})
  const [customReps, setCustomReps] = useState<Record<string, string>>({})
  const [progressiveSets, setProgressiveSets] = useState<Record<string, ProgressiveSetRow[]>>({})
  const [editedProgressiveKeys, setEditedProgressiveKeys] = useState<Record<string, boolean>>({})
  const [cardioPaceOrTime, setCardioPaceOrTime] = useState('')

  // Estado de la clave personal de Gemini del usuario (BYOK)
  const [aiStatus, setAiStatus] = useState<'loading' | 'connected' | 'missing'>('loading')
  const [aiModel, setAiModel] = useState<string | null>(null)
  const [showAiModal, setShowAiModal] = useState(false)

  useEffect(() => {
    if (!user?.id) {
      setAiStatus('missing')
      setAiModel(null)
      return
    }

    let cancelled = false
    ;(async () => {
      const { data, error } = await supabase
        .from('user_ai_settings')
        .select('gemini_api_key, model')
        .eq('user_id', user.id)
        .maybeSingle()

      if (cancelled) return

      if (!error && data?.gemini_api_key?.trim()) {
        setAiStatus('connected')
        setAiModel(data.model || 'gemini-2.5-flash')
      } else {
        setAiStatus('missing')
        setAiModel(null)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [user?.id])

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    setShowCameraModal(false)
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
      }
    }
  }, [])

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
  const effectiveCardioPace =
    cardioPaceOrTime.trim() || synthesisState?.cardio.paceOrTime || cardioSession.detectedPaceOrTime || ''

  useEffect(() => {
    setProgressiveSets((prev) => {
      let changed = false
      const next = { ...prev }

      for (const item of detectedWeights) {
        if (editedProgressiveKeys[item.key]) continue

        if (item.detectedBlocks.length >= 2) {
          const current = next[item.key] ?? []
          const isSame =
            current.length === item.detectedBlocks.length &&
            current.every(
              (row, idx) =>
                Number(row.sets) === item.detectedBlocks[idx].sets &&
                Number(row.reps) === item.detectedBlocks[idx].reps &&
                Number(row.kg) === item.detectedBlocks[idx].kg
            )
          if (!isSame) {
            next[item.key] = item.detectedBlocks.map((b, idx) => ({
              id: `auto-${item.key}-${idx}`,
              sets: String(b.sets),
              reps: String(b.reps),
              kg: String(b.kg),
            }))
            changed = true
          }
        } else if (next[item.key]?.some((r) => r.id.startsWith('auto-'))) {
          delete next[item.key]
          changed = true
        }
      }

      return changed ? next : prev
    })
  }, [detectedWeights, editedProgressiveKeys])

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
      return base ? `${base}\n${spokenChunk}` : spokenChunk
    })
    lastSynthesizedTextRef.current = ''
  })

  const todayIso = getIsoDaysAgo(0)
  const yesterdayIso = getIsoDaysAgo(1)

  function showBanner(msg: string) {
    setToastMsg(msg)
  }

  // SÍNTESIS AUTOMÁTICA CON IA + FALLBACK LOCAL
  const runSynthesis = useCallback(
    async (textToProcess: string, scrollIntoView = false) => {
      const trimmed = textToProcess.trim()
      if (!trimmed) {
        setSynthesisState(null)
        lastSynthesizedTextRef.current = ''
        return
      }

      const seq = ++synthesisSeqRef.current
      lastSynthesizedTextRef.current = trimmed
      setSynthesizing(true)

      if (aiStatus !== 'connected') {
        const localSyn = buildLocalSynthesis(trimmed)
        setSynthesisState(localSyn)
        const missingCount =
          localSyn.exercises.filter((d) => d.needsWeight || d.needsReps).length +
          (localSyn.cardio.needsPaceOrTime ? 1 : 0)
        setShowAdvancedEditor(missingCount > 0)
        setSynthesizing(false)
        if (scrollIntoView) {
          requestAnimationFrame(() => {
            synthesisCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
          })
        }
        return
      }

      try {
        const { data, error } = await supabase.functions.invoke('analyze-workout', {
          body: {
            mode: 'synthesize',
            rawText: trimmed,
            text: trimmed,
          },
        })

        if (seq !== synthesisSeqRef.current) return

        if (!error && data && !data.error && Array.isArray(data.exercises) && data.exercises.length > 0) {
          const drafted: SynthesizedExerciseDraft[] = data.exercises.map(
            (ex: Record<string, unknown>, idx: number) => {
              const key = String(ex.key || `ex_${idx}`)
              const weightKg = typeof ex.weightKg === 'number' ? ex.weightKg : 0
              const totalReps = typeof ex.totalReps === 'number' ? ex.totalReps : 10
              const isBodyweightLoad = Boolean(ex.isBodyweightLoad)
              const needsWeight = Boolean(ex.needsWeight)
              const needsReps = Boolean(ex.needsReps)

              return {
                id: `ai-${key}-${idx}`,
                key,
                name: String(ex.name || key),
                modality: (['W', 'G', 'M', 'R'].includes(String(ex.modality))
                  ? String(ex.modality)
                  : 'W') as 'W' | 'G' | 'M' | 'R',
                sets: typeof ex.sets === 'number' ? ex.sets : 1,
                repsPerSet: typeof ex.repsPerSet === 'number' ? ex.repsPerSet : totalReps,
                totalReps,
                weightKg,
                isBodyweightLoad,
                needsWeight,
                needsReps,
                summary: String(ex.summary || `${totalReps} reps`),
                notes: typeof ex.notes === 'string' ? ex.notes : undefined,
              }
            }
          )

          const cardioObj = (data.cardio || {}) as Record<string, unknown>
          const nextSynthesis: WorkoutSynthesisState = {
            source: 'ai',
            exercises: drafted,
            cardio: {
              hasCardio: Boolean(cardioObj.hasCardio),
              distanceKm: typeof cardioObj.distanceKm === 'number' ? cardioObj.distanceKm : 0,
              paceOrTime: typeof cardioObj.paceOrTime === 'string' ? cardioObj.paceOrTime : '',
              needsPaceOrTime: Boolean(cardioObj.needsPaceOrTime),
            },
          }

          setSynthesisState(nextSynthesis)
          if (nextSynthesis.cardio.paceOrTime) {
            setCardioPaceOrTime((prev) => prev || nextSynthesis.cardio.paceOrTime)
          }
          const missingCount =
            drafted.filter((d) => d.needsWeight || d.needsReps).length +
            (nextSynthesis.cardio.needsPaceOrTime ? 1 : 0)

          setShowAdvancedEditor(missingCount > 0)
        } else {
          if (error || data?.error) {
            console.warn('[synthesize] Fallback local por:', data?.error || error?.message)
          }
          const localSyn = buildLocalSynthesis(trimmed)
          setSynthesisState(localSyn)
          const missingCount =
            localSyn.exercises.filter((d) => d.needsWeight || d.needsReps).length +
            (localSyn.cardio.needsPaceOrTime ? 1 : 0)
          setShowAdvancedEditor(missingCount > 0)
        }

        if (scrollIntoView) {
          requestAnimationFrame(() => {
            synthesisCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
          })
        }
      } catch (err) {
        if (seq !== synthesisSeqRef.current) return
        console.warn('[synthesize] Error de red:', err)
        const localSyn = buildLocalSynthesis(trimmed)
        setSynthesisState(localSyn)
        setShowAdvancedEditor(true)
      } finally {
        if (seq === synthesisSeqRef.current) {
          setSynthesizing(false)
        }
      }
    },
    [aiStatus]
  )

  // Disparo automático:
  // - Al detener el micrófono: síntesis inmediata
  // - Al escribir o pegar texto: síntesis automática tras 1.1s sin teclear
  useEffect(() => {
    const trimmed = rawText.trim()
    if (!trimmed) {
      synthesisSeqRef.current += 1
      setSynthesisState(null)
      lastSynthesizedTextRef.current = ''
      return
    }

    if (isListening || scanningBoard || saving) return
    if (trimmed === lastSynthesizedTextRef.current) return
    if (trimmed.length < 6) return

    const timer = window.setTimeout(() => {
      void runSynthesis(trimmed, false)
    }, 1100)

    return () => window.clearTimeout(timer)
  }, [rawText, isListening, scanningBoard, saving, runSynthesis])

  async function handleOpenBoardCamera() {
    if (isListening) stopListening()

    if (aiStatus !== 'connected') {
      showBanner('🔑 Para leer pizarras con foto necesitas conectar tu clave gratuita de Google Gemini.')
      setShowAiModal(true)
      return
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showBanner('⚠️ Tu navegador no permite acceso directo a la cámara (requiere HTTPS o localhost).')
      return
    }

    try {
      setToastMsg(null)
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })

      streamRef.current = stream
      setShowCameraModal(true)

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.muted = true
          videoRef.current.volume = 0
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(console.error)
        }
      }, 50)
    } catch {
      showBanner('⚠️ No se pudo abrir la cámara. Revisa los permisos del navegador.')
    }
  }

  async function handleCaptureBoardFrame() {
    const video = videoRef.current
    if (!video) return

    const base64 = videoToJpegBase64(video)
    stopCamera()

    if (!base64) {
      showBanner('⚠️ No se pudo capturar la imagen de la cámara.')
      return
    }

    setScanningBoard(true)
    showBanner('📷 Leyendo pizarra con IA...')

    try {
      const { data, error } = await supabase.functions.invoke('analyze-workout', {
        body: {
          mode: 'transcribe-board',
          imageBase64: base64,
          mimeType: 'image/jpeg',
        },
      })

      if (error || data?.error) {
        throw new Error(data?.error || error?.message || 'No se pudo leer la pizarra')
      }

      const transcribed = String(data?.transcribedText || '').trim()
      if (!transcribed) {
        throw new Error('No se detectó texto de entrenamiento en la foto')
      }

      const nextFullText = rawText.trim() ? `${rawText.trim()}\n${transcribed}` : transcribed
      setRawText(nextFullText)
      showBanner('✅ Pizarra transcrita y sintetizada. Confirma y guarda.')
      void runSynthesis(nextFullText, true)
    } catch (err) {
      showBanner(`⚠️ ${err instanceof Error ? err.message : 'Error al procesar la foto de la pizarra'}`)
    } finally {
      setScanningBoard(false)
    }
  }

  function handleUpdateSynthExercise(
    id: string,
    patch: Partial<SynthesizedExerciseDraft>
  ) {
    setSynthesisState((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        exercises: prev.exercises.map((ex) => {
          if (ex.id !== id) return ex
          const updated = { ...ex, ...patch }
          const prefix = updated.isBodyweightLoad && updated.weightKg > 0 ? '+' : ''
          const weightTag =
            updated.weightKg !== 0 ? ` · ${prefix}${updated.weightKg} kg` : ''
          updated.summary = `${updated.totalReps} reps${weightTag}`
          return updated
        }),
      }
    })
  }

  function handleSelectExerciseWeight(rule: DetectedWeightedExercise, value: string) {
    setCustomWeights((prev) => ({ ...prev, [rule.key]: value }))
    const num = parseFloat(value.replace(',', '.'))
    if (!Number.isNaN(num) && synthesisState) {
      setSynthesisState((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          exercises: prev.exercises.map((ex) =>
            ex.key === rule.key
              ? {
                  ...ex,
                  weightKg: num,
                  needsWeight: false,
                  summary: `${ex.totalReps} reps${num !== 0 ? ` · ${num > 0 && ex.isBodyweightLoad ? '+' : ''}${num} kg` : ''}`,
                }
              : ex
          ),
        }
      })
    }
  }

  function handleSelectExerciseReps(exKey: string, value: string) {
    setCustomReps((prev) => ({ ...prev, [exKey]: value }))
    const num = parseInt(value, 10)
    if (!Number.isNaN(num) && num > 0 && synthesisState) {
      setSynthesisState((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          exercises: prev.exercises.map((ex) =>
            ex.key === exKey
              ? {
                  ...ex,
                  totalReps: num,
                  needsReps: false,
                  summary: `${num} reps${ex.weightKg !== 0 ? ` · ${ex.weightKg > 0 && ex.isBodyweightLoad ? '+' : ''}${ex.weightKg} kg` : ''}`,
                }
              : ex
          ),
        }
      })
    }
  }

  function handleAddProgressiveBlock(exKey: string) {
    setEditedProgressiveKeys((prev) => ({ ...prev, [exKey]: true }))
    setProgressiveSets((prev) => {
      const current = prev[exKey] ?? []
      const lastRow = current[current.length - 1]
      const nextRow: ProgressiveSetRow = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sets: '1',
        reps: lastRow?.reps || '5',
        kg: lastRow?.kg ? String(Number(lastRow.kg) + 5) : '10',
      }
      return { ...prev, [exKey]: [...current, nextRow] }
    })
  }

  function handleUpdateProgressiveBlock(
    exKey: string,
    rowId: string,
    field: 'sets' | 'reps' | 'kg',
    val: string
  ) {
    setEditedProgressiveKeys((prev) => ({ ...prev, [exKey]: true }))
    setProgressiveSets((prev) => ({
      ...prev,
      [exKey]: (prev[exKey] ?? []).map((r) => (r.id === rowId ? { ...r, [field]: val } : r)),
    }))
  }

  function handleRemoveProgressiveBlock(exKey: string, rowId: string) {
    setEditedProgressiveKeys((prev) => ({ ...prev, [exKey]: true }))
    setProgressiveSets((prev) => ({
      ...prev,
      [exKey]: (prev[exKey] ?? []).filter((r) => r.id !== rowId),
    }))
  }

  function buildEnrichedWorkoutData(baseText: string) {
    let enrichedText = baseText.trim()
    const finalWeights: Record<string, number> = extractWeightsFromText(enrichedText, weightedRules)
    const finalRepsMap: Record<string, number> = {}
    let progressiveTonnage = 0
    const structuredNow = parseStructuredExercises(enrichedText)

    // Volcamos primero los datos confirmados en la síntesis previa
    if (synthesisState) {
      const extraLines: string[] = []
      for (const synEx of synthesisState.exercises) {
        if (synEx.totalReps > 0) {
          finalRepsMap[synEx.key] = synEx.totalReps
        }
        if (synEx.weightKg !== 0) {
          finalWeights[synEx.key] = synEx.weightKg
          if (synEx.weightKg > 0 && synEx.totalReps > 0) {
            progressiveTonnage += synEx.totalReps * synEx.weightKg
          }
        }
        const weightDesc =
          synEx.weightKg < 0
            ? `con goma de ${Math.abs(synEx.weightKg)} kg`
            : synEx.weightKg > 0
              ? `con ${synEx.weightKg} kg`
              : ''
        extraLines.push(`${synEx.name}: ${synEx.totalReps} reps ${weightDesc}`.trim())
      }
      if (extraLines.length > 0) {
        enrichedText = `${enrichedText}\n[Confirmado: ${extraLines.join(' | ')}]`
      }
    }

    for (const item of detectedWeights) {
      const structForItem = structuredNow.find((s) => s.key === item.key)
      const overrideRepsVal = customReps[item.key]?.trim()
      const parsedOverrideReps = overrideRepsVal ? parseInt(overrideRepsVal, 10) : NaN
      const repsForItem =
        !Number.isNaN(parsedOverrideReps) && parsedOverrideReps > 0
          ? parsedOverrideReps
          : finalRepsMap[item.key] ||
            (structForItem && structForItem.totalReps > 0 ? structForItem.totalReps : 15)

      finalRepsMap[item.key] = repsForItem

      const blocks = (progressiveSets[item.key] ?? []).filter(
        (b) => Number(b.sets) > 0 && Number(b.reps) > 0
      )

      if (blocks.length > 0) {
        let maxBlockKg = 0
        let minNegKg = 0
        let totalBlockReps = 0
        let blockTonnage = 0
        for (const b of blocks) {
          const s = Math.max(1, Math.round(Number(b.sets)))
          const r = Math.max(1, Math.round(Number(b.reps)))
          const k = Number(b.kg) || 0
          totalBlockReps += s * r
          if (k > 0) {
            blockTonnage += s * r * k
            if (k > maxBlockKg) maxBlockKg = k
          } else if (k < 0 && (minNegKg === 0 || k > minNegKg)) {
            minNegKg = k
          }
        }
        if (blockTonnage > 0) {
          progressiveTonnage = Math.max(progressiveTonnage, blockTonnage)
        }
        if (totalBlockReps > 0) {
          finalRepsMap[item.key] = totalBlockReps
        }
        if (maxBlockKg > 0) {
          finalWeights[item.key] = maxBlockKg
        } else if (minNegKg < 0) {
          finalWeights[item.key] = minNegKg
        } else {
          delete finalWeights[item.key]
        }

        if (editedProgressiveKeys[item.key]) {
          const cleanName = item.label.replace(/\s*\([^)]*\)/g, '').trim()
          const expandedChain: string[] = []
          const expandedKgs: string[] = []
          const hasAnyBand = blocks.some((b) => (Number(b.kg) || 0) < 0)
          for (const b of blocks) {
            const s = Math.max(1, Math.round(Number(b.sets)))
            const r = Math.max(1, Math.round(Number(b.reps)))
            const k = Math.abs(Number(b.kg) || 0)
            for (let i = 0; i < s; i++) {
              expandedChain.push(String(r))
              expandedKgs.push(`${k} kg`)
            }
          }
          const bandHint = hasAnyBand ? ' con goma' : ''
          const replacementLine = `${cleanName}${bandHint} ${expandedChain.length} series con ${expandedKgs.join(', ')} (${expandedChain.join('x')})`
          const lines = enrichedText.split(/\r?\n/)
          const lineIdx = lines.findIndex((l) => item.pattern.test(normalizeSpanishNumbers(l)))
          if (lineIdx !== -1) {
            lines[lineIdx] = replacementLine
            enrichedText = lines.join('\n')
          } else {
            enrichedText = `${enrichedText}\n${replacementLine}`
          }
        }
        continue
      }

      const rawVal = customWeights[item.key]?.trim()
      const numVal = rawVal ? parseFloat(rawVal.replace(',', '.')) : NaN

      if (!Number.isNaN(numVal)) {
        if (numVal === 0) {
          delete finalWeights[item.key]
        } else {
          finalWeights[item.key] = numVal
          if (numVal > 0 && progressiveTonnage === 0) {
            progressiveTonnage += repsForItem * numVal
          }
        }
      }
    }

    const paceToApply = cardioPaceOrTime.trim() || synthesisState?.cardio.paceOrTime.trim() || ''
    if ((cardioSession.detected || synthesisState?.cardio.hasCardio) && paceToApply) {
      const isPaceFormat = /\/km|el\s*km|por\s*km/i.test(paceToApply)
      enrichedText = `${enrichedText} (${isPaceFormat ? `ritmo medio ${paceToApply}` : `en ${paceToApply}`})`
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

    return { enrichedText, finalWeights, finalRepsMap, newMaxRecords, progressiveTonnage }
  }

  // CONFIRMAR SÍNTESIS Y GUARDAR DEFINITIVAMENTE
  async function handleAnalyzeAndSave() {
    if (isListening) stopListening()

    const trimmed = rawText.trim()
    if (!trimmed) {
      showBanner('⚠️ Escribe, dicta o fotografía la pizarra del entrenamiento de hoy.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (!user) {
      showBanner('⚠️ No se detectó sesión de usuario activa.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    setSaving(true)
    setLastAiExercises(null)

    const selectedEffortObj = effortLevel
      ? EFFORT_OPTIONS.find((opt) => opt.id === effortLevel) ?? null
      : null

    try {
      const { enrichedText, finalWeights, finalRepsMap, newMaxRecords, progressiveTonnage } =
        buildEnrichedWorkoutData(trimmed)

      const matched = parseWorkoutText(enrichedText)
      let metrics: ReturnType<typeof computeWorkoutMetrics> | undefined
      let aiFallbackNotice: string | null = null
      let aiFeedbackText: string | null = null
      let aiParsedExercises: StructuredExerciseItem[] | null = null
      let mergedWeights = { ...finalWeights }
      let mergedRepsMap = { ...finalRepsMap }

      const structuredSummary = synthesisState
        ? synthesisState.exercises.map((s) => `${s.name}: ${s.summary}`).join(' | ')
        : parseStructuredExercises(enrichedText)
            .map((s) => `${s.name}: ${s.summary}`)
            .join(' | ')

      const recentContext = myWorkouts
        .slice(0, 3)
        .map((w) => `${w.date}: ${w.rawText.replace(/\s+/g, ' ').slice(0, 90)}`)
        .join(' ; ')

      const localMetrics = computeWorkoutMetrics({
        rawText: enrichedText,
        date: date || todayIso,
        exercises: matched,
        weights: finalWeights,
        repsMap: finalRepsMap,
        profile,
        overrideTonnage: progressiveTonnage > 0 ? progressiveTonnage : undefined,
      })

      if (aiStatus === 'connected') {
        try {
          const { data: aiData, error: aiError } = await supabase.functions.invoke('analyze-workout', {
            body: {
              rawText: enrichedText,
              text: enrichedText,
              structuredSummary,
              recentWorkouts: recentContext,
              weights: finalWeights,
              tonnage: localMetrics.tonnage,
              kcal: localMetrics.kcal,
              modalities: localMetrics.modalities,
              muscles: localMetrics.muscles,
              runningData: localMetrics.runningData,
              weightKg: profile?.weightKg ?? 75,
              profile,
              effortLevel: selectedEffortObj?.id ?? null,
              effortLabel: selectedEffortObj?.label ?? null,
              rpe: selectedEffortObj?.rpe ?? null,
            },
          })

          if (!aiError && aiData && !aiData.error) {
            aiFeedbackText =
              typeof aiData.feedback === 'string'
                ? aiData.feedback
                : typeof aiData.coachFeedback === 'string'
                  ? aiData.coachFeedback
                  : typeof aiData.advice === 'string'
                    ? aiData.advice
                    : typeof aiData.summary === 'string'
                      ? aiData.summary
                      : null

            if (Array.isArray(aiData.exercises) && aiData.exercises.length > 0) {
              aiParsedExercises = aiData.exercises
            }

            if (aiData.weights && typeof aiData.weights === 'object') {
              mergedWeights = { ...aiData.weights, ...mergedWeights }
            }

            if (aiData.repsMap && typeof aiData.repsMap === 'object') {
              mergedRepsMap = { ...aiData.repsMap, ...mergedRepsMap }
            }

            if (typeof aiData.kcal === 'number') {
              const aiTonnage = typeof aiData.tonnage === 'number' ? aiData.tonnage : 0
              const bestTonnage = Math.max(progressiveTonnage, localMetrics.tonnage || 0, aiTonnage)
              const bestKcal = Math.max(aiData.kcal, localMetrics.kcal)

              metrics = {
                ...localMetrics,
                kcal: bestKcal,
                tonnage: bestTonnage,
                burgers: +(bestKcal / 500).toFixed(2),
                beers: +(bestKcal / 150).toFixed(2),
                muscles: Object.keys(aiData.muscles || {}).length > 0 ? aiData.muscles : localMetrics.muscles,
                weights: mergedWeights,
                repsMap: mergedRepsMap,
              }
            } else {
              metrics = {
                ...localMetrics,
                weights: mergedWeights,
                repsMap: mergedRepsMap,
              }
            }
          } else {
            const rawErr = String(aiData?.error || aiError?.message || 'Sin respuesta')
            console.error('[analyze-workout] Fallback local por:', rawErr)
            const isOverloaded = /high demand|overloaded|429|503|quota/i.test(rawErr)
            aiFallbackNotice = isOverloaded
              ? 'ℹ️ IA saturada: calculado con el motor local.'
              : `ℹ️ IA falló (${rawErr.slice(0, 70)}): motor local.`
            metrics = localMetrics
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Error de red'
          console.error('[analyze-workout] Excepción:', err)
          aiFallbackNotice = `ℹ️ Sin conexión con IA (${msg.slice(0, 50)}): motor local.`
          metrics = localMetrics
        }
      } else {
        metrics = localMetrics
        aiFallbackNotice = '⚙️ Calculado con motor local (conecta tu IA para feedback avanzado).'
      }

      if (metrics && (metrics.tonnage || 0) <= 0) {
        const estimatedTon = Object.entries(mergedWeights)
          .filter(([, kg]) => kg > 0)
          .reduce((sum, [key, kg]) => sum + kg * (metrics?.repsMap?.[key] || 15), 0)
        if (estimatedTon > 0) {
          metrics = { ...metrics, tonnage: Math.round(estimatedTon) }
        }
      }

      // Guardamos en BD el texto original limpio del usuario
      const metricsToSave = {
        ...metrics,
        rawText: trimmed,
      }

      const saved = await addWorkout(user.id, profile?.fullName || 'Atleta', metricsToSave)

      const effortToStore: StoredEffortData | null = selectedEffortObj
        ? { effortLevel: selectedEffortObj.id, rpe: selectedEffortObj.rpe }
        : null

      if (effortToStore) {
        saveStoredEffort(saved.id, effortToStore)
      }

      const savedWithEffort: WorkoutSession = {
        ...saved,
        effortLevel: effortToStore?.effortLevel ?? null,
        rpe: effortToStore?.rpe ?? null,
      }

      const coachAdvice = buildCoachFeedback(
        savedWithEffort,
        aiFeedbackText,
        effortToStore,
        !aiFeedbackText
      )
      saveStoredAiFeedback(saved.id, coachAdvice)

      const confirmedStructured: StructuredExerciseItem[] | null =
        aiParsedExercises && aiParsedExercises.length > 0
          ? aiParsedExercises
          : synthesisState
            ? synthesisState.exercises.map((s) => ({
                key: s.key,
                name: s.name,
                modality: s.modality,
                summary: s.summary,
                totalReps: s.totalReps,
                maxWeightKg: s.weightKg,
                tonnageKg: s.weightKg > 0 ? Math.round(s.totalReps * s.weightKg) : 0,
                isBodyweightLoad: s.isBodyweightLoad,
              }))
            : null

      if (confirmedStructured && confirmedStructured.length > 0) {
        saveStoredAiExercises(saved.id, confirmedStructured)
        setLastAiExercises(confirmedStructured)
      }

      setLastSavedSession(savedWithEffort)

      let syncedCatalogRms: string[] = []
      let syncedRunningPrs: string[] = []
      try {
        const positiveWeightsOnly = Object.fromEntries(
          Object.entries(mergedWeights).filter(([, kg]) => kg > 0)
        )
        syncedCatalogRms = await syncWeightsToRms(user.id, enrichedText, positiveWeightsOnly)
        syncedRunningPrs = await syncRunningPrs(user.id, saved.runningData)
      } catch (rmErr) {
        console.warn('No se pudieron actualizar RMs/PRs en catálogo:', rmErr)
      }

      const newPrs = detectNewPersonalRecords(saved, myWorkouts)

      if (
        newPrs.length > 0 ||
        newMaxRecords.length > 0 ||
        syncedCatalogRms.length > 0 ||
        syncedRunningPrs.length > 0
      ) {
        launchCelebrationConfetti()
      }

      const extras: string[] = []
      if (syncedRunningPrs.length > 0) extras.push(`🏃 ${syncedRunningPrs.join(' · ')}`)
      if (syncedCatalogRms.length > 0) extras.push(`📚 ${syncedCatalogRms.join(' · ')}`)
      else if (newMaxRecords.length > 0) extras.push(`💪 ${newMaxRecords.join(' · ')}`)
      if (newPrs.length > 0) extras.push(`🏆 ${newPrs.join(' · ')}`)

      synthesisSeqRef.current += 1
      lastSynthesizedTextRef.current = ''
      setRawText('')
      setSynthesisState(null)
      setShowAdvancedEditor(false)
      setCustomWeights({})
      setCustomReps({})
      setProgressiveSets({})
      setEditedProgressiveKeys({})
      setCardioPaceOrTime('')
      setEffortLevel('exigente')

      const compactBanner = [
        `✅ Guardado: ${saved.kcal} kcal` +
          (saved.runningData ? ` · ${saved.runningData.distanceKm} km (${saved.runningData.paceFormatted})` : '') +
          (saved.tonnage > 0 ? ` · ${saved.tonnage.toLocaleString('es-ES')} kg` : '') +
          (selectedEffortObj ? ` · ${selectedEffortObj.emoji} ${selectedEffortObj.label}` : ''),
        ...extras,
        aiFallbackNotice,
      ]
        .filter(Boolean)
        .join(' · ')

      showBanner(compactBanner)

      requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' })
        toastBannerRef.current?.focus({ preventScroll: true })
      })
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
        setLastAiExercises(null)
      }
      showBanner('🗑️ Entrenamiento eliminado')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      showBanner(`⚠️ ${err instanceof Error ? err.message : 'No se pudo borrar'}`)
    }
  }

  const displayedWorkout = selectedWorkout ?? lastSavedSession

  const displayedEffortOption = useMemo(() => {
    if (!displayedWorkout) return null
    const stored =
      displayedWorkout.effortLevel
        ? { effortLevel: displayedWorkout.effortLevel, rpe: displayedWorkout.rpe ?? 7.5 }
        : getStoredEffort(displayedWorkout.id)
    if (!stored) return null
    return EFFORT_OPTIONS.find((opt) => opt.id === stored.effortLevel) ?? null
  }, [displayedWorkout])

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
        null,
        displayedEffortOption
          ? { effortLevel: displayedEffortOption.id, rpe: displayedEffortOption.rpe }
          : null
      )
    : null

  const structuredExercises = useMemo(() => {
    if (!displayedWorkout) return []
    const aiSaved =
      displayedWorkout.id === lastSavedSession?.id && lastAiExercises
        ? lastAiExercises
        : getStoredAiExercises(displayedWorkout.id)
    if (aiSaved && aiSaved.length > 0) {
      return aiSaved
    }

    const base = parseStructuredExercises(displayedWorkout.rawText)
    const savedWeights = (displayedWorkout.weights ?? {}) as Record<string, number>
    return base.map((item) => {
      const savedKg = savedWeights[item.key]
      if (savedKg && savedKg !== 0 && item.maxWeightKg === 0) {
        const prefix = item.isBodyweightLoad && savedKg > 0 ? '+' : ''
        return {
          ...item,
          maxWeightKg: savedKg,
          summary: `${item.summary} · ${prefix}${savedKg} kg`,
        }
      }
      return item
    })
  }, [displayedWorkout, lastSavedSession?.id, lastAiExercises])

  return (
    <div>
      {toastMsg && (
        <div
          ref={toastBannerRef}
          tabIndex={-1}
          role="status"
          aria-live="polite"
          style={{
            marginBottom: 14,
            padding: '10px 14px',
            borderRadius: 12,
            background: 'var(--surface-2)',
            border: '1.5px solid var(--accent)',
            fontWeight: 700,
            fontSize: '0.86rem',
            lineHeight: 1.4,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            outline: 'none',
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

      {/* MODAL DE CÁMARA EN DIRECTO PARA FOTOGRAFIAR LA PIZARRA */}
      {showCameraModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(2, 6, 23, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              background: 'var(--surface)',
              borderRadius: 18,
              maxWidth: 520,
              width: '100%',
              overflow: 'hidden',
              border: '1px solid var(--border)',
              boxShadow: '0 20px 45px rgba(0,0,0,0.45)',
            }}
          >
            <div
              style={{
                padding: '12px 16px',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ fontSize: '0.92rem', fontWeight: 800 }}>
                📷 Encuadra la pizarra del box
              </span>
              <button
                type="button"
                onClick={stopCamera}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--muted)',
                  fontSize: '1.1rem',
                  fontWeight: 900,
                  cursor: 'pointer',
                  padding: '2px 6px',
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                background: '#000',
                position: 'relative',
                aspectRatio: '16 / 10',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <video
                ref={videoRef}
                playsInline
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 14,
                  border: '2px dashed rgba(52, 211, 153, 0.8)',
                  borderRadius: 12,
                  pointerEvents: 'none',
                }}
              />
            </div>

            <div
              style={{
                padding: '8px 14px',
                background: 'rgba(245, 158, 11, 0.12)',
                color: '#b45309',
                fontSize: '0.75rem',
                fontWeight: 600,
                borderTop: '1px solid rgba(245, 158, 11, 0.25)',
              }}
            >
              💡 Evita reflejos directos en la pizarra y procura que los ejercicios y pesos se vean nítidos.
            </div>

            <div
              style={{
                padding: 14,
                display: 'flex',
                gap: 10,
                background: 'var(--surface-2)',
              }}
            >
              <button
                type="button"
                onClick={stopCamera}
                style={{
                  flex: 1,
                  padding: '10px 14px',
                  borderRadius: 12,
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleCaptureBoardFrame}
                style={{
                  flex: 1.4,
                  padding: '10px 14px',
                  borderRadius: 12,
                  border: 'none',
                  background: '#2563eb',
                  color: '#fff',
                  fontSize: '0.86rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                📸 Capturar y leer
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid-2">
        {/* COLUMNA IZQUIERDA: ENTRADA + SÍNTESIS AUTOMÁTICA Y CONFIRMACIÓN OK */}
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 12,
            }}
          >
            <h2 style={{ margin: 0 }}>🏋️ Nuevo Entrenamiento</h2>

            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              title={
                aiStatus === 'connected'
                  ? `Usando tu clave personal de Google Gemini${aiModel ? ` (${aiModel})` : ''}`
                  : 'Pulsa para conectar tu clave gratuita de Google Gemini'
              }
              style={{
                border:
                  aiStatus === 'connected'
                    ? '1px solid rgba(34, 197, 94, 0.4)'
                    : '1px solid rgba(245, 158, 11, 0.5)',
                background:
                  aiStatus === 'connected'
                    ? 'rgba(34, 197, 94, 0.14)'
                    : aiStatus === 'missing'
                      ? 'rgba(245, 158, 11, 0.16)'
                      : 'var(--surface-2)',
                color:
                  aiStatus === 'connected'
                    ? '#15803d'
                    : aiStatus === 'missing'
                      ? '#b45309'
                      : 'var(--muted)',
                fontSize: '0.76rem',
                fontWeight: 800,
                padding: '6px 12px',
                borderRadius: 99,
                cursor: 'pointer',
              }}
            >
              {aiStatus === 'connected' && '🟢 Tu IA conectada'}
              {aiStatus === 'missing' && '🟠 Conectar mi IA (gratis)'}
              {aiStatus === 'loading' && '⏳ Comprobando IA...'}
            </button>
          </div>

          {aiStatus === 'missing' && (
            <div
              style={{
                marginBottom: 14,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'rgba(245, 158, 11, 0.10)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                fontSize: '0.8rem',
                color: 'var(--text)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span>
                ℹ️ Estás usando el <strong>motor local</strong>. Conecta tu clave gratuita de Google para activar la síntesis IA, foto de pizarra y feedback avanzado.
              </span>
              <button
                type="button"
                onClick={() => setShowAiModal(true)}
                style={{
                  background: '#b45309',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '5px 10px',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Conectar ahora →
              </button>
            </div>
          )}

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

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 6,
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <label style={{ marginBottom: 0 }}>Dicta, escribe o fotografía la pizarra</label>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleOpenBoardCamera}
                disabled={scanningBoard || isListening}
                style={{
                  background: 'rgba(59,130,246,0.12)',
                  border: '1px solid rgba(59,130,246,0.45)',
                  color: '#2563eb',
                  padding: '6px 12px',
                  borderRadius: 99,
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  cursor: scanningBoard ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {scanningBoard ? '⏳ Leyendo...' : '📷 Foto pizarra'}
              </button>
              <button
                type="button"
                onClick={toggleListening}
                disabled={scanningBoard}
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
              💡 Puedes usar el dictado del teclado (<kbd>Win + H</kbd> en Windows o <kbd>Fn</kbd> x2 en Mac) directamente en el cuadro de texto.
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
              🔴 Escuchando... {interimText ? `"${interimText}"` : 'Habla con total naturalidad, la IA sintetizará series, pesos y repeticiones al terminar.'}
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
            rows={5}
            placeholder="Dicta, escribe o fotografía la pizarra del box (ej: 4 rondas: 10 dominadas + 10 fondos + 10 flexiones, Bar Muscle-Up con goma 3 series de 3 con 35 kg, 35 kg y 25 kg)..."
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value)
            }}
          />

          {/* SELECTOR RÁPIDO DE SENSACIÓN / ESFUERZO PERCIBIDO (RPE) */}
          <div style={{ marginTop: 6, marginBottom: 14 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 6,
                gap: 6,
              }}
            >
              <label style={{ marginBottom: 0 }}>Sensación / Esfuerzo percibido</label>
              {effortLevel && (
                <span style={{ fontSize: '0.74rem', color: 'var(--muted)', fontWeight: 700 }}>
                  {EFFORT_OPTIONS.find((o) => o.id === effortLevel)?.hint}
                </span>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {EFFORT_OPTIONS.map((opt) => {
                const isSelected = effortLevel === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEffortLevel(isSelected ? null : opt.id)}
                    style={{
                      padding: '8px 6px',
                      borderRadius: 10,
                      border: isSelected ? `1.5px solid ${opt.activeColor}` : '1px solid var(--border)',
                      background: isSelected ? `${opt.activeColor}18` : 'var(--surface-2)',
                      color: isSelected ? opt.activeColor : 'var(--text)',
                      fontWeight: 800,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 2,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <span style={{ fontSize: '1rem', lineHeight: 1.1 }}>{opt.emoji}</span>
                    <span>{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* INDICADOR DE SÍNTESIS AUTOMÁTICA EN CURSO */}
          {synthesizing && !synthesisState && (
            <div
              style={{
                marginTop: 8,
                padding: '12px 14px',
                borderRadius: 12,
                background: 'var(--surface-2)',
                border: '1px dashed var(--accent)',
                fontSize: '0.84rem',
                fontWeight: 700,
                color: 'var(--accent)',
                textAlign: 'center',
              }}
            >
              🔍 Sintetizando entrenamiento automáticamente...
            </div>
          )}

          {/* TARJETA DE SÍNTESIS PREVIA AUTOMÁTICA */}
          {synthesisState && (
            <div
              ref={synthesisCardRef}
              style={{
                marginTop: 8,
                padding: '14px',
                borderRadius: 14,
                background: 'var(--surface-2)',
                border: '1.5px solid var(--accent)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 10,
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontWeight: 900, fontSize: '0.88rem', color: 'var(--accent)' }}>
                  {synthesizing ? '⏳ Actualizando síntesis...' : '📋 Síntesis automática · Confirma y guarda'}
                </span>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 99,
                    background:
                      synthesisState.source === 'ai'
                        ? 'rgba(139, 92, 246, 0.15)'
                        : 'rgba(100, 116, 139, 0.15)',
                    color: synthesisState.source === 'ai' ? '#7c3aed' : 'var(--muted)',
                  }}
                >
                  {synthesisState.source === 'ai' ? '✨ IA' : '⚙️ Local'}
                </span>
              </div>

              {synthesisState.exercises.length === 0 && !synthesisState.cardio.hasCardio ? (
                <div style={{ fontSize: '0.83rem', color: 'var(--muted)', marginBottom: 10 }}>
                  No se identificaron ejercicios concretos, pero puedes guardar la sesión igualmente como trabajo metabólico.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                  {synthesisState.exercises.map((ex) => {
                    const needsAttention = ex.needsWeight || ex.needsReps
                    return (
                      <div
                        key={ex.id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          background: needsAttention
                            ? 'rgba(249, 115, 22, 0.10)'
                            : 'var(--surface)',
                          border: needsAttention
                            ? '1.5px solid #f97316'
                            : '1px solid rgba(34, 197, 94, 0.4)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span style={{ fontWeight: 800, fontSize: '0.85rem' }}>
                            {needsAttention ? '⚠️' : '✅'} {ex.name}
                          </span>
                          <span
                            style={{
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              color: needsAttention ? '#ea580c' : '#15803d',
                            }}
                          >
                            {ex.summary}
                          </span>
                        </div>

                        {ex.notes && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 3 }}>
                            {ex.notes}
                          </div>
                        )}

                        {needsAttention && (
                          <div
                            style={{
                              display: 'flex',
                              gap: 10,
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              marginTop: 8,
                              paddingTop: 8,
                              borderTop: '1px dashed rgba(249, 115, 22, 0.35)',
                            }}
                          >
                            {ex.needsReps && (
                              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 0, fontSize: '0.78rem', fontWeight: 800 }}>
                                <span>Reps totales:</span>
                                <input
                                  type="number"
                                  min="1"
                                  value={ex.totalReps || ''}
                                  onChange={(e) =>
                                    handleUpdateSynthExercise(ex.id, {
                                      totalReps: Math.max(1, parseInt(e.target.value, 10) || 0),
                                      needsReps: false,
                                    })
                                  }
                                  style={{ width: 72, marginBottom: 0, padding: '4px 8px', fontSize: '0.82rem' }}
                                />
                              </label>
                            )}
                            {ex.needsWeight && (
                              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 0, fontSize: '0.78rem', fontWeight: 800 }}>
                                <span>Peso (kg):</span>
                                <input
                                  type="number"
                                  step="0.5"
                                  placeholder="kg"
                                  value={ex.weightKg || ''}
                                  onChange={(e) =>
                                    handleUpdateSynthExercise(ex.id, {
                                      weightKg: parseFloat(e.target.value.replace(',', '.')) || 0,
                                      needsWeight: false,
                                    })
                                  }
                                  style={{ width: 78, marginBottom: 0, padding: '4px 8px', fontSize: '0.82rem' }}
                                />
                              </label>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}

                  {synthesisState.cardio.hasCardio && (
                    <div
                      style={{
                        padding: '10px 12px',
                        borderRadius: 10,
                        background: 'var(--surface)',
                        border: '1px solid rgba(59, 130, 246, 0.4)',
                      }}
                    >
                      <div style={{ fontSize: '0.82rem', fontWeight: 800, marginBottom: 6 }}>
                        🏃 Carrera ({synthesisState.cardio.distanceKm > 0 ? `${synthesisState.cardio.distanceKm} km` : 'distancia detectada'})
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                        {PACE_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCardioPaceOrTime(preset)}
                            style={{
                              padding: '3px 8px',
                              borderRadius: 7,
                              fontSize: '0.74rem',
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
                        placeholder="Tiempo total (ej: 22:30) o ritmo (ej: 4:30/km)"
                        value={cardioPaceOrTime || synthesisState.cardio.paceOrTime}
                        onChange={(e) => setCardioPaceOrTime(e.target.value)}
                        style={{ marginBottom: 0, fontSize: '0.82rem' }}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* EDICIÓN DETALLADA OPCIONAL DE SERIES PROGRESIVAS / KILOS */}
              {detectedWeights.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedEditor((v) => !v)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--muted)',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      padding: '2px 0',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <span>{showAdvancedEditor ? '▾' : '▸'}</span>
                    <span>⚙️ Editar series progresivas, goma o kilos manualmente</span>
                  </button>

                  {showAdvancedEditor && (
                    <div
                      style={{
                        marginTop: 8,
                        padding: '10px 12px',
                        borderRadius: 10,
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {detectedWeights.map((rule) => {
                        const hasCustomOverride = Object.prototype.hasOwnProperty.call(customWeights, rule.key)
                        const currentVal = hasCustomOverride
                          ? customWeights[rule.key]
                          : rule.detectedKg !== null
                            ? String(rule.detectedKg)
                            : ''
                        const hasRepsOverride = Object.prototype.hasOwnProperty.call(customReps, rule.key)
                        const currentRepsVal = hasRepsOverride
                          ? customReps[rule.key]
                          : rule.detectedReps !== null
                            ? String(rule.detectedReps)
                            : ''
                        const effectiveKg = currentVal !== '' ? parseFloat(currentVal) : null
                        const blocks = progressiveSets[rule.key] ?? []
                        const livePreviewText = buildLiveExercisePreview(
                          rule,
                          blocks,
                          hasCustomOverride ? customWeights[rule.key] : undefined,
                          hasRepsOverride ? customReps[rule.key] : undefined
                        )

                        return (
                          <div
                            key={rule.key}
                            style={{
                              marginTop: 8,
                              paddingTop: 8,
                              borderTop: '1px solid var(--border)',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 6,
                                marginBottom: 6,
                              }}
                            >
                              <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                                🏋️ {rule.label}
                              </span>
                              <span
                                style={{
                                  fontSize: '0.72rem',
                                  fontWeight: 800,
                                  padding: '2px 7px',
                                  borderRadius: 6,
                                  background: 'rgba(34, 197, 94, 0.14)',
                                  color: '#15803d',
                                }}
                              >
                                {livePreviewText}
                              </span>
                            </div>

                            {blocks.length === 0 ? (
                              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                                {rule.quickKg.map((kg) => {
                                  const active = effectiveKg === kg
                                  const isBandBtn = Boolean(rule.isBodyweightLoad && kg < 0)
                                  return (
                                    <button
                                      key={kg}
                                      type="button"
                                      onClick={() => handleSelectExerciseWeight(rule, String(kg))}
                                      style={{
                                        padding: '3px 8px',
                                        borderRadius: 7,
                                        fontSize: '0.74rem',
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
                                      {formatSignedKg(kg, rule.isBodyweightLoad)}
                                    </button>
                                  )
                                })}
                                <input
                                  type="number"
                                  step="0.5"
                                  placeholder="kg"
                                  value={currentVal}
                                  onChange={(e) => handleSelectExerciseWeight(rule, e.target.value)}
                                  style={{ width: 68, marginBottom: 0, padding: '4px 6px', fontSize: '0.8rem' }}
                                />
                                <input
                                  type="number"
                                  min="1"
                                  placeholder="reps"
                                  value={currentRepsVal}
                                  onChange={(e) => handleSelectExerciseReps(rule.key, e.target.value)}
                                  style={{ width: 64, marginBottom: 0, padding: '4px 6px', fontSize: '0.8rem' }}
                                />
                              </div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                                {blocks.map((b) => (
                                  <div key={b.id} style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
                                    <input
                                      type="number"
                                      min="1"
                                      value={b.sets}
                                      onChange={(e) => handleUpdateProgressiveBlock(rule.key, b.id, 'sets', e.target.value)}
                                      style={{ width: 52, marginBottom: 0, padding: '4px 6px', fontSize: '0.8rem' }}
                                    />
                                    <span style={{ fontSize: '0.76rem', fontWeight: 700 }}>×</span>
                                    <input
                                      type="number"
                                      min="1"
                                      value={b.reps}
                                      onChange={(e) => handleUpdateProgressiveBlock(rule.key, b.id, 'reps', e.target.value)}
                                      style={{ width: 52, marginBottom: 0, padding: '4px 6px', fontSize: '0.8rem' }}
                                    />
                                    <span style={{ fontSize: '0.76rem', fontWeight: 700 }}>reps ·</span>
                                    <input
                                      type="number"
                                      step="0.5"
                                      value={b.kg}
                                      onChange={(e) => handleUpdateProgressiveBlock(rule.key, b.id, 'kg', e.target.value)}
                                      style={{ width: 66, marginBottom: 0, padding: '4px 6px', fontSize: '0.8rem' }}
                                    />
                                    <span style={{ fontSize: '0.76rem', fontWeight: 700 }}>kg</span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveProgressiveBlock(rule.key, b.id)}
                                      style={{
                                        background: 'none',
                                        border: 'none',
                                        color: '#ef4444',
                                        fontWeight: 900,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => handleAddProgressiveBlock(rule.key)}
                              style={{
                                marginTop: 5,
                                background: 'none',
                                border: '1px dashed var(--accent)',
                                color: 'var(--accent)',
                                padding: '3px 8px',
                                borderRadius: 7,
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              + Bloque progresivo
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => void runSynthesis(rawText, false)}
                  disabled={synthesizing || saving}
                  style={{
                    flex: 1,
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--text)',
                    fontWeight: 800,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  🔄 Re-sintetizar
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleAnalyzeAndSave}
                  disabled={saving || synthesizing}
                  style={{ flex: 2 }}
                >
                  {saving ? '⚡ Calculando y guardando...' : '✅ Todo OK · Calcular y Guardar'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* COLUMNA DERECHA: RESUMEN JERARQUIZADO */}
        <div
          className="card"
          style={{
            border: displayedWorkout ? '1px solid rgba(249, 115, 22, 0.45)' : undefined,
          }}
        >
          <h2 style={{ marginBottom: 14 }}>🔥 Resumen de la Sesión</h2>

          {!displayedWorkout ? (
            <div style={{ color: 'var(--muted)', padding: '36px 12px', textAlign: 'center', fontSize: '0.9rem' }}>
              Dicta, escribe o fotografía la pizarra del box: la síntesis aparecerá automáticamente para que verifiques los ejercicios y calcules calorías ({profile?.weightKg ?? 75} kg), tonelaje y mapa muscular.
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

              const runData = displayedWorkout.runningData

              return (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      marginBottom: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.86rem', color: 'var(--accent)', fontWeight: 800 }}>
                        📅 {displayedWorkout.date}
                      </span>
                      {displayedEffortOption && (
                        <span
                          style={{
                            fontSize: '0.73rem',
                            fontWeight: 800,
                            padding: '2px 9px',
                            borderRadius: 99,
                            background: `${displayedEffortOption.activeColor}18`,
                            color: displayedEffortOption.activeColor,
                            border: `1px solid ${displayedEffortOption.activeColor}45`,
                          }}
                        >
                          {displayedEffortOption.emoji} {displayedEffortOption.label} (RPE {displayedEffortOption.rpe})
                        </span>
                      )}
                      {runData && (
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: 99,
                            background: 'rgba(59,130,246,0.16)',
                            color: '#2563eb',
                          }}
                        >
                          🏃 RUNNING
                        </span>
                      )}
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
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 6,
                          marginBottom: 6,
                        }}
                      >
                        <span
                          style={{
                            fontWeight: 800,
                            color: 'var(--accent)',
                            fontSize: '0.78rem',
                            textTransform: 'uppercase',
                          }}
                        >
                          🧠 Feedback del Entrenador
                        </span>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: 99,
                            background:
                              activeCoachFeedback.source === 'ai'
                                ? 'rgba(139, 92, 246, 0.16)'
                                : 'rgba(100, 116, 139, 0.16)',
                            color:
                              activeCoachFeedback.source === 'ai' ? '#7c3aed' : 'var(--muted)',
                            border:
                              activeCoachFeedback.source === 'ai'
                                ? '1px solid rgba(139, 92, 246, 0.35)'
                                : '1px solid var(--border)',
                          }}
                        >
                          {activeCoachFeedback.source === 'ai'
                            ? '✨ Generado por IA'
                            : '⚙️ Motor local'}
                        </span>
                      </div>
                      <div style={{ color: 'var(--text)' }}>{activeCoachFeedback.text}</div>
                    </div>
                  )}

                  {runData && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, 1fr)',
                        gap: 8,
                        marginBottom: 12,
                      }}
                    >
                      <div className="equiv-box" style={{ borderColor: 'rgba(59,130,246,0.35)' }}>
                        <div className="equiv-val" style={{ color: '#2563eb', fontSize: '1.15rem' }}>
                          {runData.distanceKm} km
                        </div>
                        <div className="equiv-lbl">🏃 Distancia</div>
                      </div>
                      <div className="equiv-box" style={{ borderColor: 'rgba(59,130,246,0.35)' }}>
                        <div className="equiv-val" style={{ color: '#2563eb', fontSize: '1.15rem' }}>
                          {runData.paceFormatted}
                        </div>
                        <div className="equiv-lbl">⚡ Ritmo medio</div>
                      </div>
                      <div className="equiv-box" style={{ borderColor: 'rgba(59,130,246,0.35)' }}>
                        <div className="equiv-val" style={{ color: '#2563eb', fontSize: '1.15rem' }}>
                          {runData.durationFormatted}
                        </div>
                        <div className="equiv-lbl">⏱️ Tiempo</div>
                      </div>
                    </div>
                  )}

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

                  {structuredExercises.length > 0 && (
                    <div style={{ marginTop: 18 }}>
                      <h4 style={{ fontSize: '0.84rem', color: 'var(--muted)', marginBottom: 8 }}>
                        📋 Desglose de ejercicios
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {structuredExercises.map((item, idx) => (
                          <div
                            key={`${item.key}-${idx}`}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                              padding: '8px 12px',
                              borderRadius: 10,
                              background: 'var(--surface-2)',
                              border: '1px solid var(--border)',
                              fontSize: '0.83rem',
                            }}
                          >
                            <span style={{ fontWeight: 800 }}>
                              {item.modality === 'G' ? '🤸' : '🏋️'} {item.name}
                            </span>
                            <span style={{ color: 'var(--accent)', fontWeight: 700, textAlign: 'right' }}>
                              {item.summary}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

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
                    <div style={{ fontSize: '0.86rem', color: 'var(--muted)', lineHeight: 1.45, whiteSpace: 'pre-line' }}>
                      {displayedWorkout.rawText}
                    </div>
                  </div>
                </div>
              )
            })()
          )}
        </div>
      </div>

      <AiSetupModal
        open={showAiModal}
        initialModel={aiModel}
        isConnected={aiStatus === 'connected'}
        onClose={() => setShowAiModal(false)}
        onConnected={(connectedModel) => {
          setAiStatus('connected')
          setAiModel(connectedModel)
          showBanner('✅ ¡Tu IA de Google Gemini ya está conectada y lista para usar!')
        }}
      />
    </div>
  )
}