import { useEffect, useState } from 'react'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'

interface AiSetupModalProps {
  open: boolean
  onClose: () => void
  onConnected: (model: string) => void
  initialModel?: string | null
  isConnected?: boolean
}

export function AiSetupModal({
  open,
  onClose,
  onConnected,
  initialModel,
  isConnected = false,
}: AiSetupModalProps) {
  const { user } = useAuthStore()
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState(initialModel || 'gemini-3.8-flash')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setModel(initialModel || 'gemini-3.8-flash')
      setError(null)
    }
  }, [open, initialModel])

  if (!open) return null

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const cleanKey = apiKey.trim()
    if (!user?.id) return

    // Solo exigimos la API Key si todavía no está conectado o si el usuario quiere escribir una nueva
    if (!isConnected && cleanKey.length < 20) {
      setError('Pega una clave válida de Google AI Studio (empieza por AIza...).')
      return
    }
    if (isConnected && cleanKey.length > 0 && cleanKey.length < 20) {
      setError('Si vas a cambiar la clave, pega una válida de Google AI Studio (empieza por AIza...).')
      return
    }

    setError(null)
    setSaving(true)

    try {
      if (isConnected && cleanKey.length === 0) {
        // Solo cambiamos el modelo sin tocar la API Key guardada
        const { error: updateError } = await supabase
          .from('user_ai_settings')
          .update({
            model,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', user.id)

        if (updateError) throw updateError
      } else {
        // Primera conexión o sustitución de API Key + modelo
        const { error: dbError } = await supabase.from('user_ai_settings').upsert(
          {
            user_id: user.id,
            gemini_api_key: cleanKey,
            model,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        )

        if (dbError) throw dbError
      }

      setApiKey('')
      onConnected(model)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la configuración.')
    } finally {
      setSaving(false)
    }
  }

  const onlyChangingModel = isConnected && !apiKey.trim()

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(2, 6, 23, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 460,
          border: '1.5px solid var(--accent)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.4)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 10,
          }}
        >
          <h3 style={{ margin: 0, fontSize: '1.1rem' }}>
            {isConnected ? '⚙️ Configurar tu IA personal' : '🔑 Conecta tu IA personal (gratis)'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--muted)',
              fontSize: '1.1rem',
              fontWeight: 900,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>

        <p style={{ margin: '0 0 14px', fontSize: '0.84rem', color: 'var(--muted)', lineHeight: 1.5 }}>
          {isConnected
            ? 'Tu clave ya está guardada. Puedes cambiar el modelo de Gemini directamente o pegar una clave nueva si quieres reemplazarla.'
            : 'Cada atleta usa su propia clave gratuita de Google Gemini. Así tu cuota es privada y no dependes de nadie.'}
        </p>

        {!isConnected && (
          <ol
            style={{
              margin: '0 0 14px',
              paddingLeft: 18,
              fontSize: '0.83rem',
              lineHeight: 1.65,
              color: 'var(--text)',
            }}
          >
            <li>
              Abre{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--accent)', fontWeight: 800 }}
              >
                Google AI Studio →
              </a>{' '}
              e inicia sesión con tu cuenta de Google.
            </li>
            <li>
              Pulsa <strong>Create API key</strong> y copia la clave generada.
            </li>
            <li>Pégala aquí abajo y pulsa <strong>Guardar y conectar</strong>.</li>
          </ol>
        )}

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 4, display: 'block' }}>
              {isConnected ? 'API Key de Google Gemini (opcional si solo cambias de modelo)' : 'Tu API Key de Google Gemini'}
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={isConnected ? 'Ya guardada (déjalo vacío para mantenerla)' : 'AIzaSy...'}
              autoFocus={!isConnected}
              style={{ marginBottom: 0, width: '100%' }}
            />
          </div>

          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 4, display: 'block' }}>
              Modelo preferido
            </label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              autoFocus={isConnected}
              style={{ marginBottom: 0, width: '100%' }}
            >
              <option value="gemini-3.5-flash-lite">
                ⚡ Gemini 3.5 Flash-Lite — Rápido y ligero (Gratis)
              </option>
              <option value="gemini-4-hydrogen">
                🧠 Gemini 4 Hydrogen — Equilibrado y recomendado (Gratis)
              </option>
              <option value="gemini-3.8-flash">
                🚀 Gemini 3.8 Flash — Estable y rápido (Gratis)
              </option>
              <option value="gemini-4-neon">
                🔬 Gemini 4 Neon — Avanzado (Requiere facturación)
              </option>
              <option value="gemini-4-carbon">
                🏆 Gemini 4 Carbon — Máxima potencia (Requiere facturación)
              </option>
            </select>
          </div>

          {error && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                fontSize: '0.8rem',
                fontWeight: 700,
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#dc2626',
              }}
            >
              {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--surface-2)',
                color: 'var(--text)',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={saving || (!isConnected && !apiKey.trim())}
              style={{ flex: 1.5 }}
            >
              {saving
                ? 'Guardando...'
                : onlyChangingModel
                  ? '✅ Guardar modelo'
                  : '✅ Guardar y conectar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}