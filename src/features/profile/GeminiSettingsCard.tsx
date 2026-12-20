import { useEffect, useState } from 'react'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'

const DEFAULT_MODEL = 'gemini-4-hydrogen'

const GEMINI_MODELS = [
  {
    id: 'gemini-3.5-flash-lite',
    label: '⚡ Gemini 3.5 Flash-Lite — Rápido y ligero (Gratis)',
    shortDesc: 'Gemini 3.5 Flash-Lite · Ideal para resúmenes cortos y respuestas instantáneas.',
    tip: 'Úsalo si haces muchas consultas al día y quieres ahorrar al máximo tu cuota gratuita.',
    freeTier: true,
  },
  {
    id: 'gemini-4-hydrogen',
    label: '🧠 Gemini 4 Hydrogen — Equilibrado y recomendado (Gratis)',
    shortDesc: 'Gemini 4 Hydrogen · El mejor balance entre análisis y velocidad.',
    tip: 'El mejor para la mayoría: analiza tus entrenos y progresión de cargas con mucha precisión y sigue siendo gratis.',
    freeTier: true,
  },
  {
    id: 'gemini-3.8-flash',
    label: '🚀 Gemini 3.8 Flash — Estable y rápido (Gratis)',
    shortDesc: 'Gemini 3.8 Flash · Alternativa muy sólida y fiable.',
    tip: 'Buena opción si en algún momento notas el modelo equilibrado más lento o saturado.',
    freeTier: true,
  },
  {
    id: 'gemini-4-neon',
    label: '🔬 Gemini 4 Neon — Avanzado (Requiere facturación)',
    shortDesc: 'Gemini 4 Neon · Razonamiento superior para planificaciones complejas.',
    tip: 'Solo funcionará si tienes método de pago activo en Google AI Studio. Úsalo para analizar bloques largos de entreno.',
    freeTier: false,
  },
  {
    id: 'gemini-4-carbon',
    label: '🏆 Gemini 4 Carbon — Máxima potencia (Requiere facturación)',
    shortDesc: 'Gemini 4 Carbon · El modelo más potente de Google.',
    tip: 'Solo de pago. Pensado para análisis muy profundos; para preguntas normales del día a día es excesivo.',
    freeTier: false,
  },
] as const

