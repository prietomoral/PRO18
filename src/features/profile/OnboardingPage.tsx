import { Navigate, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { ProfileForm } from './ProfileForm'

export function OnboardingPage() {
  const { user, profile, loading, signOut } = useAuthStore()
  const navigate = useNavigate()

  if (loading) return <div style={{ padding: 40, textAlign: 'center' }}>Cargando perfil...</div>
  if (!user) return <Navigate to="/login" replace />
  if (profile?.onboardingCompleted) return <Navigate to="/registrar" replace />

  return (
    <div className="auth-bg">
      <div className="card" style={{ maxWidth: 500, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span className="brand-pill">PASO OBLIGATORIO</span>
          <button type="button" onClick={signOut} style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: '0.8rem', cursor: 'pointer', textDecoration: 'underline' }}>
            Cerrar sesión
          </button>
        </div>
        <h1 style={{ fontSize: '1.6rem', fontWeight: 900, marginBottom: 6 }}>Configura tu Perfil de Atleta</h1>
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem', marginBottom: 20 }}>
          Usamos tu peso, edad y nivel para calcular con precisión tus calorías quemadas, equivalencias y cargas relativas en cada WOD.
        </p>
        <ProfileForm isOnboarding onSaved={() => navigate('/registrar', { replace: true })} />
      </div>
    </div>
  )
}