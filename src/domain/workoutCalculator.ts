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

export interface StructuredExerciseItem {
  key: string
  name: string
  modality: 'W' | 'G' | 'M' | 'R'
  summary: string
  totalReps: number
  totalSeconds?: number
  totalMeters?: number
  isTimeBased?: boolean
  isErgOrDistance?: boolean
  maxWeightKg: number
  tonnageKg: number
  isBodyweightLoad?: boolean
}

const SPANISH_NUMBERS: Array<[RegExp, string]> = [
  [/\bveinticinco\b/gi, '25'],
  [/\bveinticuatro\b/gi, '24'],
  [/\bveintitr[eé]s\b/gi, '23'],
  [/\bveintid[oó]s\b/gi, '22'],
  [/\bveinti[uú]n[oa]?\b/gi, '21'],
  [/\bveinte\b/gi, '20'],
  [/\bdiecinueve\b/gi, '19'],
  [/\bdieciocho\b/gi, '18'],
  [/\bdiecisiete\b/gi, '17'],
  [/\bdiecis[eé]is\b/gi, '16'],
  [/\bquince\b/gi, '15'],
  [/\bcatorce\b/gi, '14'],
  [/\btrece\b/gi, '13'],
  [/\bdoce\b/gi, '12'],
  [/\bonce\b/gi, '11'],
  [/\bdiez\b/gi, '10'],
  [/\bnueve\b/gi, '9'],
  [/\bocho\b/gi, '8'],
  [/\bsiete\b/gi, '7'],
  [/\bseis\b/gi, '6'],
  [/\bcinco\b/gi, '5'],
  [/\bcuatro\b/gi, '4'],
  [/\btres\b/gi, '3'],
  [/\bdos\b/gi, '2'],
  [/\bun[ao]?\b/gi, '1'],
]

export function normalizeSpanishNumbers(text: string): string {
  let out = text.toLowerCase()
  for (const [rx, digit] of SPANISH_NUMBERS) {
    out = out.replace(rx, digit)
  }
  return out
}

const EXERCISE_SPLIT_MARKERS =
  /\b(dominadas?|pull[\s-]*ups?|fondos?|dips?|(?:bar\s*|ring\s*)?muscle[\s-]*ups?|bmu|rmu|pike\s*push[\s-]*ups?|handstand|pino|flexiones|push[\s-]*ups?|back\s*squats?|front\s*squats?|squats?|sentadillas?|deadlifts?|peso\s*muerto|power\s*cleans?|cleans?|cargadas?|snatch(?:es)?|arrancadas?|thrusters?|bench\s*press|press\s*banca|press\s*militar|military\s*press|overhead\s*press|ohp|shoulder\s*press|push\s*press|subidas?\s*(?:al\s*)?caj[oó]n|box\s*step[\s-]*ups?|zancadas?|lunges?|wall[\s-]*balls?|kettlebells?|sled\s*push|sled\s*pull|farmers?\s*carry|sandbags?|burpee\s*broad\s*jumps?|burpees?|dead\s*hangs?|colgado\s*(?:en|de)\s*(?:la\s*)?barra|planchas?|planks?|hollow\s*holds?|l-?sit|wall\s*sit|remo|row(?:erg)?|skierg|ski|bici|bike(?:erg)?)\b/gi