export function GeminiSettingsCard() {
  const { user } = useAuthStore()
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState<string>(DEFAULT_MODEL)
  const [hasKey, setHasKey] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showGuide, setShowGuide] = useState(true)
  const [showRisks, setShowRisks] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const selectedModel = GEMINI_MODELS.find((m) => m.id === model) ?? GEMINI_MODELS[1]

  useEffect(() => {
    let active = true

    async function load() {
      if (!user) {
        if (active) setLoading(false)
        return
      }

      const { data } = await supabase
        .from('user_ai_settings')
        .select('gemini_api_key, model')
        .eq('user_id', user.id)
        .maybeSingle()

      if (!active) return

      if (data?.gemini_api_key) {
        setHasKey(true)
        setApiKey(data.gemini_api_key)
        // Si tenía el antiguo 2.5-flash, lo actualizamos visualmente al recomendado
        setModel(
          data.model && data.model !== 'gemini-2.5-flash'
            ? data.model
            : DEFAULT_MODEL
        )
        setShowGuide(false)
      }
      setLoading(false)
    }

    void load()
    return () => {
      active = false
    }
  }, [user])

  async function handleSave() {
    if (!user) return
    const trimmed = apiKey.trim()
    if (!trimmed) {
      setFeedback({ type: 'error', text: 'Pega tu clave gratuita de Google antes de guardar.' })
      return
    }

    setSaving(true)
    setFeedback(null)

    try {
      const { error } = await supabase.from('user_ai_settings').upsert(
        {
          user_id: user.id,
          gemini_api_key: trimmed,
          model,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      if (error) throw error

      setHasKey(true)
      setShowGuide(false)
      setFeedback({
        type: 'ok',
        text: `✅ Coach conectado con ${selectedModel.id}.`,
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo guardar la configuración.',
      })
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!user) return
    setSaving(true)
    setFeedback(null)
    try {
      const { error } = await supabase
        .from('user_ai_settings')
        .delete()
        .eq('user_id', user.id)
      if (error) throw error

      setApiKey('')
      setModel(DEFAULT_MODEL)
      setHasKey(false)
      setShowGuide(true)
      setFeedback({ type: 'ok', text: 'Clave eliminada.' })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No se pudo eliminar.',
      })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="card">
        <div style={{ color: 'var(--muted)', fontSize: '0.86rem' }}>
          Cargando configuración del Coach...
        </div>
      </div>
    )
  }

  return (
    <div className="card">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          marginBottom: 6,
          flexWrap: 'wrap',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1.05rem' }}>✨ Conecta tu Coach con IA (Gratis)</h3>
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 800,
            padding: '3px 10px',
            borderRadius: 99,
            background: hasKey ? 'rgba(34, 197, 94, 0.14)' : 'rgba(249, 115, 22, 0.14)',
            color: hasKey ? '#15803d' : 'var(--accent)',
            border: `1px solid ${hasKey ? 'rgba(34, 197, 94, 0.35)' : 'rgba(249, 115, 22, 0.35)'}`,
          }}
        >
          {hasKey ? 'CONECTADA' : 'SIN CONECTAR'}
        </span>
      </div>

      <p style={{ color: 'var(--muted)', fontSize: '0.84rem', marginBottom: 14, lineHeight: 1.45 }}>
        Cada usuario conecta su propia clave gratuita de Google para usar el Coach IA. No pide tarjeta en los modelos gratuitos.
      </p>

      {feedback && (
        <div
          style={{
            marginBottom: 12,
            padding: '10px 12px',
            borderRadius: 10,
            fontSize: '0.82rem',
            fontWeight: 700,
            background:
              feedback.type === 'ok' ? 'rgba(34, 197, 94, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            border: `1px solid ${
              feedback.type === 'ok' ? 'rgba(34, 197, 94, 0.35)' : 'rgba(239, 68, 68, 0.35)'
            }`,
            color: feedback.type === 'ok' ? '#15803d' : '#dc2626',
          }}
        >
          {feedback.text}
        </div>
      )}

      {hasKey && (
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--muted)',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
            padding: '0 0 10px 0',
          }}
        >
          {showGuide ? '▾ Ocultar pasos' : '▸ ¿Cómo conseguir o cambiar mi clave?'}
        </button>
      )}

      {showGuide && (
        <div
          style={{
            marginBottom: 14,
            padding: '12px 14px',
            borderRadius: 12,
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            fontSize: '0.82rem',
            lineHeight: 1.5,
          }}
        >
          <div style={{ fontWeight: 800, marginBottom: 8 }}>Cómo activarlo en 30 segundos:</div>
          <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>
              Abre{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--accent)', fontWeight: 800, textDecoration: 'underline' }}
              >
                aistudio.google.com/apikey
              </a>{' '}
              con tu cuenta de Google.
            </li>
            <li>
              Pulsa <strong>Create API key</strong> y copia la clave que aparece.
            </li>
            <li>Pégala aquí abajo y pulsa <strong>Guardar clave</strong>.</li>
          </ol>
        </div>
      )}

      <label style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase' }}>
        Tu clave de Google Gemini
      </label>
      <input
        type="password"
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
        placeholder="Pega aquí tu clave (empieza por AIza...)"
        autoComplete="off"
        disabled={saving}
        style={{ marginBottom: 12 }}
      />

      <label style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase' }}>
        Modelo de IA
      </label>
      <select
        value={model}
        onChange={(e) => setModel(e.target.value)}
        disabled={saving}
        style={{ marginBottom: 8 }}
      >
        {GEMINI_MODELS.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>

      {/* Cuadro de recomendación dinámica según el modelo elegido */}
      <div
        style={{
          marginBottom: 14,
          padding: '10px 12px',
          borderRadius: 10,
          background: selectedModel.freeTier
            ? 'rgba(34, 197, 94, 0.08)'
            : 'rgba(245, 158, 11, 0.1)',
          border: `1px solid ${
            selectedModel.freeTier
              ? 'rgba(34, 197, 94, 0.28)'
              : 'rgba(245, 158, 11, 0.35)'
          }`,
          fontSize: '0.79rem',
          lineHeight: 1.45,
        }}
      >
        <div style={{ fontWeight: 800, marginBottom: 2 }}>{selectedModel.shortDesc}</div>
        <div style={{ color: 'var(--muted)' }}>💡 {selectedModel.tip}</div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn-primary"
          onClick={handleSave}
          disabled={saving || !apiKey.trim()}
        >
          {saving ? 'Guardando...' : hasKey ? 'Actualizar configuración' : 'Guardar clave'}
        </button>

        {hasKey && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={saving}
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              border: '1px solid rgba(239, 68, 68, 0.35)',
              background: 'rgba(239, 68, 68, 0.08)',
              color: '#dc2626',
              fontWeight: 700,
              fontSize: '0.84rem',
              cursor: 'pointer',
            }}
          >
            Desconectar
          </button>
        )}
      </div>

      <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        <button
          type="button"
          onClick={() => setShowRisks((v) => !v)}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--muted)',
            fontSize: '0.78rem',
            fontWeight: 700,
            cursor: 'pointer',
            padding: 0,
          }}
        >
          {showRisks ? '▾' : '▸'} ℹ️ Importante: privacidad y uso gratuito
        </button>

        {showRisks && (
          <ul
            style={{
              margin: '8px 0 0 0',
              paddingLeft: 18,
              color: 'var(--muted)',
              fontSize: '0.78rem',
              lineHeight: 1.5,
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
            }}
          >
            <li>
              <strong>Gratis y sin tarjeta:</strong> en los modelos marcados como <em>Gratis</em> no hace falta método de pago en Google AI Studio.
            </li>
            <li>
              <strong>Modelos de pago:</strong> <em>Gemini 4 Neon</em> y <em>Carbon</em> darán error si tu cuenta de Google no tiene facturación activada.
            </li>
            <li>
              <strong>Privacidad en el plan gratis:</strong> en el nivel gratuito de Google, el contenido de las consultas (tus entrenamientos y RMs) puede ser usado por Google para mejorar sus modelos.
            </li>
            <li>
              <strong>Seguridad:</strong> no compartas tu clave con nadie. En Pro18 solo queda asociada a tu usuario y puedes borrarla cuando quieras.
            </li>
          </ul>
        )}
      </div>
    </div>
  )
}