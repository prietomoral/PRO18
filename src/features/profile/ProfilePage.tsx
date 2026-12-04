import { useAuthStore } from '@/features/auth/useAuthStore'
import { getProfileMetabolicFactor } from '@/domain/workoutCalculator'
import { ProfileForm } from './ProfileForm'

export function ProfilePage() {
  const { profile, signOut } = useAuthStore()
  const factor = getProfileMetabolicFactor(profile)

  return (
    <div className="card" style={{ maxWidth: 600, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h2>👤 Tu Perfil de Atleta</h2>
        <button type="button" className="btn-danger" onClick={signOut}>
          Cerrar sesión
        </button>
      </div>

      {profile && (
        <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12, padding: 12, marginBottom: 18, fontSize: '0.85rem', color: 'var(--muted)' }}>
          Factor metabólico aplicado a tus WODs: <strong style={{ color: 'var(--accent)' }}>×{factor}</strong> (basado en {profile.weightKg} kg)
        </div>
      )}

      <ProfileForm />
    </div>
  )
}