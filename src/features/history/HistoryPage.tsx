import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from '@/features/workout-log/useWorkoutStore'
import type { WorkoutSession } from '@/domain/types'

const EXERCISE_LABELS: Record<string, string> = {
  pull_up: 'Dominadas (Lastre)',
  dips: 'Fondos (Lastre)',
  muscle_up: 'Muscle-Up (Lastre)',
  wall_ball: 'Wall Ball',
  kettlebell: 'Kettlebell',
  dumbbell: 'Mancuerna / Dumbbell',
  power_clean: 'Clean / Cargada',
  snatch: 'Snatch / Arrancada',
  thruster: 'Thruster',
  squat: 'Sentadilla con peso',
  deadlift: 'Peso muerto',
  press: 'Press hombro / banca',
  sled_push: 'Sled Push (Trineo)',
  sled_pull: 'Sled Pull (Trineo)',
  farmers_carry: 'Farmers Carry',
  sandbag: 'Sandbag (Saco)',
}

function formatExerciseLabel(key: string): string {
  if (EXERCISE_LABELS[key]) return EXERCISE_LABELS[key]
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (l) => l.toUpperCase())
}

export function HistoryPage() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { workouts, setSelectedWorkout, deleteWorkout } = useWorkoutStore()
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'sessions' | 'prs'>('sessions')

  const myWorkouts = workouts.filter((w) => w.userId === user?.id)

  // Calcular Récords Personales (PRs) de carga máxima por ejercicio
  const prs: Record<string, { weight: number; date: string }> = {}
  myWorkouts.forEach((w) => {
    Object.entries(w.weights || {}).forEach(([exName, kg]) => {
      if (kg > 0 && (!prs[exName] || kg > prs[exName].weight)) {
        prs[exName] = { weight: kg, date: w.date }
      }
    })
  })
  const prEntries = Object.entries(prs).sort((a, b) => b[1].weight - a[1].weight)

  const filteredWorkouts = myWorkouts.filter(
    (w) =>
      w.rawText.toLowerCase().includes(search.toLowerCase()) ||
      w.date.includes(search)
  )

  function handleInspectWorkout(w: WorkoutSession) {
    setSelectedWorkout(w)
    navigate('/registrar')
  }

  async function handleDelete(e: React.MouseEvent, id: string) {
    e.stopPropagation()
    await deleteWorkout(id)
  }

  return (
    <div>
      {/* SELECTOR DE SUB-PESTAÑAS PARA NO MEZCLAR HISTORIAL Y RÉCORDS */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          marginBottom: 14,
          background: 'var(--surface)',
          padding: 6,
          borderRadius: 12,
          border: '1px solid var(--border)',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('sessions')}
          style={{
            flex: 1,
            padding: '10px 12px',
            borderRadius: 9,
            border: 'none',
            fontWeight: 800,
            fontSize: '0.86rem',
            cursor: 'pointer',
            background: activeTab === 'sessions' ? 'var(--accent)' : 'transparent',
            color: activeTab === 'sessions' ? '#fff' : 'var(--muted)',
          }}
        >
          📋 Historial ({myWorkouts.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('prs')}
          style={{
            flex: 1,
            padding: '10px 12px',
            borderRadius: 9,
            border: 'none',
            fontWeight: 800,
            fontSize: '0.86rem',
            cursor: 'pointer',
            background: activeTab === 'prs' ? 'var(--accent)' : 'transparent',
            color: activeTab === 'prs' ? '#fff' : 'var(--muted)',
          }}
        >
          🏅 Récords PRs ({prEntries.length})
        </button>
      </div>

      {activeTab === 'sessions' ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2>📋 Historial ({myWorkouts.length})</h2>
            <span className="brand-pill">TUS SESIONES</span>
          </div>

          <input
            type="text"
            placeholder="Buscar por ejercicio, fecha (2026-...) o texto..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          {filteredWorkouts.length === 0 ? (
            <div style={{ color: 'var(--muted)', padding: '28px 10px', textAlign: 'center', fontSize: '0.9rem' }}>
              {myWorkouts.length === 0
                ? 'Aún no tienes entrenamientos guardados.'
                : 'No hay entrenamientos que coincidan con tu búsqueda.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filteredWorkouts.map((w) => {
                const weightTags = Object.entries(w.weights || {})
                  .filter(([, kg]) => kg > 0)
                  .map(([name, kg]) => `${formatExerciseLabel(name)}: ${kg} kg`)

                return (
                  <div
                    key={w.id}
                    onClick={() => handleInspectWorkout(w)}
                    style={{
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      borderRadius: 12,
                      padding: '12px 14px',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--accent)' }}>
                        📅 {w.date}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 800 }}>
                          🔥 {w.kcal} kcal · 🍔 {w.burgers.toFixed(1)} · 🍺 {w.beers.toFixed(1)}
                        </span>
                        <button
                          type="button"
                          className="btn-danger"
                          style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                          onClick={(e) => handleDelete(e, w.id)}
                        >
                          🗑️
                        </button>
                      </div>
                    </div>

                    <div style={{ fontSize: '0.9rem', lineHeight: 1.4 }}>{w.rawText}</div>

                    {(weightTags.length > 0 || w.tonnage > 0) && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                        {w.tonnage > 0 && (
                          <span
                            style={{
                              fontSize: '0.74rem',
                              fontWeight: 800,
                              color: 'var(--green)',
                              background: 'rgba(16,185,129,0.12)',
                              padding: '3px 8px',
                              borderRadius: 6,
                            }}
                          >
                            🏋️ {w.tonnage.toLocaleString('es-ES')} kg totales
                          </span>
                        )}
                        {weightTags.map((tag) => (
                          <span
                            key={tag}
                            style={{
                              fontSize: '0.74rem',
                              color: 'var(--text)',
                              background: 'var(--bg)',
                              padding: '3px 8px',
                              borderRadius: 6,
                              border: '1px solid var(--border)',
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="card">
          <h2 style={{ marginBottom: 14 }}>🏅 Récords Personales (PRs)</h2>

          {prEntries.length === 0 ? (
            <div style={{ color: 'var(--muted)', padding: '28px 10px', textAlign: 'center', fontSize: '0.9rem' }}>
              Cuando registres ejercicios con carga externa (barra, mancuernas, trineo, kettlebell...), aquí aparecerán automáticamente tus marcas máximas.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {prEntries.map(([exName, info]) => (
                <div
                  key={exName}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: '12px 16px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>
                      {formatExerciseLabel(exName)}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                      Conseguido el {info.date}
                    </div>
                  </div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--accent)' }}>
                    {info.weight} kg
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}