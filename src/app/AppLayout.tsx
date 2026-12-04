import { useEffect } from 'react'
import { NavLink, Outlet, Link } from 'react-router-dom'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from '@/features/workout-log/useWorkoutStore'
import { computeGamificationStats } from '@/domain/gamification'

const NAV_ITEMS = [
  { to: '/registrar', icon: '⚡', label: 'Entrenar' },
  { to: '/historial', icon: '📋', label: 'Historial' },
  { to: '/analiticas', icon: '📊', label: 'Analíticas' },
  { to: '/retos', icon: '🏆', label: 'Retos' },
  { to: '/companeros', icon: '👥', label: 'Grupo' },
  { to: '/perfil', icon: '👤', label: 'Perfil' },
]

export function AppLayout() {
  const { user, profile } = useAuthStore()
  const { workouts, fetchWorkouts } = useWorkoutStore()

  useEffect(() => {
    if (user?.id) {
      fetchWorkouts(user.id)
    }
  }, [user?.id, fetchWorkouts])

  async function handleLogout() {
    await supabase.auth.signOut()
  }

  const myWorkouts = workouts.filter((w) => w.userId === user?.id)
  const totalKcal = myWorkouts.reduce((sum, w) => sum + w.kcal, 0)
  const totalBurgers = myWorkouts.reduce((sum, w) => sum + w.burgers, 0)
  const totalBeers = myWorkouts.reduce((sum, w) => sum + w.beers, 0)
  const rpgStats = computeGamificationStats(myWorkouts)

  const avatarSrc =
    profile?.avatarUrl ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.fullName || 'Atleta')}&background=f97316&color=fff&bold=true`

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link to="/registrar" className="brand-logo">
              PRO <span>18</span>
            </Link>
            <span className="brand-pill">HYROX & WOD</span>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span
              className="stat-pill"
              style={{ borderColor: rpgStats.rank.color, color: '#fff' }}
            >
              {rpgStats.rank.icon} Nvl {rpgStats.level} · {rpgStats.rank.title}
            </span>
            {rpgStats.streakDays > 0 && (
              <span className="stat-pill">🔥 {rpgStats.streakDays}d</span>
            )}
            <span className="stat-pill">🔥 {totalKcal.toLocaleString('es-ES')} kcal</span>
            <span className="stat-pill">🍔 {totalBurgers.toFixed(1)}</span>
            <span className="stat-pill">🍺 {totalBeers.toFixed(1)}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Link to="/perfil" className="user-badge">
              <img src={avatarSrc} alt={profile?.fullName || 'Atleta'} />
              <span>{profile?.fullName?.split(' ')[0] || 'Atleta'}</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              style={{
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#fca5a5',
                padding: '7px 12px',
                borderRadius: 99,
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              🚪 Salir
            </button>
          </div>
        </div>
      </header>

      <nav className="app-nav">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <main className="app-main">
        <Outlet />
      </main>

      <footer
        style={{
          marginTop: 40,
          padding: '18px 16px 28px',
          borderTop: '1px solid var(--border)',
          textAlign: 'center',
          fontSize: '0.78rem',
          color: 'var(--muted)',
          lineHeight: 1.5,
        }}
      >
        Idea original y Diseño didáctico: <strong style={{ color: 'var(--text)' }}>Jorge Centeno Blanco</strong>{' '}
        | Desarrollo y Programación (asistida por IA Gemini):{' '}
        <strong style={{ color: 'var(--text)' }}>Luis Javier Prieto Moral</strong> —{' '}
        <span style={{ color: 'var(--accent)', fontWeight: 700 }}>
          Diciembre 2026
        </span>
      </footer>
    </div>
  )
}