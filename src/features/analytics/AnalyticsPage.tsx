import { useMemo, useState } from 'react'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from '@/features/workout-log/useWorkoutStore'
import type { MuscleIntensity, MuscleKey } from '@/domain/types'
import { BodyHeatmapSvg } from '@/components/charts/BodyHeatmapSvg'

type PeriodFilter = 'week' | 'month' | 'year'

const WEEKDAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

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

function getWorkoutTonnageKg(w: {
  tonnage?: number
  weights?: Record<string, number>
  repsMap?: Record<string, number>
}): number {
  if ((w.tonnage || 0) > 0) return w.tonnage!
  const entries = Object.entries(w.weights || {}).filter(([, kg]) => (kg ?? 0) > 0)
  if (entries.length === 0) return 0
  return Math.round(
    entries.reduce((sum, [ex, kg]) => {
      const reps = w.repsMap?.[ex] || 15
      return sum + kg * reps
    }, 0)
  )
}

export function AnalyticsPage() {
  const { user } = useAuthStore()
  const { workouts } = useWorkoutStore()

  const [period, setPeriod] = useState<PeriodFilter>('week')
  const [fatigueDays, setFatigueDays] = useState<7 | 14>(7)
  const [selectedExercise, setSelectedExercise] = useState<string>('ALL')
  const [calYear, setCalYear] = useState(() => new Date().getFullYear())
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth())

  const myWorkouts = useMemo(
    () => workouts.filter((w) => w.userId === user?.id),
    [workouts, user?.id]
  )

  // ---------------------------------------------------------------------------
  // 1. EVOLUCIÓN GENERAL (SEMANAL / MENSUAL / ANUAL)
  // ---------------------------------------------------------------------------
  const periodStats = useMemo(() => {
    const todayMidday = new Date()
    todayMidday.setHours(12, 0, 0, 0)
    const daysLimit = period === 'week' ? 7 : period === 'month' ? 30 : 365
    const filtered = myWorkouts.filter((w) => {
      const diffDays = (todayMidday.getTime() - new Date(w.date + 'T12:00:00').getTime()) / 86400000
      return diffDays >= -1 && diffDays <= daysLimit
    })
    const sumKcal = filtered.reduce((s, w) => s + w.kcal, 0)
    const sumTon = filtered.reduce((s, w) => s + getWorkoutTonnageKg(w), 0)
    const recentBars = [...filtered].reverse().slice(-8)
    const maxKcal = Math.max(...recentBars.map((w) => w.kcal), 500)
    return { filtered, sumKcal, sumTon, recentBars, maxKcal }
  }, [myWorkouts, period])

  // ---------------------------------------------------------------------------
  // 2. CONSISTENCIA, RACHAS Y CALENDARIO MENSUAL
  // ---------------------------------------------------------------------------
  const calendarData = useMemo(() => {
    const byDate: Record<string, { kcal: number; maxMuscleLvl: number; text: string }> = {}
    myWorkouts.forEach((w) => {
      const vals = Object.values(w.muscles || {}) as number[]
      const maxLvl = vals.length > 0 ? Math.max(...vals) : 1
      if (!byDate[w.date]) {
        byDate[w.date] = { kcal: w.kcal, maxMuscleLvl: maxLvl, text: w.rawText }
      } else {
        byDate[w.date].kcal += w.kcal
        byDate[w.date].maxMuscleLvl = Math.max(byDate[w.date].maxMuscleLvl, maxLvl)
      }
    })

    const uniqueDates = Object.keys(byDate).sort()
    let bestStreak = 0
    let tempStreak = 0
    let prevDate: Date | null = null

    uniqueDates.forEach((dStr) => {
      const cur = new Date(dStr + 'T12:00:00')
      if (prevDate) {
        const gap = Math.round((cur.getTime() - prevDate.getTime()) / 86400000)
        tempStreak = gap <= 2 ? tempStreak + 1 : 1
      } else {
        tempStreak = 1
      }
      if (tempStreak > bestStreak) bestStreak = tempStreak
      prevDate = cur
    })

    let currentStreak = 0
    if (uniqueDates.length > 0) {
      const lastDate = new Date(uniqueDates[uniqueDates.length - 1] + 'T12:00:00')
      const daysSince = Math.round((Date.now() - lastDate.getTime()) / 86400000)
      if (daysSince <= 2) currentStreak = tempStreak
    }

    const monthDate = new Date(calYear, calMonth, 1)
    const monthLabel = monthDate.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate()
    const startOffset = (new Date(calYear, calMonth, 1, 12).getDay() + 6) % 7
    const weekdayCounts = [0, 0, 0, 0, 0, 0, 0]

    const today = new Date()
    today.setHours(23, 59, 59, 999)

    const days = Array.from({ length: daysInMonth }, (_, idx) => {
      const day = idx + 1
      const cellDate = new Date(calYear, calMonth, day, 12)
      const yyyy = cellDate.getFullYear()
      const mm = String(cellDate.getMonth() + 1).padStart(2, '0')
      const dd = String(day).padStart(2, '0')
      const dStr = `${yyyy}-${mm}-${dd}`
      const monIdx = (cellDate.getDay() + 6) % 7
      const isFuture = cellDate > today
      const info = !isFuture ? byDate[dStr] : undefined

      let bg = 'var(--surface-2)'
      let border = 'rgba(255,255,255,0.06)'
      if (info) {
        weekdayCounts[monIdx] += 1
        if (info.kcal >= 950 || (info.kcal >= 800 && info.maxMuscleLvl >= 3)) {
          bg = '#ef4444'
          border = '#f87171'
        } else if (info.kcal >= 700) {
          bg = '#f97316'
          border = '#fb923c'
        } else if (info.kcal >= 400) {
          bg = '#ea580c'
          border = '#f97316'
        } else {
          bg = '#ca8a04'
          border = '#eab308'
        }
      }

      return { day, dStr, isFuture, info, bg, border }
    })

    return { currentStreak, bestStreak, monthLabel, startOffset, days, weekdayCounts }
  }, [myWorkouts, calYear, calMonth])

  function handlePrevMonth() {
    if (calMonth === 0) {
      setCalMonth(11)
      setCalYear((y) => y - 1)
    } else {
      setCalMonth((m) => m - 1)
    }
  }

  function handleNextMonth() {
    if (calMonth === 11) {
      setCalMonth(0)
      setCalYear((y) => y + 1)
    } else {
      setCalMonth((m) => m + 1)
    }
  }

  // ---------------------------------------------------------------------------
  // 3. FATIGA MUSCULAR (RADAR + MAPA ANATÓMICO ACUMULADO)
  // ---------------------------------------------------------------------------
  const muscleData = useMemo(() => {
    const now = Date.now()
    const recent = myWorkouts.filter(
      (w) => (now - new Date(w.date + 'T12:00:00').getTime()) / 86400000 <= fatigueDays
    )

    const rawScores: Record<MuscleKey, number> = {
      chest: 0,
      shoulders: 0,
      arms: 0,
      core: 0,
      quads: 0,
      calves: 0,
      back: 0,
      lowerback: 0,
      glutes: 0,
      hamstrings: 0,
    }

    recent.forEach((w) => {
      Object.entries(w.muscles || {}).forEach(([m, lvl]) => {
        const key = m as MuscleKey
        if (rawScores[key] !== undefined) rawScores[key] += lvl ?? 0
      })
    })

    const maxSingle = Math.max(...Object.values(rawScores), 3)
    const accumulatedMap: Partial<Record<MuscleKey, MuscleIntensity>> = {}
    ;(Object.keys(rawScores) as MuscleKey[]).forEach((k) => {
      const v = rawScores[k]
      accumulatedMap[k] = v === 0 ? 0 : v >= maxSingle * 0.7 ? 3 : v >= maxSingle * 0.35 ? 2 : 1
    })

    const axes = [
      { label: 'Cuádriceps', val: rawScores.quads },
      { label: 'Empuje', val: Math.round((rawScores.chest + rawScores.shoulders) / 1.5) },
      { label: 'Tracción', val: Math.round((rawScores.back + rawScores.arms) / 1.5) },
      { label: 'Cad. Post.', val: Math.round((rawScores.glutes + rawScores.hamstrings + rawScores.lowerback) / 2) },
      { label: 'Core', val: rawScores.core },
      { label: 'Gemelos', val: rawScores.calves },
    ]

    const maxAxis = Math.max(...axes.map((a) => a.val), 6)
    const cx = 120
    const cy = 105
    const radius = 68
    const angleStep = (Math.PI * 2) / axes.length

    const dataPolygon = axes
      .map((ax, i) => {
        const ratio = Math.min(1, Math.max(0.12, ax.val / maxAxis))
        const ang = -Math.PI / 2 + i * angleStep
        return `${(cx + Math.cos(ang) * radius * ratio).toFixed(1)},${(cy + Math.sin(ang) * radius * ratio).toFixed(1)}`
      })
      .join(' ')

    const sorted = [...axes].sort((a, b) => b.val - a.val)

    return {
      recentCount: recent.length,
      accumulatedMap,
      axes,
      maxAxis,
      cx,
      cy,
      radius,
      angleStep,
      dataPolygon,
      topGroup: sorted[0],
      lowGroup: sorted[sorted.length - 1],
    }
  }, [myWorkouts, fatigueDays])

  // ---------------------------------------------------------------------------
  // 4. TRIÁNGULO DEL CROSS TRAINING (M / W / G)
  // ---------------------------------------------------------------------------
  const modalityData = useMemo(() => {
    let mCount = 0
    let wCount = 0
    let gCount = 0
    myWorkouts.forEach((w) => {
      mCount += w.modalities?.M || 0
      wCount += w.modalities?.W || 0
      gCount += w.modalities?.G || 0
    })
    const total = mCount + wCount + gCount || 1
    const pM = Math.round((mCount / total) * 100)
    const pW = Math.round((wCount / total) * 100)
    const pG = Math.max(0, 100 - pM - pW)
    const minMod = Math.min(pM, pW, pG)
    const weakLabel =
      pG === minMod
        ? 'Gimnásticos / Calistenia (dominadas, fondos, core)'
        : pW === minMod
          ? 'Halterofilia y Fuerza con carga'
          : 'Cardio / Running / Motor aeróbico'

    return { pM, pW, pG, balanced: minMod >= 22, minMod, weakLabel }
  }, [myWorkouts])

  // ---------------------------------------------------------------------------
  // 5. RATIO CARGA AGUDA VS CRÓNICA (ACWR CALIBRADO LOS PRIMEROS 28 DÍAS)
  // ---------------------------------------------------------------------------
  const acwrData = useMemo(() => {
    if (myWorkouts.length === 0) {
      return {
        points: ['-5s', '-4s', '-3s', '-2s', '-1s', 'Hoy'].map((label) => ({
          label,
          ratio: 1.0,
        })),
        currentRatio: 1.0,
        isCalibrating: true,
        daysTracked: 0,
      }
    }

    const firstWorkoutMs = Math.min(
      ...myWorkouts.map((w) => new Date(w.date + 'T12:00:00').getTime())
    )
    const nowMs = Date.now()
    const totalDaysTracked = Math.max(
      1,
      Math.min(28, Math.floor((nowMs - firstWorkoutMs) / 86400000) + 1)
    )

    const points: { label: string; ratio: number }[] = []
    for (let wIdx = 5; wIdx >= 0; wIdx--) {
      const endDay = wIdx * 7
      const pointMs = nowMs - endDay * 86400000

      // Semanas anteriores al primer registro en la app -> base neutra 1.00
      if (pointMs < firstWorkoutMs) {
        points.push({
          label: wIdx === 0 ? 'Hoy' : `-${wIdx}s`,
          ratio: 1.0,
        })
        continue
      }

      const acuteStart = endDay + 7
      const chronicStart = endDay + 28

      const acuteLoad = myWorkouts
        .filter((w) => {
          const age = (nowMs - new Date(w.date + 'T12:00:00').getTime()) / 86400000
          return age >= endDay && age < acuteStart
        })
        .reduce((s, w) => s + w.kcal, 0)

      const chronicTotal = myWorkouts
        .filter((w) => {
          const age = (nowMs - new Date(w.date + 'T12:00:00').getTime()) / 86400000
          return age >= endDay && age < chronicStart
        })
        .reduce((s, w) => s + w.kcal, 0)

      // Semanas reales transcurridas desde el primer entreno (entre 1 y 4 semanas)
      const daysSinceFirstAtPoint = Math.max(
        1,
        Math.min(28, Math.floor((pointMs - firstWorkoutMs) / 86400000) + 1)
      )
      const effectiveWeeks = Math.max(1, daysSinceFirstAtPoint / 7)
      const chronicWeeklyAvg = chronicTotal / effectiveWeeks

      const ratio = chronicWeeklyAvg > 0 ? +(acuteLoad / chronicWeeklyAvg).toFixed(2) : 1.0
      points.push({
        label: wIdx === 0 ? 'Hoy' : `-${wIdx}s`,
        ratio: Math.min(2.0, Math.max(0.2, ratio)),
      })
    }

    const currentRatio = points[points.length - 1]?.ratio ?? 1.0
    return {
      points,
      currentRatio,
      isCalibrating: totalDaysTracked < 28,
      daysTracked: totalDaysTracked,
    }
  }, [myWorkouts])

  // ---------------------------------------------------------------------------
  // 6. TONELAJE Y PICO RM (con respaldo de volumen cuando w.tonnage === 0)
  // ---------------------------------------------------------------------------
  const exerciseOptions = useMemo(() => {
    const set = new Set<string>()
    myWorkouts.forEach((w) => {
      Object.keys(w.weights || {}).forEach((k) => {
        if ((w.weights[k] ?? 0) > 0) set.add(k)
      })
    })
    return Array.from(set)
  }, [myWorkouts])

  const tonnageSessions = useMemo(() => {
    return [...myWorkouts]
      .reverse()
      .map((w) => {
        const entries = Object.entries(w.weights || {}).filter(([, kg]) => (kg ?? 0) > 0)

        if (selectedExercise === 'ALL') {
          const totalTon = getWorkoutTonnageKg(w)
          const maxKg = entries.length > 0 ? Math.max(...entries.map(([, kg]) => kg)) : 0
          if (totalTon <= 0 && maxKg <= 0) return null
          return { date: w.date.slice(5), tonnage: totalTon, maxKg }
        }

        const kg = w.weights?.[selectedExercise] ?? 0
        if (kg > 0) {
          const reps = w.repsMap?.[selectedExercise] || 15
          return { date: w.date.slice(5), tonnage: Math.round(kg * reps), maxKg: kg }
        }
        return null
      })
      .filter((s): s is { date: string; tonnage: number; maxKg: number } => Boolean(s && (s.tonnage > 0 || s.maxKg > 0)))
      .slice(-6)
  }, [myWorkouts, selectedExercise])

  const r = 52
  const circ = 2 * Math.PI * r
  const dashM = (modalityData.pM / 100) * circ
  const dashW = (modalityData.pW / 100) * circ
  const dashG = (modalityData.pG / 100) * circ

  return (
    <div>
      {/* BLOQUE 1: EVOLUCIÓN GENERAL */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          <h2>📊 Evolución de Rendimiento y Carga</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            {(['week', 'month', 'year'] as PeriodFilter[]).map((p) => (
              <button
                key={p}
                type="button"
                className={`chip-btn ${period === p ? 'active' : ''}`}
                onClick={() => setPeriod(p)}
              >
                {p === 'week' ? 'Semanal' : p === 'month' ? 'Mensual' : 'Anual'}
              </button>
            ))}
          </div>
        </div>

        <div className="equiv-boxes" style={{ marginBottom: 18 }}>
          <div className="equiv-box">
            <div className="equiv-val">{periodStats.filtered.length}</div>
            <div className="equiv-lbl">Sesiones en el periodo</div>
          </div>
          <div className="equiv-box">
            <div className="equiv-val">{periodStats.sumKcal.toLocaleString('es-ES')}</div>
            <div className="equiv-lbl">Calorías quemadas (kcal)</div>
          </div>
          <div className="equiv-box">
            <div className="equiv-val">
              {periodStats.sumTon >= 1000
                ? `${(periodStats.sumTon / 1000).toFixed(2)} t`
                : `${periodStats.sumTon.toLocaleString('es-ES')} kg`}
            </div>
            <div className="equiv-lbl">Tonelaje acumulado</div>
          </div>
        </div>

        <div style={{ background: 'var(--bg)', padding: 16, borderRadius: 12, border: '1px solid var(--border)' }}>
          {periodStats.recentBars.length === 0 ? (
            <div style={{ color: 'var(--muted)', textAlign: 'center', padding: 20, fontSize: '0.88rem' }}>
              No hay sesiones registradas en este periodo.
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', gap: 10, height: 180, paddingTop: 20 }}>
              {periodStats.recentBars.map((w) => {
                const hPct = Math.max(12, Math.round((w.kcal / periodStats.maxKcal) * 100))
                return (
                  <div key={w.id} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, marginBottom: 4 }}>{w.kcal}</span>
                    <div
                      style={{
                        width: '100%',
                        maxWidth: 42,
                        height: `${hPct}%`,
                        background: 'linear-gradient(180deg, var(--accent), #c2410c)',
                        borderRadius: '8px 8px 0 0',
                      }}
                    />
                    <span style={{ fontSize: '0.74rem', color: 'var(--muted)', marginTop: 6 }}>{w.date.slice(5)}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* BLOQUE 2: CONSISTENCIA Y CALENDARIO MENSUAL */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 800 }}>📅 Actividad por Día del Mes</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="stat-pill" style={{ color: 'var(--accent)' }}>
              ⚡ Racha actual: <strong>{calendarData.currentStreak}</strong> días
            </span>
            <span className="stat-pill" style={{ color: 'var(--green)' }}>
              🏆 Mejor racha: <strong>{calendarData.bestStreak}</strong> días
            </span>
          </div>
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--muted)', marginBottom: 14 }}>
          Cada casilla muestra la actividad consolidada de ese día con su color de intensidad.
        </p>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 10, padding: '8px 12px', marginBottom: 12 }}>
          <button type="button" className="chip-btn" style={{ padding: '5px 12px' }} onClick={handlePrevMonth}>
            ◀ Anterior
          </button>
          <span style={{ fontWeight: 800, fontSize: '0.95rem', textTransform: 'capitalize' }}>
            {calendarData.monthLabel}
          </span>
          <button type="button" className="chip-btn" style={{ padding: '5px 12px' }} onClick={handleNextMonth}>
            Siguiente ▶
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(36px, 1fr))', gap: 6 }}>
          {WEEKDAY_NAMES.map((wd) => (
            <div key={wd} style={{ textAlign: 'center', fontSize: '0.72rem', fontWeight: 800, color: 'var(--muted)', paddingBottom: 4 }}>
              {wd}
            </div>
          ))}

          {Array.from({ length: calendarData.startOffset }).map((_, i) => (
            <div key={`empty-${i}`} />
          ))}

          {calendarData.days.map((d) => (
            <div
              key={d.dStr}
              title={d.info ? `${d.dStr}: ${d.info.kcal} kcal — ${d.info.text}` : `${d.dStr}: Descanso`}
              style={{
                minHeight: 44,
                borderRadius: 9,
                background: d.bg,
                border: `1px solid ${d.border}`,
                opacity: d.isFuture ? 0.3 : 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 4,
              }}
            >
              <span style={{ fontSize: '0.84rem', fontWeight: 800 }}>{d.day}</span>
              {d.info && <span style={{ fontSize: '0.62rem', fontWeight: 700, marginTop: 2 }}>{d.info.kcal}</span>}
            </div>
          ))}
        </div>

        {/* Distribución por día de la semana */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          {WEEKDAY_NAMES.map((name, idx) => {
            const count = calendarData.weekdayCounts[idx]
            const maxWd = Math.max(...calendarData.weekdayCounts, 1)
            const isTop = count > 0 && count === maxWd
            return (
              <div
                key={name}
                style={{
                  background: isTop ? 'rgba(249,115,22,0.1)' : 'var(--bg)',
                  border: `1px solid ${isTop ? 'var(--accent)' : 'var(--border)'}`,
                  borderRadius: 8,
                  padding: '6px 4px',
                  textAlign: 'center',
                  fontSize: '0.74rem',
                }}
              >
                <span style={{ color: 'var(--muted)' }}>{name}</span>
                <strong style={{ display: 'block', color: 'var(--accent)', fontSize: '0.86rem', marginTop: 2 }}>
                  {count} d
                </strong>
              </div>
            )
          })}
        </div>
      </div>

      {/* BLOQUE 3 Y 4: RADAR MUSCULAR + TRIÁNGULO M/W/G */}
      <div className="grid-2">
        {/* FATIGA Y EQUILIBRIO MUSCULAR */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <h3 style={{ fontSize: '1.02rem', fontWeight: 800 }}>🧬 Fatiga y Equilibrio Muscular</h3>
            <div style={{ display: 'flex', gap: 6 }}>
              {([7, 14] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  className={`chip-btn ${fatigueDays === days ? 'active' : ''}`}
                  style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                  onClick={() => setFatigueDays(days)}
                >
                  {days} días
                </button>
              ))}
            </div>
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--muted)', marginBottom: 12 }}>
            Carga acumulada por cadena muscular para detectar descompensaciones.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 10, alignItems: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <svg viewBox="0 0 240 210" width="100%" style={{ maxWidth: 240 }}>
                {[0.33, 0.66, 1].map((scale) => {
                  const pts = muscleData.axes
                    .map((_, i) => {
                      const ang = -Math.PI / 2 + i * muscleData.angleStep
                      return `${(muscleData.cx + Math.cos(ang) * muscleData.radius * scale).toFixed(1)},${(muscleData.cy + Math.sin(ang) * muscleData.radius * scale).toFixed(1)}`
                    })
                    .join(' ')
                  return <polygon key={scale} points={pts} fill="none" stroke="#273142" strokeWidth="1" />
                })}

                {muscleData.axes.map((ax, i) => {
                  const ang = -Math.PI / 2 + i * muscleData.angleStep
                  const x2 = muscleData.cx + Math.cos(ang) * muscleData.radius
                  const y2 = muscleData.cy + Math.sin(ang) * muscleData.radius
                  const lx = muscleData.cx + Math.cos(ang) * (muscleData.radius + 20)
                  const ly = muscleData.cy + Math.sin(ang) * (muscleData.radius + 16)
                  return (
                    <g key={ax.label}>
                      <line x1={muscleData.cx} y1={muscleData.cy} x2={x2.toFixed(1)} y2={y2.toFixed(1)} stroke="#273142" strokeWidth="1" />
                      <text x={lx.toFixed(1)} y={ly.toFixed(1)} fill="#94a3b8" fontSize="9" fontWeight="700" textAnchor="middle" dominantBaseline="middle">
                        {ax.label}
                      </text>
                    </g>
                  )
                })}

                <polygon points={muscleData.dataPolygon} fill="rgba(249, 115, 22, 0.28)" stroke="#f97316" strokeWidth="2" />
              </svg>
            </div>

            <div style={{ textAlign: 'center', background: 'var(--bg)', padding: 8, borderRadius: 12, border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--muted)', marginBottom: 4, fontWeight: 700 }}>
                MAPA ACUMULADO
              </div>
              <BodyHeatmapSvg muscles={muscleData.accumulatedMap} width={155} height={145} showLabels={false} />
            </div>
          </div>

          <div style={{ marginTop: 12, fontSize: '0.8rem', color: 'var(--muted)', background: 'var(--bg)', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)' }}>
            {muscleData.recentCount === 0
              ? `Sin sesiones en los últimos ${fatigueDays} días. Registra un entrenamiento para analizar tu equilibrio.`
              : `🔥 Mayor fatiga acumulada en ${muscleData.topGroup.label}. Para equilibrar la semana, prioriza trabajo accesorio de ${muscleData.lowGroup.label}.`}
          </div>
        </div>

        {/* TRIÁNGULO DEL CROSS TRAINING (M / W / G) */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <h3 style={{ fontSize: '1.02rem', fontWeight: 800 }}>🔺 Triángulo (M · W · G)</h3>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: 99,
                background: modalityData.balanced ? 'rgba(34,197,94,0.15)' : 'rgba(234,179,8,0.15)',
                color: modalityData.balanced ? '#4ade80' : '#facc15',
              }}
            >
              {modalityData.balanced ? '✓ Equilibrado' : '⚠️ Desequilibrio'}
            </span>
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--muted)', marginBottom: 14 }}>
            Reparto entre Cardio/Running (M), Halterofilia/Fuerza (W) y Gimnásticos/Calistenia (G).
          </p>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', gap: 16, flexWrap: 'wrap' }}>
            <svg viewBox="0 0 150 150" width="145" height="145">
              <circle cx="75" cy="75" r={r} fill="none" stroke="#1b2230" strokeWidth="18" />
              <circle cx="75" cy="75" r={r} fill="none" stroke="#3b82f6" strokeWidth="18" strokeDasharray={`${dashM} ${circ}`} transform="rotate(-90 75 75)" />
              <circle cx="75" cy="75" r={r} fill="none" stroke="#f97316" strokeWidth="18" strokeDasharray={`${dashW} ${circ}`} strokeDashoffset={-dashM} transform="rotate(-90 75 75)" />
              <circle cx="75" cy="75" r={r} fill="none" stroke="#22c55e" strokeWidth="18" strokeDasharray={`${dashG} ${circ}`} strokeDashoffset={-(dashM + dashW)} transform="rotate(-90 75 75)" />
              <text x="75" y="72" fill="#f1f5f9" fontSize="13" fontWeight="900" textAnchor="middle">M·W·G</text>
              <text x="75" y="88" fill="#94a3b8" fontSize="9" textAnchor="middle">{myWorkouts.length} sesiones</text>
            </svg>

            <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', background: 'var(--bg)', border: '1px solid var(--border)', padding: '10px 12px', borderRadius: 10 }}>
                <span style={{ fontSize: '0.84rem' }}>🔵 Metcon / Running (M)</span>
                <strong>{modalityData.pM}%</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', background: 'var(--bg)', border: '1px solid var(--border)', padding: '10px 12px', borderRadius: 10 }}>
                <span style={{ fontSize: '0.84rem' }}>🟠 Halterofilia / Fuerza (W)</span>
                <strong>{modalityData.pW}%</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', background: 'var(--bg)', border: '1px solid var(--border)', padding: '10px 12px', borderRadius: 10 }}>
                <span style={{ fontSize: '0.84rem' }}>🟢 Gimnásticos / Calistenia (G)</span>
                <strong>{modalityData.pG}%</strong>
              </div>
            </div>
          </div>

          <div style={{ marginTop: 12, fontSize: '0.8rem', color: 'var(--muted)', background: 'var(--bg)', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)' }}>
            {modalityData.balanced
              ? 'Excelente reparto entre acondicionamiento aeróbico, fuerza y control corporal.'
              : `Tu punto débil actual es ${modalityData.weakLabel} (${modalityData.minMod}%). Incluye más bloques de este tipo esta semana.`}
          </div>
        </div>
      </div>

      {/* BLOQUE 5 Y 6: ACWR + TONELAJE Y PICO RM */}
      <div className="grid-2">
        {/* RATIO ACWR */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <h3 style={{ fontSize: '1.02rem', fontWeight: 800 }}>🛡️ Prevención de Lesiones (ACWR)</h3>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: 99,
                background: acwrData.isCalibrating
                  ? 'rgba(249,115,22,0.15)'
                  : acwrData.currentRatio > 1.3
                    ? 'rgba(239,68,68,0.15)'
                    : acwrData.currentRatio < 0.8
                      ? 'rgba(234,179,8,0.15)'
                      : 'rgba(34,197,94,0.15)',
                color: acwrData.isCalibrating
                  ? '#fb923c'
                  : acwrData.currentRatio > 1.3
                    ? '#f87171'
                    : acwrData.currentRatio < 0.8
                      ? '#facc15'
                      : '#4ade80',
              }}
            >
              {acwrData.isCalibrating
                ? `Calibrando (${acwrData.daysTracked}/28d) · ${acwrData.currentRatio.toFixed(2)}`
                : `Ratio: ${acwrData.currentRatio.toFixed(2)}`}
            </span>
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--muted)', marginBottom: 12 }}>
            {acwrData.isCalibrating ? (
              `Recopilando base histórica (${acwrData.daysTracked} de 28 días). Zona óptima: 0.80 – 1.30.`
            ) : (
              <>
                Carga Aguda (7d) vs. Crónica (28d). Zona óptima: <strong>0.80 – 1.30</strong>.
              </>
            )}
          </p>

          <div style={{ background: 'var(--bg)', padding: 12, borderRadius: 12, border: '1px solid var(--border)' }}>
            {(() => {
              const W = 420
              const H = 165
              const padL = 32
              const padR = 16
              const padT = 16
              const padB = 26
              const plotW = W - padL - padR
              const plotH = H - padT - padB
              const maxY = 1.8
              const toY = (val: number) => padT + plotH - (Math.min(maxY, val) / maxY) * plotH
              const toX = (i: number) => padL + (i / (acwrData.points.length - 1)) * plotW
              const y13 = toY(1.3)
              const y08 = toY(0.8)
              const polyPts = acwrData.points.map((p, i) => `${toX(i).toFixed(1)},${toY(p.ratio).toFixed(1)}`).join(' ')

              return (
                <svg viewBox={`0 0 ${W} ${H}`} width="100%">
                  <rect x={padL} y={y13.toFixed(1)} width={plotW} height={(y08 - y13).toFixed(1)} fill="rgba(34,197,94,0.14)" />
                  <line x1={padL} y1={y13.toFixed(1)} x2={W - padR} y2={y13.toFixed(1)} stroke="#22c55e" strokeDasharray="4 3" strokeWidth="1" />
                  <line x1={padL} y1={y08.toFixed(1)} x2={W - padR} y2={y08.toFixed(1)} stroke="#22c55e" strokeDasharray="4 3" strokeWidth="1" />
                  <text x={padL - 4} y={y13.toFixed(1)} fill="#4ade80" fontSize="8" textAnchor="end" dominantBaseline="middle">1.3</text>
                  <text x={padL - 4} y={y08.toFixed(1)} fill="#4ade80" fontSize="8" textAnchor="end" dominantBaseline="middle">0.8</text>
                  <polyline fill="none" stroke="#f97316" strokeWidth="2.5" points={polyPts} />
                  {acwrData.points.map((p, i) => {
                    const cx = toX(i)
                    const cy = toY(p.ratio)
                    const dotColor = p.ratio > 1.3 ? '#ef4444' : p.ratio < 0.8 ? '#eab308' : '#22c55e'
                    return (
                      <g key={p.label}>
                        <circle cx={cx.toFixed(1)} cy={cy.toFixed(1)} r="4" fill={dotColor} stroke="#0b0e14" strokeWidth="1.5" />
                        <text x={cx.toFixed(1)} y={(cy - 8).toFixed(1)} fill="#f1f5f9" fontSize="8.5" fontWeight="700" textAnchor="middle">
                          {p.ratio.toFixed(2)}
                        </text>
                        <text x={cx.toFixed(1)} y={H - 8} fill="#94a3b8" fontSize="8.5" textAnchor="middle">
                          {p.label}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              )
            })()}
          </div>
        </div>

        {/* TONELAJE Y PICO RM */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
            <h3 style={{ fontSize: '1.02rem', fontWeight: 800 }}>🏋️ Tonelaje y Pico RM</h3>
            <select
              value={selectedExercise}
              onChange={(e) => setSelectedExercise(e.target.value)}
              style={{ width: 'auto', marginBottom: 0, padding: '6px 10px', fontSize: '0.8rem' }}
            >
              <option value="ALL">Todos los ejercicios con carga</option>
              {exerciseOptions.map((ex) => (
                <option key={ex} value={ex}>
                  {formatExerciseLabel(ex)}
                </option>
              ))}
            </select>
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--muted)', marginBottom: 12 }}>
            Barras: volumen movido (kg × reps). Línea verde: carga máxima (kg).
          </p>

          <div style={{ background: 'var(--bg)', padding: 12, borderRadius: 12, border: '1px solid var(--border)' }}>
            {tonnageSessions.length === 0 ? (
              <div style={{ color: 'var(--muted)', fontSize: '0.85rem', padding: '32px 10px', textAlign: 'center' }}>
                Registra sesiones con carga externa para ver la curva de tonelaje y RM.
              </div>
            ) : (
              (() => {
                const W = 420
                const H = 165
                const padL = 36
                const padR = 32
                const padT = 18
                const padB = 26
                const plotW = W - padL - padR
                const plotH = H - padT - padB
                const maxTon = Math.max(...tonnageSessions.map((s) => s.tonnage), 1000)
                const maxRm = Math.max(...tonnageSessions.map((s) => s.maxKg), 50)
                const colW = plotW / tonnageSessions.length
                const linePts = tonnageSessions
                  .map((s, i) => {
                    const cx = padL + colW * i + colW / 2
                    const cy = padT + plotH - (s.maxKg / maxRm) * plotH
                    return `${cx.toFixed(1)},${cy.toFixed(1)}`
                  })
                  .join(' ')

                return (
                  <svg viewBox={`0 0 ${W} ${H}`} width="100%">
                    {tonnageSessions.map((s, i) => {
                      const barH = (s.tonnage / maxTon) * plotH
                      const bx = padL + colW * i + colW * 0.22
                      const bw = colW * 0.56
                      const by = padT + plotH - barH
                      return (
                        <g key={`${s.date}-${i}`}>
                          <rect x={bx.toFixed(1)} y={by.toFixed(1)} width={bw.toFixed(1)} height={barH.toFixed(1)} rx="4" fill="rgba(249,115,22,0.35)" stroke="#f97316" strokeWidth="1" />
                          <text x={(bx + bw / 2).toFixed(1)} y={H - 8} fill="#94a3b8" fontSize="8.5" textAnchor="middle">
                            {s.date}
                          </text>
                          <text x={(bx + bw / 2).toFixed(1)} y={H - 28} fill="#fdba74" fontSize="7.5" fontWeight="700" textAnchor="middle">
                            {(s.tonnage / 1000).toFixed(1)}t
                          </text>
                        </g>
                      )
                    })}
                    <polyline fill="none" stroke="#22c55e" strokeWidth="2.5" points={linePts} />
                    {tonnageSessions.map((s, i) => {
                      const cx = padL + colW * i + colW / 2
                      const cy = padT + plotH - (s.maxKg / maxRm) * plotH
                      return (
                        <g key={`rm-${s.date}-${i}`}>
                          <circle cx={cx.toFixed(1)} cy={cy.toFixed(1)} r="4" fill="#22c55e" stroke="#0b0e14" strokeWidth="1.5" />
                          <text x={cx.toFixed(1)} y={(cy - 7).toFixed(1)} fill="#4ade80" fontSize="8.5" fontWeight="800" textAnchor="middle">
                            {s.maxKg}kg
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                )
              })()
            )}
          </div>
        </div>
      </div>
    </div>
  )
}