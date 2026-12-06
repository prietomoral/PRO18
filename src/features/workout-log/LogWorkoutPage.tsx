import { useState } from 'react'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from './useWorkoutStore'
import { useVoiceInput } from './useVoiceInput'
import { MUSCLE_NAMES } from '@/domain/exercises'
import { computeWorkoutMetrics, parseWorkoutText } from '@/domain/workoutCalculator'
import { calculateWorkoutXp, computeGamificationStats } from '@/domain/gamification'
import { computeAchievements, detectNewPersonalRecords } from '@/domain/achievements'
import type { MuscleIntensity, MuscleKey } from '@/domain/types'
import { BodyHeatmapSvg } from '@/components/charts/BodyHeatmapSvg'
import { AthleteXpCard } from '@/components/gamification/AthleteXpCard'
import { AchievementsGrid } from '@/components/gamification/AchievementsGrid'
import { launchCelebrationConfetti } from '@/components/gamification/confetti'

const PRESET_WODS = [
  {
    label: '+ Running 5K',
    text: 'Hoy salí a correr 5 km con una media de 6 minutos el km',
  },
  {
    label: '+ Calistenia',
    text: 'Calistenia: 4x10 Dominadas pronas, 4x15 Fondos en paralelas, 3x20 Flexiones, 3x30s L-sit',
  },
  {
    label: '+ WOD Metcon',
    text: "AMRAP 18': 5 Power Clean con 60 kg, 10 Dumbbell Snatch con 20 kg, 15 Wall Balls con 9 kg, 200m Run",
  },
  {
    label: '+ Simulacro Hyrox',
    text: 'Simulacro Hyrox: 1000m Run, 50m Sled Push, 50m Sled Pull, 80m Burpees, 1000m Row, 200m Farmers Carry, 100m Sandbag Lunges, 100 Wall Balls',
  },
]

function getIsoDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().split('T')[0]
}

