import { create } from 'zustand'
import { supabase } from '@/data/supabase'
import type { Modality, MuscleIntensity, MuscleKey } from '@/domain/types'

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
  userRms: Record<string, UserExerciseRm> // key = exerciseId
  loading: boolean
  fetchCatalogAndRms: (userId?: string) => Promise<void>
  createExercise: (userId: string, input: NewExerciseInput) => Promise<CatalogExercise>
  upsertUserRm: (input: UpsertRmInput) => Promise<void>
  syncWeightsToRms: (userId: string, weightsByText: string, explicitWeights: Record<string, number>) => Promise<string[]>
}

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') + '-' + Math.floor(100 + Math.random() * 900)
}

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
      new Set([input.name.toLowerCase(), ...input.synonyms.map((s) => s.trim().toLowerCase()).filter(Boolean)])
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

    for (const ex of exercises) {
      const terms = [ex.name.toLowerCase(), ...ex.synonyms.map((s) => s.toLowerCase())]
      const matchedTerm = terms.find((t) => t.length >= 3 && lowerText.includes(t))
      if (!matchedTerm) continue

      // Buscar peso explícito cerca del término en el texto o en explicitWeights
      let detectedKg = 0
      for (const [k, v] of Object.entries(explicitWeights)) {
        if (ex.slug.includes(k.replace('_', '-')) && v > detectedKg) {
          detectedKg = v
        }
      }

      const escaped = matchedTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const regex = new RegExp(`${escaped}[^\\d\\n]{0,22}(\\d+(?:[.,]\\d+)?)\\s*(?:kg|kilos?)`, 'i')
      const m = rawText.match(regex)
      if (m?.[1]) {
        const parsed = parseFloat(m[1].replace(',', '.'))
        if (!Number.isNaN(parsed) && parsed > detectedKg) {
          detectedKg = parsed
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
}))