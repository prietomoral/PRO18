import { create } from 'zustand'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/data/supabase'
import type { UserProfile } from '@/domain/types'

interface AuthState {
  session: Session | null
  user: User | null
  profile: UserProfile | null
  loading: boolean
  isRecoveryMode: boolean
  setRecoveryMode: (val: boolean) => void
  initialize: () => Promise<void>
  fetchProfile: (userId: string) => Promise<UserProfile | null>
  saveProfile: (data: Omit<UserProfile, 'id' | 'email' | 'onboardingCompleted'>) => Promise<void>
  sendPasswordReset: (email: string) => Promise<void>
  updatePassword: (newPassword: string) => Promise<void>
  signOut: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  profile: null,
  loading: true,
  isRecoveryMode: false,

  setRecoveryMode: (val) => set({ isRecoveryMode: val }),

  initialize: async () => {
    const { data: { session } } = await supabase.auth.getSession()
    set({ session, user: session?.user ?? null })

    if (session?.user) {
      await get().fetchProfile(session.user.id)
    }
    set({ loading: false })

    supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (event === 'PASSWORD_RECOVERY') {
        set({ isRecoveryMode: true })
      }
      set({ session: newSession, user: newSession?.user ?? null })
      if (newSession?.user) {
        await get().fetchProfile(newSession.user.id)
      } else {
        set({ profile: null, isRecoveryMode: false })
      }
      set({ loading: false })
    })
  },

  fetchProfile: async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (error || !data) {
      set({ profile: null })
      return null
    }

    const mapped: UserProfile = {
      id: data.id,
      email: data.email,
      fullName: data.full_name,
      avatarUrl: data.avatar_url ?? undefined,
      weightKg: Number(data.weight_kg),
      heightCm: Number(data.height_cm),
      birthDate: data.birth_date,
      sex: data.sex,
      experienceLevel: data.experience_level,
      weeklyGoalSessions: Number(data.weekly_goal_sessions),
      onboardingCompleted: Boolean(data.onboarding_completed),
    }
    set({ profile: mapped })
    return mapped
  },

  saveProfile: async (formData) => {
    const user = get().user
    if (!user || !user.email) throw new Error('No hay sesión activa')

    const payload = {
      id: user.id,
      email: user.email,
      full_name: formData.fullName,
      avatar_url: formData.avatarUrl ?? null,
      weight_kg: formData.weightKg,
      height_cm: formData.heightCm,
      birth_date: formData.birthDate,
      sex: formData.sex,
      experience_level: formData.experienceLevel,
      weekly_goal_sessions: formData.weeklyGoalSessions,
      onboarding_completed: true,
      updated_at: new Date().toISOString(),
    }

    const { error } = await supabase.from('profiles').upsert(payload)
    if (error) throw error

    await get().fetchProfile(user.id)
  },

  sendPasswordReset: async (email: string) => {
    const redirectTo = `${window.location.origin}/perfil`
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    })
    if (error) throw error
  },

  updatePassword: async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    })
    if (error) throw error
    set({ isRecoveryMode: false })
  },

  signOut: async () => {
    await supabase.auth.signOut()
    set({ session: null, user: null, profile: null, isRecoveryMode: false })
  },
}))