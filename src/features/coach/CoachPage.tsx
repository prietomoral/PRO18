import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'
import { useWorkoutStore } from '@/features/workout-log/useWorkoutStore'
import { useExercisesStore } from '@/features/exercises/useExercisesStore'
import { AiSetupModal } from '@/features/ai/AiSetupModal'

type Mode = 'last' | 'week' | 'month'

const MODES: { id: Mode; icon: string; title: string; subtitle: string; days: number | null; prompt: string }[] = [
  {
    id: 'last',
    icon: '⚡',
    title: 'Último entreno',
    subtitle: 'Qué mejorar de tu sesión',
    days: null,
    prompt:
      'Analiza mi último entrenamiento de forma clara y directa. Divídelo en: ### Qué hiciste bien, ### Qué mejorar y ### Objetivo para la próxima sesión. Usa viñetas cortas y sin símbolos raros ni LaTeX.',
  },
  {
    id: 'week',
    icon: '📅',
    title: 'Esta semana',
    subtitle: 'Balance de los últimos 7 días',
    days: 7,
    prompt:
      'Hazme un balance sencillo de mis últimos 7 días de entrenamiento. Divídelo en: ### Resumen de la semana, ### Equilibrio y fatiga, y ### Qué priorizar la próxima semana. Usa viñetas cortas y sin LaTeX.',
  },
  {
    id: 'month',
    icon: '📈',
    title: 'Último mes',
    subtitle: 'Cómo vas avanzando',
    days: 30,
    prompt:
      'Compara mis entrenamientos del último mes semana a semana. Divídelo en: ### Dónde estás progresando, ### Posibles estancamientos y ### Plan de mejora para la próxima semana. Usa viñetas cortas y sin LaTeX.',
  },
]

function renderFormattedText(raw: string) {
  const cleaned = raw
    .replace(/\$\\rightarrow\$/g, '→')
    .replace(/\\rightarrow/g, '→')
    .replace(/\$/g, '')

  const lines = cleaned.split(/\r?\n/)

  const renderInline = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g)
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} style={{ color: 'var(--text)', fontWeight: 800 }}>
            {part.slice(2, -2)}
          </strong>
        )
      }
      return <span key={idx}>{part}</span>
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {lines.map((line, i) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={i} style={{ height: 6 }} />
        if (trimmed === '---') {
          return (
            <hr
              key={i}
              style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '8px 0' }}
            />
          )
        }
        if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
          return (
            <h4
              key={i}
              style={{
                margin: '10px 0 4px',
                fontSize: '0.98rem',
                fontWeight: 800,
                color: 'var(--accent)',
              }}
            >
              {trimmed.replace(/^#{2,3}\s+/, '')}
            </h4>
          )
        }
        if (/^[-*]\s+/.test(trimmed)) {
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                gap: 8,
                paddingLeft: line.startsWith('  ') ? 18 : 4,
                fontSize: '0.9rem',
                lineHeight: 1.55,
              }}
            >
              <span style={{ color: 'var(--accent)', fontWeight: 900 }}>•</span>
              <span>{renderInline(trimmed.replace(/^[-*]\s+/, ''))}</span>
            </div>
          )
        }
        if (/^\d+\.\s+/.test(trimmed)) {
          const match = trimmed.match(/^(\d+\.)\s+(.*)$/)
          return (
            <div key={i} style={{ display: 'flex', gap: 8, paddingLeft: 4, fontSize: '0.9rem', lineHeight: 1.55 }}>
              <span style={{ color: 'var(--accent)', fontWeight: 800 }}>{match?.[1]}</span>
              <span>{renderInline(match?.[2] ?? trimmed)}</span>
            </div>
          )
        }
        return (
          <p key={i} style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.55 }}>
            {renderInline(trimmed)}
          </p>
        )
      })}
    </div>
  )
}

