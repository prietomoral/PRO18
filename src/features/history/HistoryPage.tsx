import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from '@/features/workout-log/useWorkoutStore'
import { formatSecondsToClock } from '@/domain/workoutCalculator'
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

function detectDisciplineBadge(w: WorkoutSession): { label: string; color: string; bg: string } {
  const txt = w.rawText.toLowerCase()
  const hasWeights = Object.values(w.weights || {}).some((kg) => kg > 0) || (w.tonnage || 0) > 0
  const hasRunData = Boolean(w.runningData && w.runningData.distanceKm > 0) || (w.modalities?.R ?? 0) > 0

  if (/hyrox|sled\s*push|sled\s*pull|farmers?\s*carry|sandbag/i.test(txt)) {
    return { label: '🔥 Hyrox', color: '#ea580c', bg: 'rgba(249, 115, 22, 0.14)' }
  }
  if (/amrap|emom|for\s*time|wod|metcon|wall\s*balls?|thrusters?|snatch|clean|burpees?/i.test(txt)) {
    return { label: '⚡ Cross Training', color: '#f97316', bg: 'rgba(249, 115, 22, 0.14)' }
  }
  if (
    /calistenia|dominadas?|pull\s*ups?|fondos?|dips?|muscle\s*ups?|flexiones|push\s*ups?|l-sit|handstand|pino|colgado\s*(?:en|de)\s*(?:la\s*)?barra|dead\s*hang|plancha|plank|hollow/i.test(
      txt
    ) &&
    !hasWeights &&
    !hasRunData
  ) {
    return { label: '🤸 Calistenia', color: '#16a34a', bg: 'rgba(34, 197, 94, 0.14)' }
  }
  if (
    (hasRunData ||
      /\b(run|running|correr|corriendo|carrera|trote|rodaje|marat[oó]n|fartlek)\b/i.test(txt) ||
      /\b\d+(?:[.,]\d+)?\s*(?:km|k)\b/i.test(txt)) &&
    !hasWeights
  ) {
    return { label: '🏃 Running', color: '#2563eb', bg: 'rgba(59, 130, 246, 0.14)' }
  }
  if (hasWeights || /sentadilla|squat|peso\s*muerto|deadlift|press/i.test(txt)) {
    return { label: '🏋️ Fuerza / Cross', color: '#9333ea', bg: 'rgba(168, 85, 247, 0.14)' }
  }
  return { label: '💪 Entreno', color: 'var(--accent)', bg: 'rgba(249, 115, 22, 0.12)' }
}