const SEGMENT_CATALOG: Array<{
  key: string
  label: string
  pattern: RegExp
  modality: 'W' | 'G' | 'M' | 'R'
  isBodyweightLoad?: boolean
  isTimeBased?: boolean
  isErgOrDistance?: boolean
}> = [
  { key: 'pull_up', label: 'Dominadas', pattern: /dominadas?|pull[\s-]*ups?/i, modality: 'G', isBodyweightLoad: true },
  { key: 'dips', label: 'Fondos en paralelas / anillas', pattern: /fondos?|dips?/i, modality: 'G', isBodyweightLoad: true },
  {
    key: 'muscle_up',
    label: 'Bar / Ring Muscle-Up',
    pattern: /(?:bar\s*|ring\s*)?muscle[\s-]*ups?|\bbmu\b|\brmu\b/i,
    modality: 'G',
    isBodyweightLoad: true,
  },
  { key: 'pike_push_up', label: 'Pike Push-ups / Pino', pattern: /pike\s*push[\s-]*ups?|handstand|pino/i, modality: 'G' },
  { key: 'push_up', label: 'Flexiones', pattern: /flexiones|push[\s-]*ups?/i, modality: 'G' },
  {
    key: 'dead_hang',
    label: 'Dead Hang (Colgado en barra)',
    pattern: /dead\s*hangs?|colgado\s*(?:en|de)\s*(?:la\s*)?barra/i,
    modality: 'G',
    isTimeBased: true,
  },
  {
    key: 'plank',
    label: 'Plancha / Isométrico',
    pattern: /planchas?|planks?|hollow\s*holds?|l-?sit|wall\s*sit/i,
    modality: 'G',
    isTimeBased: true,
  },
  {
    key: 'box_step_up',
    label: 'Subidas al cajón',
    pattern: /subidas?\s*(?:al\s*)?caj[oó]n|box\s*step[\s-]*ups?/i,
    modality: 'W',
    isBodyweightLoad: true,
  },
  { key: 'squat', label: 'Sentadilla / Squat', pattern: /back\s*squats?|front\s*squats?|sentadillas?|squats?/i, modality: 'W' },
  { key: 'deadlift', label: 'Peso muerto / Deadlift', pattern: /deadlifts?|peso\s*muerto/i, modality: 'W' },
  { key: 'power_clean', label: 'Clean / Cargada', pattern: /power\s*cleans?|cleans?|cargadas?/i, modality: 'W' },
  { key: 'snatch', label: 'Snatch / Arrancada', pattern: /snatch(?:es)?|arrancadas?/i, modality: 'W' },
  { key: 'thruster', label: 'Thrusters', pattern: /thrusters?/i, modality: 'W' },
  {
    key: 'press',
    label: 'Press militar / hombro',
    pattern: /bench\s*press|press\s*banca|press\s*militar|military\s*press|overhead\s*press|\bohp\b|shoulder\s*press|push\s*press/i,
    modality: 'W',
  },
  { key: 'lunges', label: 'Zancadas / Lunges', pattern: /zancadas?|lunges?/i, modality: 'M', isBodyweightLoad: true },
  { key: 'wall_ball', label: 'Wall Balls', pattern: /wall[\s-]*balls?/i, modality: 'M' },
  { key: 'kettlebell', label: 'Kettlebell', pattern: /kettlebells?|kb\b/i, modality: 'W' },
  { key: 'sled_push', label: 'Sled Push', pattern: /sled\s*push/i, modality: 'M' },
  { key: 'sled_pull', label: 'Sled Pull', pattern: /sled\s*pull/i, modality: 'M' },
  { key: 'farmers_carry', label: 'Farmers Carry', pattern: /farmers?\s*carry/i, modality: 'M' },
  { key: 'sandbag', label: 'Sandbag', pattern: /sandbags?/i, modality: 'M' },
  {
    key: 'burpee_broad_jump',
    label: 'Burpee Broad Jump',
    pattern: /burpee\s*broad\s*jumps?/i,
    modality: 'G',
    isErgOrDistance: true,
  },
  { key: 'burpees', label: 'Burpees', pattern: /burpees?/i, modality: 'G' },
  { key: 'skierg', label: 'SkiErg', pattern: /skierg|\bski\b/i, modality: 'M', isErgOrDistance: true },
  { key: 'row', label: 'Remo / RowErg', pattern: /\brow(?:erg)?\b|\bremo\b/i, modality: 'M', isErgOrDistance: true },
  { key: 'bike', label: 'BikeErg / Bici', pattern: /\bbike(?:erg)?\b|\bbici\b/i, modality: 'M', isErgOrDistance: true },
]

