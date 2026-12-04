import { useState } from 'react'
import { supabase } from '@/data/supabase'
import { useAuthStore } from './useAuthStore'

export function AuthPage() {
  const { sendPasswordReset } = useAuthStore()
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFeedback(null)
    setLoading(true)

    try {
      if (mode === 'forgot') {
        await sendPasswordReset(email)
        setFeedback({
          type: 'ok',
          text: '📧 Te hemos enviado un enlace a tu correo para restablecer la contraseña. Revisa también la carpeta de Spam.',
        })
      } else if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error
      } else {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() || 'Atleta' },
          },
        })
        if (error) throw error
        setFeedback({
          type: 'ok',
          text: '✅ Cuenta creada correctamente. Ya puedes iniciar sesión (o revisa tu correo si requiere confirmación).',
        })
        setMode('login')
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error de autenticación',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ maxWidth: 420, margin: '48px auto', padding: '0 16px' }}>
      <div className="card">
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div className="brand-logo" style={{ fontSize: '1.8rem' }}>
            PRO <span>18</span>
          </div>
          <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginTop: 4 }}>
            {mode === 'login' && 'Inicia sesión para registrar tus entrenamientos'}
            {mode === 'register' && 'Crea tu perfil de atleta'}
            {mode === 'forgot' && 'Recupera el acceso a tu cuenta'}
          </p>
        </div>

        {feedback && (
          <div
            style={{
              marginBottom: 14,
              padding: '10px 12px',
              borderRadius: 10,
              fontSize: '0.84rem',
              fontWeight: 600,
              background: feedback.type === 'ok' ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.14)',
              border: `1px solid ${feedback.type === 'ok' ? 'rgba(34,197,94,0.4)' : 'rgba(239,68,68,0.4)'}`,
              color: feedback.type === 'ok' ? '#86efac' : '#fca5a5',
            }}
          >
            {feedback.text}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <>
              <label>Nombre y apellidos</label>
              <input
                type="text"
                required
                placeholder="Ej: Laura Gómez"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </>
          )}

          <label>Correo electrónico</label>
          <input
            type="email"
            required
            placeholder="tu.correo@ejemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          {mode !== 'forgot' && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label>Contraseña</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null)
                      setMode('forgot')
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      padding: 0,
                      marginBottom: 6,
                    }}
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Mínimo 6 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </>
          )}

          <button type="submit" className="btn-primary" disabled={loading} style={{ width: '100%', marginTop: 6 }}>
            {loading
              ? 'Procesando...'
              : mode === 'login'
                ? '⚡ Entrar'
                : mode === 'register'
                  ? '🚀 Crear cuenta'
                  : '📧 Enviar enlace de recuperación'}
          </button>
        </form>

        <div style={{ marginTop: 18, textAlign: 'center', fontSize: '0.84rem', color: 'var(--muted)' }}>
          {mode === 'login' ? (
            <>
              ¿No tienes cuenta?{' '}
              <button
                type="button"
                onClick={() => {
                  setFeedback(null)
                  setMode('register')
                }}
                style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 700, cursor: 'pointer' }}
              >
                Regístrate aquí
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setFeedback(null)
                setMode('login')
              }}
              style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 700, cursor: 'pointer' }}
            >
              ← Volver a iniciar sesión
            </button>
          )}
        </div>
      </div>
    </div>
  )
}