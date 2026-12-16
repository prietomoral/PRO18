import { create } from 'zustand'
import { supabase } from '@/data/supabase'
import {
  formatPaceFromSec,
  formatSecondsToClock,
  parseStructuredExercises,
} from '@/domain/workoutCalculator'
import type { Modality, MuscleIntensity, MuscleKey, RunningData } from '@/domain/types'

export interface CatalogExercise {
  id: string
  slug: string
  name: string
  category: string
  modality: Modality
  synonyms: string[]
  rxWeightMale: number | null
  rxWeightFemale: number | null
  scaledWeight: number | null
  adaptations: string[]
  muscles: Partial<Record<MuscleKey, MuscleIntensity>>
  description: string | null
  createdBy: string | null
}

export interface UserExerciseRm {
  id: string
  userId: string
  exerciseId: string
  maxWeightKg: number | null
  maxReps: number | null
  bestTimeSec: number | null
  notes: string | null
  updatedAt: string
}

interface NewExerciseInput {
  name: string
  category: string
  modality: Modality
  synonyms: string[]
  rxWeightMale?: number | null
  rxWeightFemale?: number | null
  scaledWeight?: number | null
  adaptations: string[]
  muscles: Partial<Record<MuscleKey, MuscleIntensity>>
  description?: string
}

interface UpsertRmInput {
  userId: string
  exerciseId: string
  maxWeightKg?: number | null
  maxReps?: number | null
  bestTimeSec?: number | null
  notes?: string | null
}

interface ExercisesState {
  exercises: CatalogExercise[]
  userRms: Record<string, UserExerciseRm>
  loading: boolean
  fetchCatalogAndRms: (userId?: string) => Promise<void>
  createExercise: (userId: string, input: NewExerciseInput) => Promise<CatalogExercise>
  upsertUserRm: (input: UpsertRmInput) => Promise<void>
  syncWeightsToRms: (
    userId: string,
    weightsByText: string,
    explicitWeights: Record<string, number>
  ) => Promise<string[]>
  syncRunningPrs: (userId: string, runData?: RunningData | null) => Promise<string[]>
}

function toSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') +
    '-' +
    Math.floor(100 + Math.random() * 900)
  )
}

const RUNNING_DISTANCE_TARGETS: Array<{ slugPrefix: string; minKm: number; maxKm: number; label: string }> = [
  { slugPrefix: 'running-1k', minKm: 0.95, maxKm: 1.05, label: '1K' },
  { slugPrefix: 'running-5k', minKm: 4.85, maxKm: 5.15, label: '5K' },
  { slugPrefix: 'running-10k', minKm: 9.8, maxKm: 10.25, label: '10K' },
  { slugPrefix: 'running-21k', minKm: 20.8, maxKm: 21.4, label: 'Media Maratón' },
]