export function splitWorkoutIntoSegmentsWithMultiplier(
  rawText: string
): Array<{ text: string; blockMultiplier: number }> {
  const lines = rawText
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter(Boolean)

  const result: Array<{ text: string; blockMultiplier: number }> = []
  let currentMultiplier = 1

  for (const line of lines) {
    if (/^(?:bloque|block|finisher|parte|wod|metcon)\b/i.test(line)) {
      currentMultiplier = 1
      const inlineRounds = line.match(/(?:\bx\s*(\d+)|(\d+)\s*(?:rondas?|rounds?|vueltas?|x)\b)/i)
      if (inlineRounds) {
        currentMultiplier = Math.max(1, parseInt(inlineRounds[1] ?? inlineRounds[2], 10))
      }
      continue
    }
    if (/^(?:rest|descanso)\b/i.test(line)) {
      currentMultiplier = 1
      continue
    }

    const standaloneRounds = line.match(/^(?:[xX×]\s*(\d+)|(\d+)\s*[xX×]|(\d+)\s*(?:rondas?|rounds?|vueltas?))$/i)
    if (standaloneRounds) {
      currentMultiplier = Math.max(
        1,
        parseInt(standaloneRounds[1] ?? standaloneRounds[2] ?? standaloneRounds[3], 10)
      )
      continue
    }

    let lineToProcess = line
    let lineMultiplier = currentMultiplier
    const prefixRoundsColon = line.match(
      /^(?:[xX×]\s*(\d+)|(\d+)\s*(?:rondas?|rounds?|vueltas?))\s*[:\-]\s*(.+)$/i
    )
    if (prefixRoundsColon) {
      lineMultiplier *= Math.max(1, parseInt(prefixRoundsColon[1] ?? prefixRoundsColon[2], 10))
      lineToProcess = prefixRoundsColon[3].trim()
    }

    const plusParts = lineToProcess
      .split(/\s*\+\s*/)
      .map((p) => p.trim())
      .filter(Boolean)

    for (const part of plusParts) {
      const matches = Array.from(part.matchAll(EXERCISE_SPLIT_MARKERS))
      if (matches.length <= 1) {
        result.push({ text: part, blockMultiplier: lineMultiplier })
        continue
      }

      const distinctKeys: Array<{ index: number; key: string }> = []
      for (const m of matches) {
        const idx = m.index ?? 0
        const before = part.slice(Math.max(0, idx - 14), idx).toLowerCase()
        if (/\b(?:dumbbell|db|kettlebell|kb|sandbag|barbell)\s+$/.test(before)) continue
        const matchedWord = m[0]
        const cat = SEGMENT_CATALOG.find((c) => c.pattern.test(matchedWord))
        distinctKeys.push({ index: idx, key: cat?.key ?? matchedWord.toLowerCase() })
      }

      const uniqueExercises = new Set(distinctKeys.map((d) => d.key))
      if (uniqueExercises.size <= 1) {
        result.push({ text: part, blockMultiplier: lineMultiplier })
        continue
      }

      let lastIdx = 0
      let prevKey = distinctKeys[0]?.key
      for (let i = 1; i < distinctKeys.length; i++) {
        const curr = distinctKeys[i]
        if (curr.key === prevKey) continue
        const chunk = part.slice(lastIdx, curr.index).replace(/[,;.\s]+$/, '').trim()
        if (chunk) result.push({ text: chunk, blockMultiplier: lineMultiplier })
        lastIdx = curr.index
        prevKey = curr.key
      }
      const tail = part.slice(lastIdx).trim()
      if (tail) result.push({ text: tail, blockMultiplier: lineMultiplier })
    }
  }

  return result.length > 0 ? result : [{ text: rawText.trim(), blockMultiplier: 1 }]
}

export function splitWorkoutIntoSegments(rawText: string): string[] {
  return splitWorkoutIntoSegmentsWithMultiplier(rawText).map((s) => s.text)
}

