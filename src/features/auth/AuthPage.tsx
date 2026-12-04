import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '@/data/supabase'
import { useAuthStore } from './useAuthStore'

export function AuthPage() {
  const { user, loading } = useAuthStore()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [verificationSent, setVerificationSent] = useState(false)

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>Cargando sesión...</div>
  }

  if (user) {
    return <Navigate to="/registrar" replace />
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setErrorMsg(null)
    setSubmitting(true)

    try {
      if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/onboarding`,
          },
        })
        if (error) throw error
        if (!data.session) {
          setVerificationSent(true)
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error de autenticación')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleResendVerification() {
    setErrorMsg(null)
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${window.location.origin}/onboarding` },
    })
    if (error) setErrorMsg(error.message)
  }

  return (
    <div className="auth-bg" style={{ flexDirection: 'column', gap: 24 }}>
      <div className="card" style={{ maxWidth: 420, width: '100%', padding: 32, marginBottom: 0 }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <span className="brand-pill" style={{ marginBottom: 10, display: 'inline-block' }}>
            CROSS TRAINING & HYROX
          </span>
          <h1 style={{ fontSize: '2.3rem', fontWeight: 900, margin: '6px 0', letterSpacing: '-0.03em' }}>
            PRO <span style={{ color: 'var(--accent)' }}>18</span>
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
            {mode === 'login' ? 'Accede con tu cuenta de atleta' : 'Crea tu cuenta y verifica tu correo'}
          </p>
        </div>

        {verificationSent ? (
          <div style={{ textAlign: 'center' }}>
            <div style={{ padding: 16, borderRadius: 12, background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.35)', color: '#86efac', marginBottom: 16 }}>
              📩 Te hemos enviado un enlace de verificación a <strong>{email}</strong>. Ábrelo para activar tu cuenta y completar tu perfil.
            </div>
            <button type="button" className="btn-secondary" onClick={handleResendVerification} style={{ width: '100%', marginBottom: 10 }}>
              Reenviar correo de verificación
            </button>
            <button type="button" className="btn-primary" onClick={() => { setVerificationSent(false); setMode('login') }} style={{ width: '100%', justifyContent: 'center' }}>
              Volver a Iniciar Sesión
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <label>Correo electrónico</label>
            <input
              type="email"
              required
              placeholder="atleta@ejemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <label>Contraseña (mínimo 6 caracteres)</label>
            <input
              type="password"
              required
              minLength={6}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {errorMsg && (
              <div style={{ color: '#f87171', fontSize: '0.85rem', marginBottom: 12, background: 'rgba(239,68,68,0.12)', padding: 10, borderRadius: 8 }}>
                ⚠️ {errorMsg}
              </div>
            )}

            <button type="submit" className="btn-primary" disabled={submitting} style={{ width: '100%', justifyContent: 'center' }}>
              {submitting ? 'Procesando...' : mode === 'login' ? 'Entrar en PRO 18' : 'Registrarme'}
            </button>

            <div style={{ marginTop: 18, textAlign: 'center', fontSize: '0.85rem', color: 'var(--muted)' }}>
              {mode === 'login' ? (
                <>
                  ¿Aún no tienes cuenta?{' '}
                  <button type="button" onClick={() => setMode('register')} style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 700, cursor: 'pointer' }}>
                    Regístrate aquí
                  </button>
                </>
              ) : (
                <>
                  ¿Ya tienes cuenta?{' '}
                  <button type="button" onClick={() => setMode('login')} style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 700, cursor: 'pointer' }}>
                    Inicia sesión
                  </button>
                </>
              )}
            </div>
          </form>
        )}
      </div>

      <footer
        style={{
          padding: '14px 16px',
          textAlign: 'center',
          fontSize: '0.78rem',
          color: 'var(--muted)',
          lineHeight: 1.5,
          maxWidth: 640,
        }}
      >
        Idea original y Diseño didáctico: <strong style={{ color: 'var(--text)' }}>Jorge Centeno Blanco</strong>{' '}
        | Desarrollo y Programación (asistida por IA Gemini):{' '}
        <strong style={{ color: 'var(--text)' }}>Luis Javier Prieto Moral</strong> —{' '}
        <span style={{ color: 'var(--accent)', fontWeight: 700 }}>
          IESO Sierra la Mesta · Noviembre 2026
        </span>
      </footer>
    </div>
  )
}