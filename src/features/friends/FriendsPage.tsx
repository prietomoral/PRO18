import { useEffect, useState } from 'react'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from '@/features/workout-log/useWorkoutStore'

interface GroupMember {
  id: string
  fullName: string
  email: string
  avatarUrl?: string
  experienceLevel?: string
}

export function FriendsPage() {
  const { user } = useAuthStore()
  const { workouts } = useWorkoutStore()
  const [members, setMembers] = useState<GroupMember[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadMembers() {
      setLoading(true)
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, avatar_url, experience_level')

      if (!error && data) {
        setMembers(
          data.map((row) => ({
            id: row.id,
            fullName: row.full_name || 'Atleta',
            email: row.email || '',
            avatarUrl: row.avatar_url || undefined,
            experienceLevel: row.experience_level || undefined,
          }))
        )
      }
      setLoading(false)
    }

    loadMembers()
  }, [])

  const q = search.toLowerCase().trim()

  const rankedMembers = members
    .filter((m) => m.fullName.toLowerCase().includes(q) || m.email.toLowerCase().includes(q))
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
    .sort((a, b) => b.kcal - a.kcal)

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h2>👥 Atletas Registrados en PRO 18</h2>
        <span className="brand-pill">{members.length} ATLETAS</span>
      </div>
      <p style={{ color: 'var(--muted)', fontSize: '0.9rem', marginBottom: 14 }}>
        Ranking y actividad en tiempo real de tus compañeros de entrenamiento.
      </p>

      <input
        type="text"
        placeholder="Buscar compañero por nombre o correo..."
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
                  <span style={{ fontWeight: 900, fontSize: '0.95rem', color: idx === 0 ? '#facc15' : 'var(--muted)', width: 22 }}>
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
                        <span style={{ color: 'var(--accent)', fontSize: '0.76rem' }}>(Tú)</span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{m.email}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span className="stat-pill">🏋️ {m.sessionsCount} ses.</span>
                  <span className="stat-pill">🔥 {m.kcal.toLocaleString('es-ES')} kcal</span>
                  <span className="stat-pill">🍔 {m.burgers.toFixed(1)}</span>
                  <span className="stat-pill">🍺 {m.beers.toFixed(1)}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}