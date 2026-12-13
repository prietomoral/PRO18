import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from '@/features/workout-log/useWorkoutStore'
import type { Challenge, ChallengeMetric, ChallengeType } from '@/domain/types'

function getMondayOfDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d.toISOString().split('T')[0]
}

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
  const [target, setTarget] = useState('2')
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
    setTarget('2')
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

  const myWorkouts = useMemo(
    () => workouts.filter((w) => w.userId === user?.id),
    [workouts, user?.id]
  )

  const todayIso = new Date().toISOString().split('T')[0]
  const currentMondayIso = getMondayOfDate(todayIso)
  const currentMonthPrefix = todayIso.slice(0, 7)

  const summaryStats = useMemo(() => {
    let weeklySessions = 0
    let monthlyRunKm = 0
    let totalRunKm = 0
    let monthlyRunCount = 0

    const activeWeeks = new Set<string>()

    for (const w of myWorkouts) {
      const monday = getMondayOfDate(w.date)
      activeWeeks.add(monday)

      if (w.date >= currentMondayIso) {
        weeklySessions += 1
      }

      const runKm = w.runningData?.distanceKm || 0
      if (runKm > 0) {
        totalRunKm += runKm
        if (w.date.startsWith(currentMonthPrefix)) {
          monthlyRunKm += runKm
          monthlyRunCount += 1
        }
      }
    }

    let consecutiveWeeks = 0
    const checkDate = new Date(`${currentMondayIso}T12:00:00`)
    if (!activeWeeks.has(currentMondayIso)) {
      checkDate.setDate(checkDate.getDate() - 7)
    }
    while (activeWeeks.has(checkDate.toISOString().split('T')[0])) {
      consecutiveWeeks += 1
      checkDate.setDate(checkDate.getDate() - 7)
    }

    return {
      weeklySessions,
      totalSessions: myWorkouts.length,
      monthlyRunKm: +monthlyRunKm.toFixed(1),
      totalRunKm: +totalRunKm.toFixed(1),
      monthlyRunCount,
      consecutiveWeeks,
    }
  }, [myWorkouts, currentMondayIso, currentMonthPrefix])

  const myWeeklyWorkouts = myWorkouts.filter((w) => w.date >= currentMondayIso)

  return (
    <div>
      {/* RESUMEN ABIERTO DE CONSTANCIA REAL (SIN NIVELES NI TOPES) */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          <h2 style={{ margin: 0 }}>📈 Tu Constancia Real</h2>
          <span className="brand-pill">SIN LÍMITES · A TU RITMO</span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: 10,
          }}
        >
          <div className="equiv-box">
            <div className="equiv-val" style={{ color: 'var(--accent)' }}>
              {summaryStats.weeklySessions}
            </div>
            <div className="equiv-lbl">⚡ Sesiones esta semana</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 4 }}>
              Total histórico: {summaryStats.totalSessions} entrenos
            </div>
          </div>

          <div className="equiv-box">
            <div className="equiv-val" style={{ color: '#2563eb' }}>
              {summaryStats.monthlyRunKm} km
            </div>
            <div className="equiv-lbl">🏃 Corridos este mes</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 4 }}>
              {summaryStats.monthlyRunCount} salidas · Total: {summaryStats.totalRunKm} km
            </div>
          </div>

          <div className="equiv-box">
            <div className="equiv-val" style={{ color: 'var(--green)' }}>
              {summaryStats.consecutiveWeeks} {summaryStats.consecutiveWeeks === 1 ? 'sem.' : 'sems.'}
            </div>
            <div className="equiv-lbl">📅 Semanas activas seguidas</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 4 }}>
              Sin penalizar días de descanso
            </div>
          </div>
        </div>
      </div>

      {/* RETOS PERSONALIZADOS */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          <h2>🏆 Retos Personales y del Grupo</h2>
          <button type="button" className="btn-primary" onClick={openNewModal}>
            + Crear Reto Propio
          </button>
        </div>

        {loading ? (
          <div style={{ color: 'var(--muted)', padding: 20 }}>Cargando retos...</div>
        ) : challenges.length === 0 ? (
          <div style={{ color: 'var(--muted)', padding: '28px 12px', textAlign: 'center', fontSize: '0.9rem' }}>
            Si quieres marcarte algún reto puntual, pulsa <strong>+ Crear Reto Propio</strong> (por ejemplo: 2 sesiones esta semana o hamburguesas/cervezas con el grupo).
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
              placeholder="Ej: 2 sesiones esta semana"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <label>Tipo de reto</label>
            <select value={type} onChange={(e) => setType(e.target.value as ChallengeType)}>
              <option value="individual_weekly">Individual semanal (lunes a domingo)</option>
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