export function LogWorkoutPage() {
  const { user, profile } = useAuthStore()
  const { workouts, selectedWorkout, addWorkout, deleteWorkout } = useWorkoutStore()

  const [date, setDate] = useState(getIsoDaysAgo(0))
  const [rawText, setRawText] = useState('')
  const [saving, setSaving] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const myWorkouts = workouts.filter((w) => w.userId === user?.id)
  const rpgStats = computeGamificationStats(myWorkouts)
  const achievements = computeAchievements(myWorkouts, rpgStats.streakDays)

  const {
    isSupported,
    isListening,
    interimText,
    voiceError,
    toggleListening,
    stopListening,
  } = useVoiceInput((spokenChunk) => {
    setRawText((prev) => {
      const base = prev.trim()
      return base ? `${base} ${spokenChunk}` : spokenChunk
    })
  })

  const todayIso = getIsoDaysAgo(0)
  const yesterdayIso = getIsoDaysAgo(1)

  function showBanner(msg: string) {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(null), 6000)
  }

  async function handleAnalyzeAndSave() {
    if (isListening) stopListening()

    const trimmed = rawText.trim()
    if (!trimmed) {
      showBanner('⚠️ Escribe o dicta primero el entrenamiento de hoy.')
      return
    }
    if (!user) {
      showBanner('⚠️ No se detectó sesión de usuario activa.')
      return
    }

    setSaving(true)
    try {
      const prevLevel = rpgStats.level
      const prevUnlockedIds = new Set(achievements.filter((a) => a.unlocked).map((a) => a.id))

      // 1. Llamada a la Edge Function analyze-workout en Supabase (Gemini)
      let metrics
      const { data: aiData, error: aiError } = await supabase.functions.invoke('analyze-workout', {
        body: {
          rawText: trimmed,
          weightKg: profile?.weightKg ?? 75,
        },
      })

      if (!aiError && aiData && !aiData.error) {
        metrics = {
          rawText: trimmed,
          date: date || todayIso,
          kcal: aiData.kcal,
          tonnage: aiData.tonnage,
          burgers: aiData.burgers,
          beers: aiData.beers,
          muscles: aiData.muscles,
          weights: {},
          repsMap: {},
          modalities: { G: 0, M: 0, W: 0 },
        }
      } else {
        // Respaldo local automático si falla la red o la API
        const matched = parseWorkoutText(trimmed)
        metrics = computeWorkoutMetrics({
          rawText: trimmed,
          date: date || todayIso,
          exercises: matched,
          weights: {},
          repsMap: {},
          profile,
        })
      }

      const saved = await addWorkout(user.id, profile?.fullName || 'Atleta', metrics)
      const allMyUpdated = [saved, ...myWorkouts]
      const gainedXp = calculateWorkoutXp(saved)
      const updatedStats = computeGamificationStats(allMyUpdated)
      const updatedAchievements = computeAchievements(allMyUpdated, updatedStats.streakDays)

      const newlyUnlocked = updatedAchievements.filter((a) => a.unlocked && !prevUnlockedIds.has(a.id))
      const newPrs = detectNewPersonalRecords(saved, myWorkouts)
      const leveledUp = updatedStats.level > prevLevel

      if (leveledUp || newPrs.length > 0 || newlyUnlocked.length > 0) {
        launchCelebrationConfetti()
      }

      const extras: string[] = []
      if (leveledUp) extras.push(`🎉 ¡SUBISTE AL NIVEL ${updatedStats.level} (${updatedStats.rank.title})!`)
      if (newPrs.length > 0) extras.push(`🏆 ${newPrs.join(' · ')}`)
      if (newlyUnlocked.length > 0) {
        extras.push(`🏅 Medalla: ${newlyUnlocked.map((b) => `${b.icon} ${b.title}`).join(', ')}`)
      }

      setRawText('')
      showBanner(
        `✅ +${gainedXp} XP · ${saved.kcal} kcal` +
          (saved.tonnage > 0 ? ` · ${saved.tonnage.toLocaleString('es-ES')} kg movidos` : '') +
          (extras.length > 0 ? ` | ${extras.join(' · ')}` : '')
      )
    } catch (err) {
      showBanner(`⚠️ Error al guardar: ${err instanceof Error ? err.message : 'Revisa la conexión con Supabase'}`)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteWorkout(id)
      showBanner('🗑️ Entrenamiento eliminado')
    } catch (err) {
      showBanner(`⚠️ ${err instanceof Error ? err.message : 'No se pudo borrar'}`)
    }
  }

  const sortedMuscles = selectedWorkout
    ? (Object.entries(selectedWorkout.muscles) as [MuscleKey, MuscleIntensity][])
        .filter(([, lvl]) => lvl > 0)
        .sort((a, b) => b[1] - a[1])
    : []

  return (
    <div>
      {toastMsg && (
        <div
          style={{
            marginBottom: 14,
            padding: '12px 16px',
            borderRadius: 12,
            background: 'var(--surface-2)',
            border: '1px solid var(--accent)',
            fontWeight: 700,
            fontSize: '0.9rem',
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* TARJETA RPG DE NIVEL, RANGO Y RACHA */}
      <AthleteXpCard stats={rpgStats} />

      <div className="grid-2">
        {/* COLUMNA IZQUIERDA */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2>🏋️ Nuevo Entrenamiento</h2>
            <span className="brand-pill">IA · VOZ + TEXTO</span>
          </div>

          <label>Fecha de la sesión</label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
            <input
              type="date"
              max={todayIso}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              style={{ width: 'auto', marginBottom: 0 }}
            />
            <button
              type="button"
              className={`chip-btn ${date === todayIso ? 'active' : ''}`}
              onClick={() => setDate(todayIso)}
            >
              Hoy
            </button>
            <button
              type="button"
              className={`chip-btn ${date === yesterdayIso ? 'active' : ''}`}
              onClick={() => setDate(yesterdayIso)}
            >
              Ayer
            </button>
          </div>

          <label>Ejemplos (Running, Calistenia, WOD, Hyrox):</label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
            {PRESET_WODS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setRawText(preset.text)}
                style={{
                  background: 'rgba(59,130,246,0.12)',
                  border: '1px solid rgba(59,130,246,0.35)',
                  color: '#93c5fd',
                  fontSize: '0.78rem',
                  padding: '6px 10px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* CABECERA DEL TEXTAREA CON BOTÓN DE VOZ SIEMPRE VISIBLE */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 }}>
            <label style={{ marginBottom: 0 }}>Describe o dicta qué has entrenado</label>
            <button
              type="button"
              onClick={toggleListening}
              style={{
                background: isListening ? '#ef4444' : 'rgba(249,115,22,0.16)',
                border: `1px solid ${isListening ? '#f87171' : 'var(--accent)'}`,
                color: isListening ? '#fff' : 'var(--accent)',
                padding: '6px 12px',
                borderRadius: 99,
                fontSize: '0.8rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {isListening ? '⏹️ Detener voz' : '🎙️ Dictar entreno'}
            </button>
          </div>

          {!isSupported && (
            <div
              style={{
                background: 'rgba(59,130,246,0.1)',
                border: '1px solid rgba(59,130,246,0.3)',
                color: '#93c5fd',
                padding: '8px 12px',
                borderRadius: 10,
                fontSize: '0.78rem',
                marginBottom: 8,
              }}
            >
              💡 En este navegador de escritorio puedes usar el dictado del teclado (<kbd>Win + H</kbd> en Windows o <kbd>Fn</kbd> x2 en Mac) directamente dentro del cuadro de texto, o abrir la web en Chrome/Safari móvil para usar el botón 🎙️.
            </div>
          )}

          {isListening && (
            <div
              style={{
                background: 'rgba(239,68,68,0.12)',
                border: '1px solid rgba(239,68,68,0.4)',
                color: '#fca5a5',
                padding: '8px 12px',
                borderRadius: 10,
                fontSize: '0.82rem',
                marginBottom: 8,
                fontWeight: 600,
              }}
            >
              🔴 Escuchando en español... {interimText ? `"${interimText}"` : 'Habla ahora (ej: "Hoy hice 5 km a 5:30 el km" o "4x10 dominadas")'}
            </div>
          )}

          {voiceError && (
            <div
              style={{
                background: 'rgba(234,179,8,0.12)',
                border: '1px solid rgba(234,179,8,0.35)',
                color: '#fde047',
                padding: '8px 12px',
                borderRadius: 10,
                fontSize: '0.8rem',
                marginBottom: 8,
              }}
            >
              ⚠️ {voiceError}
            </div>
          )}

          <textarea
            rows={4}
            placeholder="Pulsa '🎙️ Dictar entreno' al acabar de entrenar o escríbelo aquí..."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
          />

          <button
            type="button"
            className="btn-primary"
            onClick={handleAnalyzeAndSave}
            disabled={saving}
            style={{ width: '100%' }}
          >
            {saving ? 'Analizando con IA...' : '⚡ Analizar y Guardar Sesión'}
          </button>
        </div>

        {/* COLUMNA DERECHA: RESUMEN Y MAPA ANATÓMICO */}
        <div className="card">
          <h2 style={{ marginBottom: 14 }}>🔥 Resumen de la Sesión</h2>

          {!selectedWorkout ? (
            <div style={{ color: 'var(--muted)', padding: '36px 12px', textAlign: 'center', fontSize: '0.9rem' }}>
              Dicta o escribe tu carrera, sesión de calistenia o WOD para calcular calorías según tu perfil ({profile?.weightKg ?? 75} kg), equivalencias y ver el mapa de calor muscular.
            </div>
          ) : (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 10,
                  borderBottom: '1px solid var(--border)',
                  paddingBottom: 14,
                  marginBottom: 16,
                }}
              >
                <div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 800 }}>
                    📅 {selectedWorkout.date}
                  </div>
                  <div style={{ fontSize: '0.95rem', marginTop: 4, lineHeight: 1.4 }}>
                    {selectedWorkout.rawText}
                  </div>
                  {selectedWorkout.tonnage > 0 && (
                    <div style={{ fontSize: '0.82rem', color: 'var(--green)', fontWeight: 800, marginTop: 6 }}>
                      🏋️ Tonelaje total levantado: {selectedWorkout.tonnage.toLocaleString('es-ES')} kg
                    </div>
                  )}
                </div>
                {selectedWorkout.userId === user?.id && (
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => handleDelete(selectedWorkout.id)}
                  >
                    🗑️ Borrar
                  </button>
                )}
              </div>

              <div className="equiv-boxes">
                <div className="equiv-box">
                  <div className="equiv-val">{selectedWorkout.kcal}</div>
                  <div className="equiv-lbl">Calorías (kcal)</div>
                </div>
                <div className="equiv-box">
                  <div className="equiv-val">{selectedWorkout.burgers.toFixed(1)}</div>
                  <div className="equiv-lbl">🍔 Hamburguesas</div>
                </div>
                <div className="equiv-box">
                  <div className="equiv-val">{selectedWorkout.beers.toFixed(1)}</div>
                  <div className="equiv-lbl">🍺 Cervezas</div>
                </div>
              </div>

              {/* MÚSCULOS IMPLICADOS + MAPA ANATÓMICO A ANCHO COMPLETO */}
              <div style={{ marginTop: 18 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <h4 style={{ fontSize: '0.84rem', color: 'var(--muted)', margin: 0 }}>
                    Músculos implicados
                  </h4>
                  <div
                    style={{
                      fontSize: '0.75rem',
                      color: 'var(--muted)',
                      display: 'flex',
                      gap: 10,
                    }}
                  >
                    <span>🔴 Alto</span>
                    <span>🟠 Medio</span>
                    <span>🟡 Bajo</span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                  {sortedMuscles.map(([mKey, lvl]) => {
                    const dotColor = lvl === 3 ? '#ef4444' : lvl === 2 ? '#f97316' : '#eab308'
                    return (
                      <span
                        key={mKey}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          background: 'var(--surface-2)',
                          border: '1px solid var(--border)',
                          padding: '5px 10px',
                          borderRadius: 8,
                          fontSize: '0.8rem',
                        }}
                      >
                        <span
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: '50%',
                            background: dotColor,
                            display: 'inline-block',
                          }}
                        />
                        {MUSCLE_NAMES[mKey] || mKey}
                      </span>
                    )
                  })}
                </div>

                <div
                  style={{
                    textAlign: 'center',
                    background: 'var(--bg)',
                    padding: '16px 12px',
                    borderRadius: 14,
                    border: '1px solid var(--border)',
                  }}
                >
                  <BodyHeatmapSvg muscles={selectedWorkout.muscles} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* VITRINA DE INSIGNIAS Y MEDALLAS DESBLOQUEABLES */}
      <AchievementsGrid achievements={achievements} />
    </div>
  )
}