export function CoachPage() {
  const { user } = useAuthStore()
  const { workouts } = useWorkoutStore()
  const { exercises, userRms } = useExercisesStore()

  const [mode, setMode] = useState<Mode>('last')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState<string | null>(null)
  const [answerTitle, setAnswerTitle] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [canSwitchModel, setCanSwitchModel] = useState(false)
  const [lastCustomQuestion, setLastCustomQuestion] = useState<string | undefined>(undefined)

  // Estado de la clave personal de Gemini del usuario (BYOK)
  const [aiStatus, setAiStatus] = useState<'loading' | 'connected' | 'missing'>('loading')
  const [aiModel, setAiModel] = useState<string | null>(null)
  const [showAiModal, setShowAiModal] = useState(false)

  useEffect(() => {
    if (!user?.id) {
      setAiStatus('missing')
      setAiModel(null)
      return
    }

    let cancelled = false
    ;(async () => {
      const { data, error: dbErr } = await supabase
        .from('user_ai_settings')
        .select('gemini_api_key, model')
        .eq('user_id', user.id)
        .maybeSingle()

      if (cancelled) return

      if (!dbErr && data?.gemini_api_key?.trim()) {
        setAiStatus('connected')
        setAiModel(data.model || 'gemini-3.8-flash')
      } else {
        setAiStatus('missing')
        setAiModel(null)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [user?.id])

  const activeMode = MODES.find((m) => m.id === mode)!

  const allMyWorkouts = useMemo(
    () =>
      workouts
        .filter((w) => w.userId === user?.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [workouts, user?.id]
  )

  const selectedWorkouts = useMemo(() => {
    if (activeMode.days === null) return allMyWorkouts.slice(0, 1)
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - activeMode.days)
    const cutoffIso = cutoff.toISOString().split('T')[0]
    return allMyWorkouts.filter((w) => w.date >= cutoffIso)
  }, [allMyWorkouts, activeMode.days])

  const myRms = useMemo(
    () =>
      Object.values(userRms)
        .filter((rm) => rm.maxWeightKg || rm.maxReps || rm.bestTimeSec)
        .map((rm) => {
          const ex = exercises.find((e) => e.id === rm.exerciseId)
          return {
            exercise: ex?.name ?? rm.exerciseId,
            maxWeightKg: rm.maxWeightKg,
            maxReps: rm.maxReps,
            bestTimeSec: rm.bestTimeSec,
            notes: rm.notes,
          }
        }),
    [userRms, exercises]
  )

  async function runAnalysis(customQuestion?: string) {
    if (!user || loading) return

    if (aiStatus !== 'connected') {
      setShowAiModal(true)
      return
    }

    const trimmedCustom = customQuestion?.trim() || undefined
    const promptToSend = trimmedCustom || activeMode.prompt
    const titleToShow = trimmedCustom
      ? `Pregunta: "${trimmedCustom}"`
      : `${activeMode.icon} Análisis: ${activeMode.title}`

    setLastCustomQuestion(trimmedCustom)
    setError(null)
    setCanSwitchModel(false)
    setLoading(true)
    setAnswerTitle(titleToShow)
    setAnswer(null)

    try {
      const { data, error: fnError } = await supabase.functions.invoke('gemini-coach', {
        body: {
          prompt: promptToSend,
          workouts: selectedWorkouts.map((w) => ({
            date: w.date,
            rawText: w.rawText,
            kcal: w.kcal,
            tonnage: w.tonnage,
            weights: w.weights,
            repsMap: w.repsMap,
            runningData: w.runningData,
            effortLevel: w.effortLevel,
            rpe: w.rpe,
          })),
          rms: myRms,
        },
      })

      if (fnError) {
        let message = fnError.message
        try {
          const errBody = await fnError.context?.json()
          if (errBody?.error) message = errBody.error
        } catch {
          // Mantiene el mensaje original si no es JSON
        }
        throw new Error(message)
      }

      if (data?.error) throw new Error(data.error)

      setAnswer(data?.answer ?? 'No se pudo generar el análisis.')
      if (trimmedCustom) setQuestion('')
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Error al consultar el Coach.'
      const isOverloaded = /high demand|overloaded|429|503|quota|rate limit|temporar/i.test(rawMsg)
      const isDeprecated = /no longer available|deprecated|not found|update your code/i.test(rawMsg)

      if (isOverloaded) {
        setError(
          `El modelo actual (${aiModel || 'gemini-3.8-flash'}) está saturado en este momento por alta demanda. Es un pico temporal: puedes reintentarlo en unos minutos o cambiar a otro modelo.`
        )
        setCanSwitchModel(true)
      } else if (isDeprecated) {
        setError(
          `El modelo seleccionado (${aiModel || 'desconocido'}) ya no está disponible para tu cuenta de Google. Cambia a un modelo más reciente (como Gemini 3.8 Flash).`
        )
        setCanSwitchModel(true)
      } else {
        setError(rawMsg)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* TARJETA PRINCIPAL: 2 PASOS CLAROS */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 14,
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.25rem' }}>🧠 Coach IA</h2>

          <button
            type="button"
            onClick={() => setShowAiModal(true)}
            title={
              aiStatus === 'connected'
                ? `Usando tu clave personal de Google Gemini${aiModel ? ` (${aiModel})` : ''}`
                : 'Pulsa para conectar tu clave gratuita de Google Gemini'
            }
            style={{
              border:
                aiStatus === 'connected'
                  ? '1px solid rgba(34, 197, 94, 0.4)'
                  : '1px solid rgba(245, 158, 11, 0.5)',
              background:
                aiStatus === 'connected'
                  ? 'rgba(34, 197, 94, 0.14)'
                  : aiStatus === 'missing'
                    ? 'rgba(245, 158, 11, 0.16)'
                    : 'var(--surface-2)',
              color:
                aiStatus === 'connected'
                  ? '#15803d'
                  : aiStatus === 'missing'
                    ? '#b45309'
                    : 'var(--muted)',
              fontSize: '0.76rem',
              fontWeight: 800,
              padding: '6px 12px',
              borderRadius: 99,
              cursor: 'pointer',
            }}
          >
            {aiStatus === 'connected' && '🟢 Tu IA conectada'}
            {aiStatus === 'missing' && '🟠 Conectar mi IA (gratis)'}
            {aiStatus === 'loading' && '⏳ Comprobando IA...'}
          </button>
        </div>

        {aiStatus === 'missing' && (
          <div
            style={{
              marginBottom: 14,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'rgba(245, 158, 11, 0.10)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              fontSize: '0.8rem',
              color: 'var(--text)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <span>
              ℹ️ Conecta tu clave gratuita de Google para usar el <strong>Coach IA</strong>.
            </span>
            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              style={{
                background: '#b45309',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '5px 10px',
                fontSize: '0.76rem',
                fontWeight: 800,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Conectar ahora →
            </button>
          </div>
        )}

        {/* Paso 1 */}
        <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--muted)', marginBottom: 8 }}>
          1. ¿Qué quieres analizar?
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 10,
            marginBottom: 16,
          }}
        >
          {MODES.map((m) => {
            const isSelected = mode === m.id
            return (
              <button
                key={m.id}
                type="button"
                disabled={loading}
                onClick={() => setMode(m.id)}
                style={{
                  textAlign: 'left',
                  padding: '12px 14px',
                  borderRadius: 12,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  border: isSelected ? '2px solid var(--accent)' : '1px solid var(--border)',
                  background: isSelected ? 'rgba(249, 115, 22, 0.10)' : 'var(--surface-2)',
                  color: 'var(--text)',
                }}
              >
                <div style={{ fontSize: '0.96rem', fontWeight: 800, marginBottom: 2 }}>
                  {m.icon} {m.title}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>{m.subtitle}</div>
              </button>
            )
          })}
        </div>

        {/* Paso 2: un solo botón principal */}
        <button
          type="button"
          className="btn-primary"
          disabled={loading || selectedWorkouts.length === 0}
          onClick={() => void runAnalysis()}
          style={{ width: '100%', padding: '12px 16px', fontSize: '0.95rem', fontWeight: 800 }}
        >
          {loading
            ? 'Analizando tus datos...'
            : selectedWorkouts.length === 0
              ? 'No hay entrenos en este periodo'
              : `Analizar ${activeMode.title.toLowerCase()} (${selectedWorkouts.length} entreno${selectedWorkouts.length === 1 ? '' : 's'})`}
        </button>

        {/* Pregunta libre opcional */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (question.trim()) void runAnalysis(question)
          }}
          style={{ display: 'flex', gap: 8, marginTop: 12 }}
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="O haz una pregunta concreta..."
            disabled={loading}
            style={{ flex: 1, marginBottom: 0, fontSize: '0.86rem' }}
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            style={{
              padding: '0 16px',
              borderRadius: 10,
              border: '1px solid var(--border)',
              background: 'var(--surface-2)',
              color: 'var(--text)',
              fontWeight: 700,
              fontSize: '0.84rem',
              cursor: loading || !question.trim() ? 'not-allowed' : 'pointer',
            }}
          >
            Preguntar
          </button>
        </form>
      </div>

      {/* ERROR */}
      {error && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 12,
            fontSize: '0.86rem',
            fontWeight: 700,
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#dc2626',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ flex: 1, minWidth: 220 }}>{error}</span>

          {canSwitchModel && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => void runAnalysis(lastCustomQuestion)}
                disabled={loading}
                style={{
                  background: 'var(--surface)',
                  color: '#dc2626',
                  border: '1px solid rgba(239, 68, 68, 0.45)',
                  borderRadius: 8,
                  padding: '6px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Reintentar
              </button>
              <button
                type="button"
                onClick={() => setShowAiModal(true)}
                style={{
                  background: '#dc2626',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '6px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Cambiar modelo →
              </button>
            </div>
          )}
        </div>
      )}

      {/* RESULTADO */}
      {answer && (
        <div
          className="card"
          style={{
            border: '1.5px solid rgba(249, 115, 22, 0.35)',
          }}
        >
          <div
            style={{
              fontSize: '0.82rem',
              fontWeight: 800,
              color: 'var(--accent)',
              marginBottom: 10,
              paddingBottom: 8,
              borderBottom: '1px solid var(--border)',
            }}
          >
            {answerTitle}
          </div>
          {renderFormattedText(answer)}
        </div>
      )}

      <AiSetupModal
        open={showAiModal}
        initialModel={aiModel}
        isConnected={aiStatus === 'connected'}
        onClose={() => setShowAiModal(false)}
        onConnected={(connectedModel) => {
          setAiStatus('connected')
          setAiModel(connectedModel)
          setError(null)
          setCanSwitchModel(false)
        }}
      />
    </div>
  )
}