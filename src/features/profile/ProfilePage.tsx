import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from '@/features/workout-log/useWorkoutStore'
import { getProfileMetabolicFactor } from '@/domain/workoutCalculator'
import { computeGamificationStats } from '@/domain/gamification'
import { computeAchievements } from '@/domain/achievements'
import { ProfileForm } from './ProfileForm'
import { PrivacySettingsCard } from './PrivacySettingsCard'
import { ChangePasswordCard } from './ChangePasswordCard'
import { AthleteXpCard } from '@/components/gamification/AthleteXpCard'
import { AchievementsGrid } from '@/components/gamification/AchievementsGrid'

export function ProfilePage() {
  const { user, profile, signOut } = useAuthStore()
  const { workouts } = useWorkoutStore()

  const factor = getProfileMetabolicFactor(profile)
  const myWorkouts = workouts.filter((w) => w.userId === user?.id)
  const rpgStats = computeGamificationStats(myWorkouts)
  const achievements = computeAchievements(myWorkouts, rpgStats.streakDays)

  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      {/* NIVEL, PROGRESO Y ESCALAS DEL ATLETA */}
      <AthleteXpCard stats={rpgStats} defaultExpanded />

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2>👤 Tu Perfil de Atleta</h2>
          <button type="button" className="btn-danger" onClick={signOut}>
            Cerrar sesión
          </button>
        </div>

        {profile && (
          <div
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: 12,
              marginBottom: 18,
              fontSize: '0.85rem',
              color: 'var(--muted)',
            }}
          >
            Factor metabólico aplicado a tus WODs:{' '}
            <strong style={{ color: 'var(--accent)' }}>×{factor}</strong> (basado en {profile.weightKg} kg)
          </div>
        )}

        <ProfileForm />
      </div>

      {/* CONTROL DE PRIVACIDAD EN GRUPOS */}
      <PrivacySettingsCard />

      {/* CAMBIO DE CONTRASEÑA Y RECUPERACIÓN */}
      <ChangePasswordCard />

      {/* VITRINA DE MEDALLAS E INSIGNIAS */}
      <AchievementsGrid achievements={achievements} />
    </div>
  )
}