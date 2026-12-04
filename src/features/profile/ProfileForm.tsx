import { useState, type FormEvent } from 'react'
import { useAuthStore } from '@/features/auth/useAuthStore'
import type { BiologicalSex, ExperienceLevel } from '@/domain/types'

interface ProfileFormProps {
  isOnboarding?: boolean
  onSaved?: () => void
}

export function ProfileForm({ isOnboarding = false, onSaved }: ProfileFormProps) {
  const { user, profile, saveProfile } = useAuthStore()

  const [fullName, setFullName] = useState(profile?.fullName ?? '')
  const [weightKg, setWeightKg] = useState(profile?.weightKg?.toString() ?? '75')
  const [heightCm, setHeightCm] = useState(profile?.heightCm?.toString() ?? '175')
  const [birthDate, setBirthDate] = useState(profile?.birthDate ?? '1995-01-01')
  const [sex, setSex] = useState<BiologicalSex>(profile?.sex ?? 'male')
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(profile?.experienceLevel ?? 'intermediate')
  const [weeklyGoalSessions, setWeeklyGoalSessions] = useState(profile?.weeklyGoalSessions?.toString() ?? '3')
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setFeedback(null)

    try {
      await saveProfile({
        fullName: fullName.trim(),
        avatarUrl: profile?.avatarUrl ?? `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName.trim())}&background=f97316&color=fff&bold=true`,
        weightKg: parseFloat(weightKg),
        heightCm: parseInt(heightCm, 10),
        birthDate,
        sex,
        experienceLevel,
        weeklyGoalSessions: parseInt(weeklyGoalSessions, 10),
      })
      setFeedback({ type: 'ok', text: '✅ Perfil guardado correctamente' })
      onSaved?.()
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Error al guardar el perfil' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <label>Nombre o alias deportivo</label>
      <input
        type="text"
        required
        placeholder="Ej: Álex Martín"
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
      />

      <div className="form-row-2">
        <div>
          <label>Peso corporal (kg)</label>
          <input
            type="number"
            required
            min={35}
            max={220}
            step="0.1"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
          />
        </div>
        <div>
          <label>Altura (cm)</label>
          <input
            type="number"
            required
            min={120}
            max={230}
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value)}
          />
        </div>
      </div>

      <div className="form-row-2">
        <div>
          <label>Fecha de nacimiento</label>
          <input
            type="date"
            required
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
          />
        </div>
        <div>
          <label>Sexo biológico (cálculo kcal)</label>
          <select value={sex} onChange={(e) => setSex(e.target.value as BiologicalSex)}>
            <option value="male">Hombre</option>
            <option value="female">Mujer</option>
            <option value="other">Otro / No especificar</option>
          </select>
        </div>
      </div>

      <div className="form-row-2">
        <div>
          <label>Nivel en Cross Training / Hyrox</label>
          <select value={experienceLevel} onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}>
            <option value="beginner">Scaled / Iniciación</option>
            <option value="intermediate">Intermedio / Open</option>
            <option value="rx">RX / Pro</option>
          </select>
        </div>
        <div>
          <label>Objetivo sesiones / semana</label>
          <input
            type="number"
            required
            min={1}
            max={14}
            value={weeklyGoalSessions}
            onChange={(e) => setWeeklyGoalSessions(e.target.value)}
          />
        </div>
      </div>

      {user?.email && (
        <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginBottom: 14 }}>
          Cuenta vinculada: <strong>{user.email}</strong>
        </div>
      )}

      {feedback && (
        <div
          style={{
            marginBottom: 14,
            padding: 10,
            borderRadius: 8,
            fontSize: '0.85rem',
            background: feedback.type === 'ok' ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
            color: feedback.type === 'ok' ? '#86efac' : '#f87171',
          }}
        >
          {feedback.text}
        </div>
      )}

      <button type="submit" className="btn-primary" disabled={saving} style={{ width: '100%', justifyContent: 'center' }}>
        {saving ? 'Guardando...' : isOnboarding ? 'Completar Perfil y Entrar 🚀' : 'Guardar Cambios'}
      </button>
    </form>
  )
}