export function parseStructuredExercises(rawText: string): StructuredExerciseItem[] {
  const segments = splitWorkoutIntoSegmentsWithMultiplier(rawText)
  const rawItems: StructuredExerciseItem[] = []

  for (const { text: seg, blockMultiplier } of segments) {
    const norm = normalizeSpanishNumbers(seg)
      .replace(
        /\b(?:y\s+)?(?:1|otra|otro)\s+(?:serie\s+)?(?:con|de|a)\s+(\d+(?:[.,]\d+)?\s*(?:kg|kilos?|k))\b/gi,
        'y 1 serie con $1'
      )
      .replace(
        /\b(?:y\s+)?(?:las?\s+)?otras?\s+(\d+)\s+(?:con|de|a)\s+(\d+(?:[.,]\d+)?\s*(?:kg|kilos?|k))\b/gi,
        'y $1 series con $2'
      )
    const meta = SEGMENT_CATALOG.find((c) => c.pattern.test(norm))
    if (!meta) continue

    let effectiveMultiplier = blockMultiplier
    let workText = norm

    const inlineRoundsBefore = workText.match(
      /\b(\d+)\s*(?:rondas?|rounds?|vueltas?)\s*(?:de|y|con|:)?\s*(.+)/i
    )
    const inlineRoundsAfter = !inlineRoundsBefore
      ? workText.match(/^(.+?)\s*(?:en|durante|x)?\s*(\d+)\s*(?:rondas?|rounds?|vueltas?)\b/i)
      : null

    if (inlineRoundsBefore && !/\bseries?\b/i.test(inlineRoundsBefore[0])) {
      effectiveMultiplier *= Math.max(1, parseInt(inlineRoundsBefore[1], 10))
      workText = inlineRoundsBefore[2].trim()
    } else if (inlineRoundsAfter && !/\bseries?\b/i.test(inlineRoundsAfter[0])) {
      effectiveMultiplier *= Math.max(1, parseInt(inlineRoundsAfter[2], 10))
      workText = inlineRoundsAfter[1].trim()
    }

    const isTwoDumbbells =
      /en\s+cada\s+(?:brazo|mano|mancuerna|lado)/i.test(workText) ||
      /\b(?:pesas|mancuernas|dumbbells?|db)\s*(?:de\s*)?\d+/i.test(workText)
    const mult = isTwoDumbbells ? 2 : 1

    const boxMatch = workText.match(/caj[oó]n\s*(?:a\s*)?(\d+)\s*cm/i)
    const hasBand = /\bgoma\b|\bbanda\b|\bband\b/i.test(workText)
    const extraNote = boxMatch
      ? ` (cajón ${boxMatch[1]} cm)`
      : isTwoDumbbells
        ? ' (2 mancuernas)'
        : hasBand
          ? ' (con goma)'
          : ''

    const kgMatches = Array.from(workText.matchAll(/([+-]?\s*\d+(?:[.,]\d+)?)\s*(?:kg|kilos?|k)\b/gi))
    const bandWeightMatch = hasBand
      ? workText.match(/\bgoma[^0-9]{0,20}(\d+(?:[.,]\d+)?)\s*(?:kg|kilos?|k|g)?\b/i)
      : null

    let maxWeightKg = 0
    if (kgMatches.length > 0) {
      const nums = kgMatches
        .map((m) => parseFloat(m[1].replace(/\s+/g, '').replace(',', '.')))
        .filter((n) => !Number.isNaN(n))
      if (nums.length > 0) {
        const rawMax = Math.max(...nums) * mult
        maxWeightKg = hasBand ? -Math.abs(rawMax) : rawMax
      }
    } else if (bandWeightMatch) {
      const val = parseFloat(bandWeightMatch[1].replace(',', '.'))
      if (!Number.isNaN(val) && val > 0) {
        maxWeightKg = -Math.abs(val)
      }
    }

    const distMatch = workText.match(/(\d+(?:[.,]\d+)?)\s*(km|kil[oó]metros?|m|metros?)\b/i)
    if (meta.isErgOrDistance && distMatch) {
      const val = parseFloat(distMatch[1].replace(',', '.'))
      const isKm = /^km|^kil/i.test(distMatch[2])
      const metersPerRound = Math.round(isKm ? val * 1000 : val)
      const totalMeters = metersPerRound * effectiveMultiplier
      const equivReps = Math.max(1, Math.round(totalMeters / 10))
      const distLabel =
        totalMeters >= 1000
          ? `${+(totalMeters / 1000).toFixed(2)} km`
          : `${totalMeters} m`
      const summary =
        effectiveMultiplier > 1
          ? `${effectiveMultiplier}×${metersPerRound}m (${distLabel})`
          : distLabel

      rawItems.push({
        key: meta.key,
        name: `${meta.label}${extraNote}`,
        modality: meta.modality,
        summary,
        totalReps: equivReps,
        totalMeters,
        isErgOrDistance: true,
        maxWeightKg: 0,
        tonnageKg: 0,
      })
      continue
    }

    const workNorm = workText.replace(
      /(?:con\s*(?:un\s*)?)?descanso\s*(?:de\s*)?\d+\s*(?:segundos?|seg|s|minutos?|min)\b/gi,
      ''
    )
    const timeSeriesMatch = workNorm.match(
      /(\d+)\s*series?\s*(?:de\s*)?(\d+)\s*(segundos?|seg|s\b|minutos?|min\b)/i
    )
    const nxmTimeMatch = !timeSeriesMatch
      ? workNorm.match(/(\d+)\s*[xX×]\s*(\d+)\s*(segundos?|seg|s\b|minutos?|min\b)/i)
      : null
    const singleTimeMatch =
      !timeSeriesMatch && !nxmTimeMatch
        ? workNorm.match(/\b(\d+)\s*(segundos?|seg|minutos?|min)\b/i)
        : null

    if (timeSeriesMatch || nxmTimeMatch || singleTimeMatch || meta.isTimeBased) {
      let sets = effectiveMultiplier
      let unitVal = 30
      let unitRaw = 'segundos'

      if (timeSeriesMatch) {
        sets = parseInt(timeSeriesMatch[1], 10) * effectiveMultiplier
        unitVal = parseInt(timeSeriesMatch[2], 10)
        unitRaw = timeSeriesMatch[3]
      } else if (nxmTimeMatch) {
        sets = parseInt(nxmTimeMatch[1], 10) * effectiveMultiplier
        unitVal = parseInt(nxmTimeMatch[2], 10)
        unitRaw = nxmTimeMatch[3]
      } else if (singleTimeMatch) {
        unitVal = parseInt(singleTimeMatch[1], 10)
        unitRaw = singleTimeMatch[2]
      }

      const isMinutes = /^min/i.test(unitRaw)
      const secPerSet = isMinutes ? unitVal * 60 : unitVal
      const totalSeconds = sets * secPerSet
      const unitSuffix = isMinutes ? 'min' : 's'
      const baseSummary =
        sets > 1 ? `${sets}×${unitVal}${unitSuffix} (${totalSeconds}s)` : `${unitVal}${unitSuffix}`
      const summary = maxWeightKg > 0 ? `${baseSummary} · +${maxWeightKg} kg` : baseSummary

      rawItems.push({
        key: meta.key,
        name: `${meta.label}${extraNote}`,
        modality: meta.modality,
        summary,
        totalReps: 0,
        totalSeconds,
        isTimeBased: true,
        maxWeightKg,
        tonnageKg: 0,
        isBodyweightLoad: meta.isBodyweightLoad,
      })
      continue
    }

    const chainMatch = workText.match(/\b(\d{1,2}(?:\s*[xX×-]\s*\d{1,2}){2,})\b/)

    const allKgList = kgMatches
      .map((m) => parseFloat(m[1].replace(/\s+/g, '').replace(',', '.')) * mult)
      .filter((n) => !Number.isNaN(n) && n !== 0)

    if (allKgList.length >= 2) {
      const signedWeights = allKgList.map((w) => (hasBand ? -Math.abs(w) : w))
      const progMaxWeightKg = hasBand ? Math.min(...signedWeights) : Math.max(...signedWeights)
      const prefix = !hasBand && meta.isBodyweightLoad ? '+' : ''

      let repsPerWeight: number[] = []
      if (chainMatch) {
        const parsedChain = chainMatch[1]
          .split(/\s*[xX×-]\s*/)
          .map((n) => parseInt(n, 10))
          .filter((n) => !Number.isNaN(n))
        if (parsedChain.length === signedWeights.length) {
          repsPerWeight = parsedChain
        }
      }

      if (repsPerWeight.length === 0) {
        const singleRepsMatch =
          workText.match(/de\s+(\d+)\s*repeticiones/i) ||
          workText.match(/(\d+)\s*[xX×]\s*(\d+)\b/) ||
          workText.match(/(\d+)\s*series?\s*(?:de\s*)?(\d+)\b(?!\s*(?:kg|kilos?|k|cm|s|seg|m|[xX×-])\b)/i)
        const baseReps = singleRepsMatch
          ? parseInt(singleRepsMatch[2] ?? singleRepsMatch[1], 10)
          : 5
        repsPerWeight = signedWeights.map(() => baseReps)
      }

      const blocks = signedWeights.map((kg, idx) => ({
        sets: effectiveMultiplier,
        reps: repsPerWeight[idx] ?? 5,
        kg,
      }))

      const totalReps = blocks.reduce((s, b) => s + b.sets * b.reps, 0)
      const tonnageKg = Math.round(
        blocks.reduce((s, b) => s + (b.kg > 0 ? b.sets * b.reps * b.kg : 0), 0)
      )
      const summary = blocks
        .map((b) => `${b.sets}×${b.reps} (${b.kg > 0 ? prefix : ''}${b.kg} kg)`)
        .join(' + ')

      rawItems.push({
        key: meta.key,
        name: `${meta.label}${extraNote}`,
        modality: meta.modality,
        summary,
        totalReps,
        maxWeightKg: progMaxWeightKg,
        tonnageKg,
        isBodyweightLoad: meta.isBodyweightLoad,
      })
      continue
    }

    const weightedSetBlocks = Array.from(
      workText.matchAll(/\b(\d+)\s*(?:series?|veces|rondas?)\s*(?:con\s*|de\s*|a\s*)?(\d+(?:[.,]\d+)?)\s*(?:kg|kilos?|k)\b/gi)
    )
    if (weightedSetBlocks.length >= 2 && !/\d+\s*[xX×]\s*\d+/.test(workText)) {
      const blocks = weightedSetBlocks.map((m) => ({
        sets: parseInt(m[1], 10) * effectiveMultiplier,
        kg: parseFloat(m[2].replace(',', '.')) * mult,
      }))
      const totalSets = blocks.reduce((s, b) => s + b.sets, 0)
      const progMaxWeightKg = Math.max(...blocks.map((b) => b.kg))
      const summary = blocks
        .map((b) => `${b.sets} ${b.sets === 1 ? 'serie' : 'series'} (${b.kg} kg)`)
        .join(' + ')

      rawItems.push({
        key: meta.key,
        name: `${meta.label}${extraNote}`,
        modality: meta.modality,
        summary,
        totalReps: totalSets * 5,
        maxWeightKg: progMaxWeightKg,
        tonnageKg: Math.round(blocks.reduce((s, b) => s + b.sets * 5 * b.kg, 0)),
        isBodyweightLoad: meta.isBodyweightLoad,
      })
      continue
    }

    const repsPerSetMatch = workText.match(/de\s+(\d+)\s*repeticiones\s*cada\s*serie/i)
    const progressivePairs = Array.from(
      workText.matchAll(/(\d+)\s*(?:kg|kilos?|k)\s*(?:la\s*primera\s*serie|las?\s*otras?\s*(\d+)|(\d+)\s*series?)?/gi)
    )

    if (repsPerSetMatch && progressivePairs.length >= 2) {
      const repsEach = parseInt(repsPerSetMatch[1], 10)
      const blocks: Array<{ sets: number; reps: number; kg: number }> = []
      for (const p of progressivePairs) {
        const kg = parseFloat(p[1]) * mult
        const sets = (p[2] ? parseInt(p[2], 10) : p[3] ? parseInt(p[3], 10) : 1) * effectiveMultiplier
        blocks.push({ sets, reps: repsEach, kg })
      }
      const totalReps = blocks.reduce((s, b) => s + b.sets * b.reps, 0)
      const progMaxWeightKg = Math.max(...blocks.map((b) => b.kg))
      const tonnageKg = Math.round(blocks.reduce((s, b) => s + b.sets * b.reps * b.kg, 0))
      const prefix = meta.isBodyweightLoad ? '+' : ''
      const summary = blocks
        .map((b) => `${b.sets}×${b.reps} (${prefix}${b.kg} kg)`)
        .join(' + ')

      rawItems.push({
        key: meta.key,
        name: `${meta.label}${extraNote}`,
        modality: meta.modality,
        summary,
        totalReps,
        maxWeightKg: progMaxWeightKg,
        tonnageKg,
        isBodyweightLoad: meta.isBodyweightLoad,
      })
      continue
    }

    const multiSeries = Array.from(
      workText.matchAll(/(\d+)\s*series?\s*(?:de\s*calentamiento\s*)?(?:de\s*)?(\d+)\b(?!\s*(?:kg|kilos?|k|cm|s|seg|m|[xX×-])\b)/gi)
    )

    let totalReps = 0
    let summary = ''

    if (chainMatch) {
      const setReps = chainMatch[1]
        .split(/\s*[xX×-]\s*/)
        .map((n) => parseInt(n, 10))
        .filter((n) => !Number.isNaN(n))
      const oneRoundReps = setReps.reduce((sum, r) => sum + r, 0)
      totalReps = oneRoundReps * effectiveMultiplier
      const allEqual = setReps.every((r) => r === setReps[0])
      const setsCount = setReps.length * effectiveMultiplier
      summary = allEqual
        ? `${setsCount}×${setReps[0]} (${totalReps} reps)`
        : `${setReps.join('-')} (${totalReps} reps)`
    } else if (multiSeries.length > 0) {
      const parts = multiSeries.map((m) => {
        const s = parseInt(m[1], 10) * effectiveMultiplier
        const r = parseInt(m[2], 10)
        totalReps += s * r
        return `${s}×${r}`
      })
      summary = parts.join(' + ')
    } else {
      const nxm = workText.match(/(\d+)\s*[xX×]\s*(\d+)\b/)
      const sDeR = workText.match(/(\d+)\s*series?\s*(?:de\s*)?(\d+)\b(?!\s*(?:kg|kilos?|k|cm)\b)/)
      const rYS = workText.match(/\bde\s+(\d{1,3})\b[^.\n]{0,30}\b(\d{1,2})\s*series?\b/)

      if (nxm) {
        const s = parseInt(nxm[1], 10) * effectiveMultiplier
        const r = parseInt(nxm[2], 10)
        totalReps = s * r
        summary = `${s}×${r} (${totalReps} reps)`
      } else if (sDeR) {
        const s = parseInt(sDeR[1], 10) * effectiveMultiplier
        const r = parseInt(sDeR[2], 10)
        totalReps = s * r
        summary = `${s}×${r} (${totalReps} reps)`
      } else if (rYS) {
        const r = parseInt(rYS[1], 10)
        const s = parseInt(rYS[2], 10) * effectiveMultiplier
        totalReps = s * r
        summary = `${s}×${r} (${totalReps} reps)`
      } else {
        const cleanNums = workText
          .replace(/\d+(?:[.,]\d+)?\s*(?:kg|kilos?|k|cm|g)\b/g, '')
          .replace(/\b\d+\s*series?\b/g, '')
          .match(/\b(\d{1,3})\b/)
        const baseReps = cleanNums ? parseInt(cleanNums[1], 10) : 10
        totalReps = baseReps * effectiveMultiplier
        summary =
          effectiveMultiplier > 1
            ? `${effectiveMultiplier}×${baseReps} (${totalReps} reps)`
            : `${totalReps} reps`
      }
    }

    if (maxWeightKg !== 0) {
      const prefix = maxWeightKg > 0 && meta.isBodyweightLoad ? '+' : ''
      summary = `${summary} · ${prefix}${maxWeightKg} kg`
    }

    const tonnageKg = maxWeightKg > 0 ? Math.round(totalReps * maxWeightKg) : 0

    rawItems.push({
      key: meta.key,
      name: `${meta.label}${extraNote}`,
      modality: meta.modality,
      summary,
      totalReps,
      maxWeightKg,
      tonnageKg,
      isBodyweightLoad: meta.isBodyweightLoad,
    })
  }

  const consolidated: StructuredExerciseItem[] = []
  for (const item of rawItems) {
    const existing = consolidated.find((c) => c.key === item.key && c.name === item.name)
    if (!existing) {
      consolidated.push({ ...item })
      continue
    }
    existing.totalReps += item.totalReps
    existing.totalSeconds = (existing.totalSeconds ?? 0) + (item.totalSeconds ?? 0)
    existing.totalMeters = (existing.totalMeters ?? 0) + (item.totalMeters ?? 0)
    existing.maxWeightKg = Math.max(existing.maxWeightKg, item.maxWeightKg)
    existing.tonnageKg += item.tonnageKg

    if (existing.isTimeBased) {
      existing.summary = `${existing.totalSeconds}s totales`
    } else if (existing.isErgOrDistance && (existing.totalMeters ?? 0) > 0) {
      const m = existing.totalMeters ?? 0
      existing.summary = m >= 1000 ? `${+(m / 1000).toFixed(2)} km totales` : `${m} m totales`
    } else if (existing.maxWeightKg !== 0) {
      const prefix = existing.maxWeightKg > 0 && existing.isBodyweightLoad ? '+' : ''
      existing.summary = `${existing.totalReps} reps totales · ${prefix}${existing.maxWeightKg} kg`
    } else {
      existing.summary = `${existing.totalReps} reps totales`
    }
  }

  return consolidated
}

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

  const lines = lower.split(/\r?\n+/).map((l) => l.trim()).filter(Boolean)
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
    if (/\b(?:run|running|correr|corriendo|carrera|trote|rodaje)\b/i.test(line)) {
      const m = line.match(/(\d+(?:[.,]\d+)?)\s*(km|kil[oó]metros?|metros?|m|k)\b/i)
      if (m) {
        const val = parseFloat(m[1].replace(',', '.'))
        const isKm = /^k/i.test(m[2])
        totalRunMeters += (isKm ? val * 1000 : val) * mult
      }
    }
  }

  let distanceKm = totalRunMeters > 0 ? +(totalRunMeters / 1000).toFixed(2) : 0

  if (distanceKm <= 0) {
    const kmMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:km|kil[oó]metros?)\b/)
    const shortKMatch = !kmMatch ? lower.match(/\b(\d+(?:[.,]\d+)?)\s*k\b/) : null
    const mMatch = !kmMatch && !shortKMatch ? lower.match(/\b(\d{3,5})\s*(?:m|metros?)\b/) : null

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
        if (/sled|burpee|farmers|sandbag|lunge|zancada|row|remo|ski|bike|bici/i.test(around)) {
          return null
        }
      }
      distanceKm = parseInt(mMatch[1], 10) / 1000
    }
  }

  const paceMatch = lower.match(
    /(?:(?:ritmo|tiempo)\s*(?:medio\s*)?(?:de\s*)?|media\s*(?:de\s*)?|a\s+)(\d{1,2})\s*[:'.,]\s*(\d{2})(?:\s*(?:\/km|el\s*km|por\s*km|min\/km|km))?\b|\b(\d{1,2})\s*[:'.,]\s*(\d{2})\s*(?:\/km|el\s*km|por\s*km|min\/km|km)\b/
  )

  const hmsMatch = lower.match(/\b(\d{1,2})\s*h(?:oras?)?\s*(\d{1,2})\s*(?:m|min)?(?:\s*(\d{1,2})\s*s)?\b/)
  const clockTotalMatch = lower.match(
    /(?:en\s+|tiempo\s*(?:total\s*)?(?:de\s*)?|tard[eé]\s+)(\d{1,2}):(\d{2})(?::(\d{2}))?\b/
  )
  const minOnlyMatch = lower.match(/\b(\d{1,3})\s*(?:min|minutos)\b/)

  if (distanceKm <= 0 && !paceMatch && !hmsMatch && !clockTotalMatch && !minOnlyMatch) {
    return null
  }

  let paceSecPerKm = 330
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
  const structured = parseStructuredExercises(text)
  const foundStruct = structured.find((item) => {
    const cleanItemName = item.name.toLowerCase().replace(/[-_]/g, ' ')
    return exerciseKeys.some((k) => {
      const cleanK = k.toLowerCase().replace(/[-_]/g, ' ')
      return cleanItemName.includes(cleanK) || item.key.includes(cleanK.replace(/\s+/g, '_'))
    })
  })
  if (foundStruct) {
    if (foundStruct.isTimeBased && (foundStruct.totalSeconds ?? 0) > 0) {
      return Math.max(1, Math.round((foundStruct.totalSeconds ?? 0) / 3))
    }
    if (foundStruct.totalReps > 0) {
      return foundStruct.totalReps
    }
  }

  const lower = normalizeSpanishNumbers(text).replace(/[-_]/g, ' ')
  for (const key of exerciseKeys) {
    const cleanKey = key.toLowerCase().replace(/[-_]/g, ' ')
    const idx = lower.indexOf(cleanKey)
    if (idx !== -1) {
      const snippet = lower.slice(Math.max(0, idx - 20), idx + cleanKey.length + 50)
      const setsReps = snippet.match(/(\d+)\s*[xX×]\s*(\d+)\b/)
      if (setsReps) return parseInt(setsReps[1], 10) * parseInt(setsReps[2], 10)
    }
  }
  return defaultReps
}

