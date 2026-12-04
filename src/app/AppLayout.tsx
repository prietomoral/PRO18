import { NavLink, Outlet, Link } from 'react-router-dom'
import { useAuthStore } from '@/features/auth/useAuthStore'

const NAV_ITEMS = [
  { to: '/registrar', icon: '⚡', label: 'Entrenar' },
  { to: '/historial', icon: '📋', label: 'Historial' },
  { to: '/analiticas', icon: '📊', label: 'Analíticas' },
  { to: '/retos', icon: '🏆', label: 'Retos' },
  { to: '/companeros', icon: '👥', label: 'Grupo' },
  { to: '/perfil', icon: '👤', label: 'Perfil' },
]

export function AppLayout() {
  const profile = useAuthStore((s) => s.profile)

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

          <Link to="/perfil" className="user-badge">
            <img src={avatarSrc} alt={profile?.fullName || 'Atleta'} />
            <span>{profile?.fullName?.split(' ')[0] || 'Atleta'}</span>
          </Link>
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
    </div>
  )
}