import { create } from 'zustand'
import { supabase } from '@/data/supabase'
import type { ModalityBreakdown, WorkoutSession } from '@/domain/types'

interface WorkoutState {
  workouts: WorkoutSession[]
  selectedWorkout: WorkoutSession | null
  loading: boolean
  fetchWorkouts: (currentUserId?: string, currentUserName?: string) => Promise<void>
  addWorkout: (
    userId: string,
    userName: string,
    data: Omit<WorkoutSession, 'id' | 'userId' | 'userName' | 'createdAt'>
  ) => Promise<WorkoutSession>
  deleteWorkout: (id: string) => Promise<void>
  setSelectedWorkout: (workout: WorkoutSession | null) => void
}

function normalizeModalities(raw: unknown): ModalityBreakdown {
  const obj = (raw ?? {}) as Partial<ModalityBreakdown>
  return {
    M: Number(obj.M ?? 0),
    W: Number(obj.W ?? 0),
    G: Number(obj.G ?? 0),
    R: Number(obj.R ?? 0),
  }
}

export const useWorkoutStore = create<WorkoutState>((set, get) => ({
  workouts: [],
  selectedWorkout: null,
  loading: false,

  fetchWorkouts: async (currentUserId?: string, currentUserName?: string) => {
    set({ loading: true })
    const { data, error } = await supabase
      .from('workouts')
      .select('*')
      .order('workout_date', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error cargando workouts:', error)
      set({ loading: false })
      return
    }

    const mapped: WorkoutSession[] = (data ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      userName: row.user_id === currentUserId ? (currentUserName || 'Tú') : 'Atleta',
      date: row.workout_date,
      rawText: row.raw_text,
      weights: row.weights ?? {},
      repsMap: row.reps_map ?? {},
      tonnage: Number(row.tonnage ?? 0),
      modalities: normalizeModalities(row.modalities),
      kcal: Number(row.kcal),
      burgers: Number(row.burgers),
      beers: Number(row.beers),
      muscles: row.muscles ?? {},
      runningData: row.running_data && Object.keys(row.running_data).length > 0 ? row.running_data : null,
      createdAt: row.created_at,
    }))

    const currentSelected = get().selectedWorkout
    const myLatest = currentUserId ? mapped.find((w) => w.userId === currentUserId) ?? null : null

    set({
      workouts: mapped,
      selectedWorkout: currentSelected
        ? mapped.find((w) => w.id === currentSelected.id) ?? myLatest
        : myLatest,
      loading: false,
    })
  },

  addWorkout: async (userId, userName, workoutData) => {
    const basePayload = {
      user_id: userId,
      workout_date: workoutData.date,
      raw_text: workoutData.rawText,
      weights: workoutData.weights,
      reps_map: workoutData.repsMap,
      tonnage: workoutData.tonnage,
      modalities: workoutData.modalities,
      kcal: workoutData.kcal,
      burgers: workoutData.burgers,
      beers: workoutData.beers,
      muscles: workoutData.muscles,
    }

    let { data, error } = await supabase
      .from('workouts')
      .insert({
        ...basePayload,
        running_data: workoutData.runningData ?? {},
      })
      .select()
      .single()

    // Fallback si la columna running_data aún no se creó en Supabase
    if (error && /running_data/i.test(error.message)) {
      const retry = await supabase.from('workouts').insert(basePayload).select().single()
      data = retry.data
      error = retry.error
    }

    if (error || !data) {
      console.error('Error guardando workout en Supabase:', error)
      throw new Error(error?.message || 'Error guardando entrenamiento')
    }

    const created: WorkoutSession = {
      id: data.id,
      userId: data.user_id,
      userName,
      date: data.workout_date,
      rawText: data.raw_text,
      weights: data.weights ?? {},
      repsMap: data.reps_map ?? {},
      tonnage: Number(data.tonnage ?? 0),
      modalities: normalizeModalities(data.modalities),
      kcal: Number(data.kcal),
      burgers: Number(data.burgers),
      beers: Number(data.beers),
      muscles: data.muscles ?? {},
      runningData:
        data.running_data && Object.keys(data.running_data).length > 0
          ? data.running_data
          : workoutData.runningData ?? null,
      createdAt: data.created_at,
    }

    const updated = [created, ...get().workouts].sort((a, b) => b.date.localeCompare(a.date))
    set({ workouts: updated, selectedWorkout: created })
    return created
  },

  deleteWorkout: async (id: string) => {
    const { error } = await supabase.from('workouts').delete().eq('id', id)
    if (error) throw new Error(error.message)

    const remaining = get().workouts.filter((w) => w.id !== id)
    const currentSel = get().selectedWorkout
    set({
      workouts: remaining,
      selectedWorkout: currentSel?.id === id ? null : currentSel,
    })
  },

  setSelectedWorkout: (workout) => set({ selectedWorkout: workout }),
}))