export function parseWorkoutText(text: string): ParsedExercise[] {
  const lower = normalizeSpanishNumbers(text).replace(/[-_]/g, ' ')
  const structured = parseStructuredExercises(text)
  const matched: ParsedExercise[] = []

  EXERCISE_DB.forEach((ex) => {
    const normalizedKeys = ex.keys.map((k) => k.toLowerCase().replace(/[-_]/g, ' '))
    if (normalizedKeys.some((k) => lower.includes(k))) {
      const structMatch = structured.find((s) => {
        const cleanStructName = s.name.toLowerCase().replace(/[-_]/g, ' ')
        return normalizedKeys.some((k) => cleanStructName.includes(k))
      })
      const estReps = structMatch
        ? structMatch.isTimeBased
          ? Math.max(1, Math.round((structMatch.totalSeconds ?? 0) / 3))
          : structMatch.totalReps
        : extractRepetitionCount(text, ex.keys, ex.defaultReps)
      const hasAddedLoad =
        !ex.weighted &&
        ex.modality === 'G' &&
        (lower.includes('lastrad') || lower.includes('chaleco') || /\+\s*\d+\s*kg/.test(lower) || (structMatch?.maxWeightKg ?? 0) > 0)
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
  overrideTonnage?: number
}

export function computeWorkoutMetrics({
  rawText,
  date,
  exercises,
  weights,
  repsMap,
  profile,
  overrideTonnage,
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

  const structured = parseStructuredExercises(rawText)
  const mergedWeights: Record<string, number> = { ...weights }
  const mergedReps: Record<string, number> = { ...repsMap }

  for (const s of structured) {
    if (s.maxWeightKg !== 0 && !(mergedWeights[s.key] !== undefined && mergedWeights[s.key] !== 0)) {
      mergedWeights[s.key] = s.maxWeightKg
    }
    if (s.totalReps > 0) {
      mergedReps[s.key] = s.totalReps
    }
  }

  const metabolicFactor = getProfileMetabolicFactor(profile)
  let rawKcal = 20
  let totalTonnage = structured.reduce((sum, s) => sum + s.tonnageKg, 0)
  const muscleRaw: Partial<Record<MuscleKey, number>> = {}
  const modalities: ModalityBreakdown = { M: 0, W: 0, G: 0, R: runInfo ? 1 : 0 }

  exercises.forEach((ex) => {
    const normalizedKeys = ex.keys.map((k) => k.toLowerCase().replace(/[-_]/g, ' '))
    const structMatch = structured.find((s) => {
      const cleanStructName = s.name.toLowerCase().replace(/[-_]/g, ' ')
      return normalizedKeys.some((k) => cleanStructName.includes(k))
    })
    const w = structMatch?.maxWeightKg || mergedWeights[structMatch?.key || ex.name] || 0
    const reps =
      (structMatch?.isTimeBased
        ? Math.max(1, Math.round((structMatch.totalSeconds ?? 0) / 3))
        : structMatch?.totalReps) ||
      mergedReps[ex.name] ||
      ex.estReps ||
      15

    if (totalTonnage === 0 && w > 0) {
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
      const repRatio = Math.min(1.8, Math.max(0.45, reps / (ex.defaultReps || 20)))
      const weightRatio = w > 0 ? Math.min(1.6, 0.65 + w / 90) : 0.75
      intensityFactor = repRatio * weightRatio
    } else {
      const baseRef = ex.defaultReps || 25
      intensityFactor = Math.min(1.6, Math.max(0.45, reps / baseRef))
    }

    rawKcal +=
      Math.round(ex.kcalBase * Math.min(1.5, Math.max(0.5, intensityFactor))) +
      Math.round(Math.max(0, w) * 1.2)

    Object.entries(ex.muscles).forEach(([m, baseLvl]) => {
      const key = m as MuscleKey
      muscleRaw[key] = (muscleRaw[key] || 0) + (baseLvl ?? 0) * intensityFactor
    })
  })

  if (typeof overrideTonnage === 'number' && overrideTonnage > 0) {
    totalTonnage = Math.round(overrideTonnage)
  }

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
    rawText: rawText.trim(),
    weights: mergedWeights,
    repsMap: mergedReps,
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
      : undefined,
  }
}