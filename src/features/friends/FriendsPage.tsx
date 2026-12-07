import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from '@/features/workout-log/useWorkoutStore'
import { getPrivacyFromMetadata } from '@/features/profile/PrivacySettingsCard'

interface GroupMember {
  id: string
  fullName: string
  email: string
  avatarUrl?: string
  experienceLevel?: string
  shareInGroups: boolean
  shareEmail: boolean
  shareStats: boolean
}

export function FriendsPage() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { workouts } = useWorkoutStore()
  const [members, setMembers] = useState<GroupMember[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  const myPrivacy = getPrivacyFromMetadata(user?.user_metadata)

  useEffect(() => {
    async function loadMembers() {
      setLoading(true)
      // Intentamos leer columnas de privacidad si existen; si no, hacemos fallback seguro
      let { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, avatar_url, experience_level, share_in_groups, share_email, share_stats')

      if (error) {
        const fallback = await supabase
          .from('profiles')
          .select('id, full_name, email, avatar_url, experience_level')
        data = fallback.data as typeof data
        error = fallback.error
      }

      if (!error && data) {
        setMembers(
          data.map((row: Record<string, unknown>) => {
            const isMe = row.id === user?.id
            return {
              id: String(row.id),
              fullName: String(row.full_name || 'Atleta'),
              email: String(row.email || ''),
              avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
              experienceLevel: row.experience_level ? String(row.experience_level) : undefined,
              shareInGroups: isMe ? myPrivacy.shareInGroups : row.share_in_groups !== false,
              shareEmail: isMe ? myPrivacy.shareEmail : row.share_email === true,
              shareStats: isMe ? myPrivacy.shareStats : row.share_stats !== false,
            }
          })
        )
      }
      setLoading(false)
    }

    loadMembers()
  }, [user?.id, myPrivacy.shareInGroups, myPrivacy.shareEmail, myPrivacy.shareStats])

  const visibleMembers = members.filter((m) => m.shareInGroups || m.id === user?.id)
  const q = search.toLowerCase().trim()

  const rankedMembers = visibleMembers
    .filter((m) => {
      if (!q) return true
      const nameMatch = m.fullName.toLowerCase().includes(q)
      const emailMatch = m.shareEmail && m.email.toLowerCase().includes(q)
      return nameMatch || emailMatch
    })
    .map((m) => {
      const mWorkouts = workouts.filter((w) => w.userId === m.id)
      const kcal = mWorkouts.reduce((s, w) => s + w.kcal, 0)
      const burgers = mWorkouts.reduce((s, w) => s + w.burgers, 0)
      const beers = mWorkouts.reduce((s, w) => s + w.beers, 0)
      return {
        ...m,
        sessionsCount: mWorkouts.length,
        kcal,
        burgers,
        beers,
      }
    })
    .sort((a, b) => {
      if (!a.shareStats && b.shareStats) return 1
      if (a.shareStats && !b.shareStats) return -1
      return b.kcal - a.kcal
    })

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
        <h2>👥 Atletas en PRO 18</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={() => navigate('/perfil')}
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
              padding: '5px 10px',
              borderRadius: 99,
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            🛡️ Mi privacidad
          </button>
          <span className="brand-pill">{visibleMembers.filter((m) => m.shareInGroups).length} PÚBLICOS</span>
        </div>
      </div>

      <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginBottom: 14 }}>
        Ranking y actividad compartida según las preferencias de privacidad de cada atleta.
      </p>

      {!myPrivacy.shareInGroups && (
        <div
          style={{
            marginBottom: 14,
            padding: '10px 14px',
            borderRadius: 10,
            background: 'rgba(249, 115, 22, 0.1)',
            border: '1px solid rgba(249, 115, 22, 0.35)',
            fontSize: '0.82rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span>🔒 Actualmente tienes tu perfil oculto para el resto del grupo.</span>
          <button
            type="button"
            onClick={() => navigate('/perfil')}
            style={{
              background: 'var(--accent)',
              color: '#fff',
              border: 'none',
              padding: '5px 10px',
              borderRadius: 8,
              fontSize: '0.76rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Cambiar en Perfil
          </button>
        </div>
      )}

      <input
        type="text"
        placeholder="Buscar compañero por nombre..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {loading ? (
        <div style={{ color: 'var(--muted)', padding: 20 }}>Cargando compañeros...</div>
      ) : rankedMembers.length === 0 ? (
        <div style={{ color: 'var(--muted)', padding: 20, textAlign: 'center' }}>
          No se encontraron atletas con ese filtro.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {rankedMembers.map((m, idx) => {
            const isMe = m.id === user?.id
            const avatar =
              m.avatarUrl ||
              `https://ui-avatars.com/api/?name=${encodeURIComponent(m.fullName)}&background=f97316&color=fff&bold=true`

            return (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  background: 'var(--surface-2)',
                  padding: 14,
                  borderRadius: 12,
                  border: `1px solid ${isMe ? 'var(--accent)' : 'var(--border)'}`,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontWeight: 900, fontSize: '0.95rem', color: idx === 0 && m.shareStats ? '#facc15' : 'var(--muted)', width: 22 }}>
                    #{idx + 1}
                  </span>
                  <img
                    src={avatar}
                    alt={m.fullName}
                    style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover' }}
                  />
                  <div>
                    <div style={{ fontWeight: 800 }}>
                      {m.fullName}{' '}
                      {isMe && (
                        <span style={{ color: 'var(--accent)', fontSize: '0.76rem' }}>
                          {m.shareInGroups ? '(Tú)' : '(Tú · Oculto al grupo)'}
                        </span>
                      )}
                    </div>
                    {m.shareEmail && m.email && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{m.email}</div>
                    )}
                  </div>
                </div>

                {m.shareStats ? (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <span className="stat-pill">🏋️ {m.sessionsCount} ses.</span>
                    <span className="stat-pill">🔥 {m.kcal.toLocaleString('es-ES')} kcal</span>
                    <span className="stat-pill">🍔 {m.burgers.toFixed(1)}</span>
                    <span className="stat-pill">🍺 {m.beers.toFixed(1)}</span>
                  </div>
                ) : (
                  <span
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--muted)',
                      background: 'var(--bg)',
                      padding: '6px 12px',
                      borderRadius: 99,
                      border: '1px solid var(--border)',
                    }}
                  >
                    🔒 Estadísticas privadas
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}