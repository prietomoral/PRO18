// src/features/auth/ProtectedRoute.tsx
import { Navigate, Outlet } from 'react-router-dom'
import { useAuthStore } from './useAuthStore'

export function ProtectedRoute() {
  const { user, profile, loading } = useAuthStore()

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>Verificando acceso...</div>
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!profile?.onboardingCompleted) {
    return <Navigate to="/onboarding" replace />
  }

  return <Outlet />
}