export const useExercisesStore = create<ExercisesState>((set, get) => ({
  exercises: [],
  userRms: {},
  loading: false,

  fetchCatalogAndRms: async (userId) => {
    set({ loading: true })
    try {
      const { data: catRows, error: catErr } = await supabase
        .from('exercises_catalog')
        .select('*')
        .order('category', { ascending: true })
        .order('name', { ascending: true })

      if (catErr) throw catErr

      const mappedExercises: CatalogExercise[] = (catRows ?? []).map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        category: row.category,
        modality: row.modality as Modality,
        synonyms: row.synonyms ?? [],
        rxWeightMale: row.rx_weight_male != null ? Number(row.rx_weight_male) : null,
        rxWeightFemale: row.rx_weight_female != null ? Number(row.rx_weight_female) : null,
        scaledWeight: row.scaled_weight != null ? Number(row.scaled_weight) : null,
        adaptations: row.adaptations ?? [],
        muscles: (row.muscles ?? {}) as Partial<Record<MuscleKey, MuscleIntensity>>,
        description: row.description ?? null,
        createdBy: row.created_by ?? null,
      }))

      const rmMap: Record<string, UserExerciseRm> = {}
      if (userId) {
        const { data: rmRows, error: rmErr } = await supabase
          .from('user_exercise_rms')
          .select('*')
          .eq('user_id', userId)

        if (!rmErr && rmRows) {
          for (const r of rmRows) {
            rmMap[r.exercise_id] = {
              id: r.id,
              userId: r.user_id,
              exerciseId: r.exercise_id,
              maxWeightKg: r.max_weight_kg != null ? Number(r.max_weight_kg) : null,
              maxReps: r.max_reps != null ? Number(r.max_reps) : null,
              bestTimeSec: r.best_time_sec != null ? Number(r.best_time_sec) : null,
              notes: r.notes ?? null,
              updatedAt: r.updated_at,
            }
          }
        }
      }

      set({ exercises: mappedExercises, userRms: rmMap })
    } finally {
      set({ loading: false })
    }
  },

  createExercise: async (userId, input) => {
    const slug = toSlug(input.name)
    const cleanSynonyms = Array.from(
      new Set([
        input.name.toLowerCase(),
        ...input.synonyms.map((s) => s.trim().toLowerCase()).filter(Boolean),
      ])
    )

    const { data, error } = await supabase
      .from('exercises_catalog')
      .insert({
        slug,
        name: input.name.trim(),
        category: input.category.trim(),
        modality: input.modality,
        synonyms: cleanSynonyms,
        rx_weight_male: input.rxWeightMale ?? null,
        rx_weight_female: input.rxWeightFemale ?? null,
        scaled_weight: input.scaledWeight ?? null,
        adaptations: input.adaptations.filter(Boolean),
        muscles: input.muscles,
        description: input.description?.trim() || null,
        created_by: userId,
      })
      .select()
      .single()

    if (error) throw new Error(error.message)

    const created: CatalogExercise = {
      id: data.id,
      slug: data.slug,
      name: data.name,
      category: data.category,
      modality: data.modality as Modality,
      synonyms: data.synonyms ?? [],
      rxWeightMale: data.rx_weight_male != null ? Number(data.rx_weight_male) : null,
      rxWeightFemale: data.rx_weight_female != null ? Number(data.rx_weight_female) : null,
      scaledWeight: data.scaled_weight != null ? Number(data.scaled_weight) : null,
      adaptations: data.adaptations ?? [],
      muscles: (data.muscles ?? {}) as Partial<Record<MuscleKey, MuscleIntensity>>,
      description: data.description ?? null,
      createdBy: data.created_by ?? null,
    }

    set((state) => ({ exercises: [created, ...state.exercises] }))
    return created
  },

  upsertUserRm: async ({ userId, exerciseId, maxWeightKg, maxReps, bestTimeSec, notes }) => {
    const { data, error } = await supabase
      .from('user_exercise_rms')
      .upsert(
        {
          user_id: userId,
          exercise_id: exerciseId,
          max_weight_kg: maxWeightKg ?? null,
          max_reps: maxReps ?? null,
          best_time_sec: bestTimeSec ?? null,
          notes: notes ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,exercise_id' }
      )
      .select()
      .single()

    if (error) throw new Error(error.message)

    set((state) => ({
      userRms: {
        ...state.userRms,
        [exerciseId]: {
          id: data.id,
          userId: data.user_id,
          exerciseId: data.exercise_id,
          maxWeightKg: data.max_weight_kg != null ? Number(data.max_weight_kg) : null,
          maxReps: data.max_reps != null ? Number(data.max_reps) : null,
          bestTimeSec: data.best_time_sec != null ? Number(data.best_time_sec) : null,
          notes: data.notes ?? null,
          updatedAt: data.updated_at,
        },
      },
    }))
  },

  syncWeightsToRms: async (userId, rawText, explicitWeights) => {
    const { exercises, userRms, upsertUserRm } = get()
    const newRecords: string[] = []
    const lowerText = rawText.toLowerCase()
    const structured = parseStructuredExercises(rawText)

    for (const ex of exercises) {
      if (ex.modality === 'R') continue
      const terms = [ex.name.toLowerCase(), ...ex.synonyms.map((s) => s.toLowerCase())]
      const matchedTerm = terms.find((t) => t.length >= 3 && lowerText.includes(t))
      if (!matchedTerm) continue

      let detectedKg = 0

      // 1. Revisar pesos explícitos confirmados en el workout (ignorando negativos de asistencia)
      for (const [k, v] of Object.entries(explicitWeights)) {
        if (typeof v === 'number' && v > 0 && ex.slug.includes(k.replace(/_/g, '-')) && v > detectedKg) {
          detectedKg = v
        }
      }

      // 2. Revisar ejercicios parseados estructuradamente (ya descarta goma de asistencia)
      for (const item of structured) {
        if (item.maxWeightKg > 0 && ex.slug.includes(item.key.replace(/_/g, '-')) && item.maxWeightKg > detectedKg) {
          detectedKg = item.maxWeightKg
        }
      }

      // 3. Fallback regex sobre texto asegurando que no haya indicación de goma/banda asistida
      const escaped = matchedTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const regex = new RegExp(`${escaped}([^\\n]{0,35})`, 'i')
      const lineMatch = rawText.match(regex)
      if (lineMatch?.[1] && !/\b(?:goma|banda|el[aá]stica|asistid[oa]s?)\b/i.test(lineMatch[1])) {
        const kgMatch = lineMatch[1].match(/(?:con|a|@|de)?\s*(\d+(?:[.,]\d+)?)\s*(?:kg|kilos?)\b/i)
        if (kgMatch?.[1]) {
          const parsed = parseFloat(kgMatch[1].replace(',', '.'))
          if (!Number.isNaN(parsed) && parsed > detectedKg) {
            detectedKg = parsed
          }
        }
      }

      if (detectedKg > 0) {
        const currentRm = userRms[ex.id]?.maxWeightKg ?? 0
        if (detectedKg > currentRm) {
          await upsertUserRm({
            userId,
            exerciseId: ex.id,
            maxWeightKg: detectedKg,
            maxReps: userRms[ex.id]?.maxReps ?? null,
            bestTimeSec: userRms[ex.id]?.bestTimeSec ?? null,
            notes: userRms[ex.id]?.notes ?? 'Actualizado desde sesión',
          })
          newRecords.push(
            currentRm > 0
              ? `Nuevo RM ${ex.name}: ${detectedKg} kg (antes ${currentRm} kg)`
              : `RM ${ex.name}: ${detectedKg} kg`
          )
        }
      }
    }

    return newRecords
  },

  syncRunningPrs: async (userId, runData) => {
    if (!runData || runData.distanceKm <= 0 || runData.durationSec <= 0) return []
    const { exercises, userRms, upsertUserRm } = get()
    const achieved: string[] = []

    const target = RUNNING_DISTANCE_TARGETS.find(
      (t) => runData.distanceKm >= t.minKm && runData.distanceKm <= t.maxKm
    )

    let catalogItem: CatalogExercise | undefined
    let label = `${runData.distanceKm.toFixed(1)}K`

    if (target) {
      catalogItem = exercises.find((e) => e.slug.startsWith(target.slugPrefix))
      label = target.label
    } else {
      // Buscar distancias personalizadas creadas en el catálogo (ej. 15K, 20K)
      const roundedKm = Math.round(runData.distanceKm)
      if (Math.abs(runData.distanceKm - roundedKm) <= 0.25 && roundedKm >= 2) {
        const kmRx = new RegExp(`\\b${roundedKm}\\s*(?:k|km)\\b`, 'i')
        catalogItem = exercises.find(
          (e) =>
            (e.modality === 'R' || e.category.toLowerCase() === 'running') &&
            kmRx.test(`${e.name} ${e.synonyms.join(' ')}`)
        )
        label = `${roundedKm}K`
      }
    }

    if (!catalogItem) return []

    const prevBest = userRms[catalogItem.id]?.bestTimeSec ?? null
    if (prevBest === null || runData.durationSec < prevBest) {
      const paceNote = `Ritmo ${formatPaceFromSec(runData.paceSecPerKm)}`
      await upsertUserRm({
        userId,
        exerciseId: catalogItem.id,
        maxWeightKg: null,
        maxReps: null,
        bestTimeSec: Math.round(runData.durationSec),
        notes: paceNote,
      })

      achieved.push(
        prevBest !== null
          ? `Nuevo récord ${label}: ${formatSecondsToClock(runData.durationSec)} (antes ${formatSecondsToClock(prevBest)})`
          : `Marca ${label}: ${formatSecondsToClock(runData.durationSec)} (${paceNote})`
      )
    }

    return achieved
  },
}))