export function HistoryPage() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { workouts, setSelectedWorkout, deleteWorkout } = useWorkoutStore()
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'sessions' | 'prs'>('sessions')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const myWorkouts = workouts.filter((w) => w.userId === user?.id)

  // Récords Personales (PRs) de carga máxima por ejercicio
  const prs: Record<string, { weight: number; date: string }> = {}
  myWorkouts.forEach((w) => {
    Object.entries(w.weights || {}).forEach(([exName, kg]) => {
      if (kg > 0 && (!prs[exName] || kg > prs[exName].weight)) {
        prs[exName] = { weight: kg, date: w.date }
      }
    })
  })
  const prEntries = Object.entries(prs).sort((a, b) => b[1].weight - a[1].weight)

  // Mejores marcas de tiempo en Running calculadas directamente desde el historial real
  const bestRunsByDistance: Record<
    string,
    { id: string; name: string; bestTimeSec: number; paceFormatted: string; date: string }
  > = {}

  myWorkouts.forEach((w) => {
    const rd = w.runningData
    if (!rd || rd.distanceKm <= 0 || rd.durationSec <= 0) return

    const bucket =
      Math.abs(rd.distanceKm - 1) <= 0.05
        ? 'Running 1K (1 km)'
        : Math.abs(rd.distanceKm - 5) <= 0.15
          ? 'Running 5K (5 km)'
          : Math.abs(rd.distanceKm - 10) <= 0.25
            ? 'Running 10K (10 km)'
            : Math.abs(rd.distanceKm - 21.1) <= 0.4
              ? 'Media Maratón (21.1 km)'
              : `Running ${rd.distanceKm} km`

    if (!bestRunsByDistance[bucket] || rd.durationSec < bestRunsByDistance[bucket].bestTimeSec) {
      bestRunsByDistance[bucket] = {
        id: `${bucket}-${w.id}`,
        name: bucket,
        bestTimeSec: rd.durationSec,
        paceFormatted: rd.paceFormatted,
        date: w.date,
      }
    }
  })

  const runningPrEntries = Object.values(bestRunsByDistance).sort(
    (a, b) => a.bestTimeSec - b.bestTimeSec
  )

  const totalPrCount = prEntries.length + runningPrEntries.length

  const filteredWorkouts = myWorkouts.filter(
    (w) =>
      w.rawText.toLowerCase().includes(search.toLowerCase()) ||
      w.date.includes(search) ||
      detectDisciplineBadge(w).label.toLowerCase().includes(search.toLowerCase())
  )

  function handleToggleExpand(id: string) {
    setExpandedId((prev) => (prev === id ? null : id))
  }

  function handleOpenInSummary(e: React.MouseEvent, w: WorkoutSession) {
    e.stopPropagation()
    setSelectedWorkout(w)
    navigate('/registrar')
  }

  async function handleDelete(e: React.MouseEvent, id: string) {
    e.stopPropagation()
    await deleteWorkout(id)
    if (expandedId === id) setExpandedId(null)
  }

  return (
    <div>
      {/* SELECTOR DE SUB-PESTAÑAS */}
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
          🏅 Récords PRs ({totalPrCount})
        </button>
      </div>

      {activeTab === 'sessions' ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2>📋 Historial ({myWorkouts.length})</h2>
            <span className="brand-pill">TOCA PARA VER DETALLE</span>
          </div>

          <input
            type="text"
            placeholder="Buscar por fecha, tipo (Cross, Calistenia, Running) o ejercicio..."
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
                const isExpanded = expandedId === w.id
                const badge = detectDisciplineBadge(w)
                const runData = w.runningData
                const weightTags = Object.entries(w.weights || {})
                  .filter(([, kg]) => kg !== 0)
                  .map(([name, kg]) => `${formatExerciseLabel(name)}: ${kg > 0 ? `+${kg}` : kg} kg`)

                const effectiveTonnage =
                  (w.tonnage || 0) > 0
                    ? w.tonnage
                    : Math.round(
                        Object.entries(w.weights || {})
                          .filter(([, kg]) => kg > 0)
                          .reduce((sum, [ex, kg]) => sum + kg * (w.repsMap?.[ex] || 15), 0)
                      )

                return (
                  <div
                    key={w.id}
                    onClick={() => handleToggleExpand(w.id)}
                    style={{
                      background: 'var(--surface-2)',
                      border: `1px solid ${isExpanded ? 'var(--accent)' : 'var(--border)'}`,
                      borderRadius: 12,
                      padding: '12px 14px',
                      cursor: 'pointer',
                      transition: 'border-color 0.15s ease',
                    }}
                  >
                    {/* VISTA COMPACTA: FECHA · DISCIPLINA · CALORÍAS */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text)' }}>
                          📅 {w.date}
                        </span>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 800,
                            padding: '3px 9px',
                            borderRadius: 99,
                            background: badge.bg,
                            color: badge.color,
                          }}
                        >
                          {badge.label}
                        </span>
                        {runData && runData.distanceKm > 0 && (
                          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#2563eb' }}>
                            {runData.distanceKm} km · {runData.paceFormatted}
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--accent)' }}>
                          🔥 {w.kcal} kcal
                        </span>
                        <span style={{ fontSize: '0.78rem', color: 'var(--muted)', fontWeight: 800 }}>
                          {isExpanded ? '▲' : '▼'}
                        </span>
                      </div>
                    </div>

                    {/* DETALLE DESPLEGABLE AL PINCHAR */}
                    {isExpanded && (
                      <div
                        style={{
                          marginTop: 12,
                          paddingTop: 12,
                          borderTop: '1px solid var(--border)',
                        }}
                      >
                        <div style={{ fontSize: '0.88rem', lineHeight: 1.45, marginBottom: 10 }}>
                          {w.rawText}
                        </div>

                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              background: 'var(--bg)',
                              padding: '4px 8px',
                              borderRadius: 6,
                              border: '1px solid var(--border)',
                            }}
                          >
                            🍔 {w.burgers.toFixed(1)} · 🍺 {w.beers.toFixed(1)}
                          </span>

                          {runData && runData.distanceKm > 0 && (
                            <span
                              style={{
                                fontSize: '0.75rem',
                                fontWeight: 800,
                                color: '#2563eb',
                                background: 'rgba(59, 130, 246, 0.12)',
                                padding: '4px 8px',
                                borderRadius: 6,
                              }}
                            >
                              🏃 {runData.distanceKm} km · ⏱️ {runData.durationFormatted} · ⚡ {runData.paceFormatted}
                            </span>
                          )}

                          {effectiveTonnage > 0 && (
                            <span
                              style={{
                                fontSize: '0.75rem',
                                fontWeight: 800,
                                color: 'var(--green)',
                                background: 'rgba(16,185,129,0.12)',
                                padding: '4px 8px',
                                borderRadius: 6,
                              }}
                            >
                              🏋️ {effectiveTonnage.toLocaleString('es-ES')} kg totales
                            </span>
                          )}

                          {weightTags.map((tag) => (
                            <span
                              key={tag}
                              style={{
                                fontSize: '0.75rem',
                                color: 'var(--text)',
                                background: 'var(--bg)',
                                padding: '4px 8px',
                                borderRadius: 6,
                                border: '1px solid var(--border)',
                              }}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <button
                            type="button"
                            onClick={(e) => handleOpenInSummary(e, w)}
                            style={{
                              background: 'rgba(249, 115, 22, 0.14)',
                              border: '1px solid var(--accent)',
                              color: 'var(--accent)',
                              padding: '6px 12px',
                              borderRadius: 8,
                              fontSize: '0.78rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            🧬 Ver mapa muscular y feedback
                          </button>

                          <button
                            type="button"
                            className="btn-danger"
                            style={{ padding: '6px 10px', fontSize: '0.76rem' }}
                            onClick={(e) => handleDelete(e, w.id)}
                          >
                            🗑️ Borrar
                          </button>
                        </div>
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

          {totalPrCount === 0 ? (
            <div style={{ color: 'var(--muted)', padding: '28px 10px', textAlign: 'center', fontSize: '0.9rem' }}>
              Cuando registres ejercicios con carga externa (barra, mancuernas, trineo, kettlebell...) o carreras de 1K/5K/10K/21K, aquí aparecerán automáticamente tus marcas máximas.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {runningPrEntries.map((rpr) => (
                <div
                  key={rpr.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    background: 'var(--surface-2)',
                    border: '1px solid rgba(59, 130, 246, 0.35)',
                    borderRadius: 12,
                    padding: '12px 16px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>
                      🏃 {rpr.name}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                      {rpr.date ? `Conseguido el ${rpr.date}` : ''}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#2563eb', lineHeight: 1.1 }}>
                      ⏱️ {formatSecondsToClock(rpr.bestTimeSec)}
                    </div>
                    <div
                      style={{
                        marginTop: 4,
                        display: 'inline-block',
                        fontSize: '0.84rem',
                        fontWeight: 800,
                        color: '#2563eb',
                        background: 'rgba(59, 130, 246, 0.14)',
                        padding: '2px 8px',
                        borderRadius: 6,
                      }}
                    >
                      ⚡ {rpr.paceFormatted}
                    </div>
                  </div>
                </div>
              ))}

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
                      🏋️ {formatExerciseLabel(exName)}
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