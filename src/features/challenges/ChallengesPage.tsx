import { useEffect, useState } from 'react'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from '@/features/workout-log/useWorkoutStore'
import type { Challenge, ChallengeMetric, ChallengeType } from '@/domain/types'

export function ChallengesPage() {
  const { user } = useAuthStore()
  const { workouts } = useWorkoutStore()

  const [challenges, setChallenges] = useState<Challenge[]>([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [type, setType] = useState<ChallengeType>('individual_weekly')
  const [metric, setMetric] = useState<ChallengeMetric>('sessions')
  const [target, setTarget] = useState('3')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    loadChallenges()
  }, [])

  async function loadChallenges() {
    setLoading(true)
    const { data, error } = await supabase
      .from('challenges')
      .select('*')
      .order('created_at', { ascending: false })

    if (!error && data) {
      setChallenges(
        data.map((row) => ({
          id: row.id,
          createdBy: row.created_by,
          title: row.title,
          type: row.type as ChallengeType,
          metric: row.metric as ChallengeMetric,
          target: Number(row.target),
        }))
      )
    }
    setLoading(false)
  }

  function openNewModal() {
    setEditingId(null)
    setTitle('')
    setType('individual_weekly')
    setMetric('sessions')
    setTarget('3')
    setModalOpen(true)
  }

  function openEditModal(ch: Challenge) {
    setEditingId(ch.id)
    setTitle(ch.title)
    setType(ch.type)
    setMetric(ch.metric)
    setTarget(String(ch.target))
    setModalOpen(true)
  }

  async function handleSaveChallenge(e: React.FormEvent) {
    e.preventDefault()
    if (!user || !title.trim()) return
    setSaving(true)
    const numericTarget = Math.max(1, parseFloat(target) || 1)

    if (editingId) {
      await supabase
        .from('challenges')
        .update({ title: title.trim(), type, metric, target: numericTarget })
        .eq('id', editingId)
    } else {
      await supabase.from('challenges').insert({
        created_by: user.id,
        title: title.trim(),
        type,
        metric,
        target: numericTarget,
      })
    }

    setSaving(false)
    setModalOpen(false)
    loadChallenges()
  }

  async function handleDeleteChallenge(id: string) {
    await supabase.from('challenges').delete().eq('id', id)
    setChallenges((prev) => prev.filter((c) => c.id !== id))
  }

  const myWorkouts = workouts.filter((w) => w.userId === user?.id)

  // Para retos individuales semanales contamos los últimos 7 días
  const sevenDaysAgo = new Date()
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
  const myWeeklyWorkouts = myWorkouts.filter(
    (w) => new Date(w.date + 'T12:00:00') >= sevenDaysAgo
  )

  return (
    <div>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          <h2>🏆 Retos del Grupo y Objetivos Semanales</h2>
          <button type="button" className="btn-primary" onClick={openNewModal}>
            + Crear Reto Propio
          </button>
        </div>

        {loading ? (
          <div style={{ color: 'var(--muted)', padding: 20 }}>Cargando retos...</div>
        ) : challenges.length === 0 ? (
          <div style={{ color: 'var(--muted)', padding: '32px 12px', textAlign: 'center', fontSize: '0.9rem' }}>
            Aún no hay retos creados. Pulsa <strong>+ Crear Reto Propio</strong> para lanzar un objetivo semanal o un reto de hamburguesas/cervezas con el grupo.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {challenges.map((ch) => {
              const pool = ch.type === 'group_coop' ? workouts : myWeeklyWorkouts
              let currentVal = 0
              if (ch.metric === 'sessions') currentVal = pool.length
              else if (ch.metric === 'burgers') currentVal = pool.reduce((s, w) => s + w.burgers, 0)
              else if (ch.metric === 'beers') currentVal = pool.reduce((s, w) => s + w.beers, 0)
              else if (ch.metric === 'kcal') currentVal = pool.reduce((s, w) => s + w.kcal, 0)

              const pct = Math.min(100, Math.round((currentVal / ch.target) * 100))
              const unit =
                ch.metric === 'sessions'
                  ? 'sesiones'
                  : ch.metric === 'burgers'
                    ? '🍔'
                    : ch.metric === 'beers'
                      ? '🍺'
                      : 'kcal'
              const isMine = ch.createdBy === user?.id

              return (
                <div
                  key={ch.id}
                  style={{
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 16,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          background: 'rgba(249,115,22,0.15)',
                          color: 'var(--accent)',
                          padding: '3px 8px',
                          borderRadius: 6,
                          fontWeight: 800,
                        }}
                      >
                        {ch.type === 'group_coop' ? '👥 Cooperativo Grupo' : '👤 Individual Semanal'}
                      </span>
                      <h3 style={{ fontSize: '1.05rem', marginTop: 6 }}>{ch.title}</h3>
                    </div>

                    {isMine && (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="chip-btn"
                          style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                          onClick={() => openEditModal(ch)}
                        >
                          ✏️ Editar
                        </button>
                        <button
                          type="button"
                          className="btn-danger"
                          style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                          onClick={() => handleDeleteChallenge(ch.id)}
                        >
                          🗑️
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Barra de progreso */}
                  <div
                    style={{
                      width: '100%',
                      height: 12,
                      background: 'var(--bg)',
                      borderRadius: 99,
                      overflow: 'hidden',
                      border: '1px solid var(--border)',
                      margin: '12px 0 8px',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${pct}%`,
                        background:
                          pct >= 100
                            ? 'linear-gradient(90deg, #16a34a, #22c55e)'
                            : 'linear-gradient(90deg, var(--accent), #fb923c)',
                        transition: 'width 0.35s ease',
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: 'var(--muted)' }}>
                    <span>
                      Progreso:{' '}
                      <strong style={{ color: 'var(--text)' }}>
                        {Number.isInteger(currentVal) ? currentVal : currentVal.toFixed(1)} / {ch.target} {unit}
                      </strong>
                    </span>
                    <span style={{ fontWeight: 800, color: pct >= 100 ? 'var(--green)' : 'var(--accent)' }}>
                      {pct}%
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* MODAL CREAR / EDITAR RETO */}
      {modalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 100,
          }}
        >
          <form onSubmit={handleSaveChallenge} className="card" style={{ maxWidth: 460, width: '100%', marginBottom: 0 }}>
            <h2 style={{ marginBottom: 14 }}>{editingId ? 'Editar Reto' : 'Crear Reto Propio'}</h2>

            <label>Nombre del reto</label>
            <input
              type="text"
              required
              placeholder="Ej: Mínimo 3 entrenos a la semana"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <label>Tipo de reto</label>
            <select value={type} onChange={(e) => setType(e.target.value as ChallengeType)}>
              <option value="individual_weekly">Mínimo individual cada semana</option>
              <option value="group_coop">Meta cooperativa entre todo el grupo</option>
            </select>

            <label>Métrica a medir</label>
            <select value={metric} onChange={(e) => setMetric(e.target.value as ChallengeMetric)}>
              <option value="sessions">Número de entrenamientos</option>
              <option value="burgers">Hamburguesas quemadas (🍔)</option>
              <option value="beers">Cervezas quemadas (🍺)</option>
              <option value="kcal">Calorías totales (kcal)</option>
            </select>

            <label>Objetivo numérico</label>
            <input
              type="number"
              min={1}
              step="any"
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
              <button type="button" className="chip-btn" onClick={() => setModalOpen(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Guardando...' : 'Guardar Reto'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}