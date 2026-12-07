import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '@/data/supabase'
import { useAuthStore } from './useAuthStore'
import { Footer } from '@/components/layout/Footer'

export function AuthPage() {
  const navigate = useNavigate()
  const { user, isRecoveryMode, sendPasswordReset } = useAuthStore()
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  if (user && !isRecoveryMode) {
    return <Navigate to="/" replace />
  }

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
        navigate('/', { replace: true })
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
          text: '✅ Cuenta creada correctamente. Ya puedes iniciar sesión.',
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
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 24,
      }}
    >
      <div
        style={{
          flex: 1,
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '0 16px',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 960,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 20,
            overflow: 'hidden',
            boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
          }}
        >
          {/* PANEL IZQUIERDO: PORTADA IGUALITARIA DE ENTRENAMIENTO */}
          <div
            style={{
              position: 'relative',
              padding: '32px 28px',
              background:
                'radial-gradient(circle at 20% 20%, rgba(249,115,22,0.28), transparent 55%), radial-gradient(circle at 80% 80%, rgba(59,130,246,0.22), transparent 55%), #0b1120',
              borderRight: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 20,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <span className="brand-logo" style={{ fontSize: '1.7rem' }}>
                  PRO <span>18</span>
                </span>
                <span className="brand-pill">HYROX · WOD · RUNNING</span>
              </div>

              <h1 style={{ fontSize: '1.55rem', lineHeight: 1.25, margin: '0 0 10px', fontWeight: 900 }}>
                Entrena en equipo. <span style={{ color: 'var(--accent)' }}>Supera tus marcas.</span>
              </h1>

              <p style={{ color: 'var(--muted)', fontSize: '0.88rem', lineHeight: 1.5, margin: 0 }}>
                Registra tus sesiones por voz o texto, analiza tu mapa muscular y sube de nivel junto a tus compañeros y compañeras.
              </p>
            </div>

            {/* ILUSTRACIÓN VECTORIAL IGUALITARIA (MUJER Y HOMBRE ENTRENANDO) */}
            <div
              style={{
                background: 'rgba(15, 23, 42, 0.72)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: 16,
                padding: '16px 12px 8px',
              }}
            >
              <svg viewBox="0 0 420 210" style={{ width: '100%', height: 'auto', display: 'block' }}>
                <defs>
                  <linearGradient id="glowOrange" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#f97316" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="glowBlue" x1="1" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </linearGradient>
                </defs>

                <circle cx="125" cy="95" r="78" fill="url(#glowOrange)" />
                <circle cx="295" cy="95" r="78" fill="url(#glowBlue)" />
                <line x1="24" y1="184" x2="396" y2="184" stroke="#334155" strokeWidth="3" strokeLinecap="round" />

                {/* ATLETA MUJER */}
                <g>
                  <path d="M112 46 Q96 42 92 56 Q102 58 113 53" fill="#f97316" />
                  <circle cx="122" cy="48" r="11" fill="#fdba74" />
                  <path d="M111 63 L133 63 L129 104 L115 104 Z" fill="#f97316" />
                  <path d="M112 66 L94 34" stroke="#fdba74" strokeWidth="7" strokeLinecap="round" />
                  <path d="M132 66 L150 34" stroke="#fdba74" strokeWidth="7" strokeLinecap="round" />
                  <path d="M117 104 L103 142 L98 181" stroke="#e2e8f0" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  <path d="M127 104 L141 142 L146 181" stroke="#e2e8f0" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  <line x1="66" y1="32" x2="178" y2="32" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
                  <rect x="72" y="18" width="8" height="28" rx="2" fill="#f97316" />
                  <rect x="164" y="18" width="8" height="28" rx="2" fill="#f97316" />
                </g>

                {/* ICONO CENTRAL DE SINERGIA */}
                <g transform="translate(210, 96)">
                  <circle cx="0" cy="0" r="22" fill="#0f172a" stroke="#334155" strokeWidth="2" />
                  <path
                    d="M-12 2 L-6 2 L-3 -8 L3 9 L7 -3 L12 -3"
                    stroke="#22c55e"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </g>

                {/* ATLETA HOMBRE */}
                <g>
                  <circle cx="296" cy="48" r="11" fill="#fed7aa" />
                  <path d="M283 63 L309 63 L305 106 L287 106 Z" fill="#38bdf8" />
                  <path d="M284 67 L268 96" stroke="#fed7aa" strokeWidth="7" strokeLinecap="round" />
                  <path d="M308 67 L274 96" stroke="#fed7aa" strokeWidth="7" strokeLinecap="round" />
                  <circle cx="264" cy="105" r="10" fill="#eab308" />
                  <path d="M259 96 Q264 88 269 96" stroke="#eab308" strokeWidth="3" fill="none" />
                  <path d="M290 106 L276 144 L272 181" stroke="#e2e8f0" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  <path d="M302 106 L318 144 L324 181" stroke="#e2e8f0" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </g>
              </svg>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span className="stat-pill">🎙️ Dictado por voz</span>
              <span className="stat-pill">🫀 Mapa muscular</span>
              <span className="stat-pill">🏅 Niveles y medallas</span>
            </div>
          </div>

          {/* PANEL DERECHO: FORMULARIO DE ACCESO */}
          <div style={{ padding: '32px 28px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ marginBottom: 20 }}>
              <h2 style={{ margin: '0 0 6px', fontSize: '1.35rem' }}>
                {mode === 'login' && '👋 Bienvenido/a de nuevo'}
                {mode === 'register' && '🚀 Crea tu cuenta de atleta'}
                {mode === 'forgot' && '🔑 Recuperar contraseña'}
              </h2>
              <p style={{ color: 'var(--muted)', fontSize: '0.85rem', margin: 0 }}>
                {mode === 'login' && 'Introduce tus credenciales para acceder a tu panel.'}
                {mode === 'register' && 'Empieza a registrar tus entrenamientos hoy mismo.'}
                {mode === 'forgot' && 'Te enviaremos un enlace seguro a tu correo electrónico.'}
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

              <button type="submit" className="btn-primary" disabled={loading} style={{ width: '100%', marginTop: 8 }}>
                {loading
                  ? 'Procesando...'
                  : mode === 'login'
                    ? '⚡ Entrar a PRO 18'
                    : mode === 'register'
                      ? '🚀 Crear cuenta'
                      : '📧 Enviar enlace de recuperación'}
              </button>
            </form>

            <div style={{ marginTop: 20, textAlign: 'center', fontSize: '0.85rem', color: 'var(--muted)' }}>
              {mode === 'login' ? (
                <>
                  ¿Aún no tienes cuenta?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setFeedback(null)
                      setMode('register')
                    }}
                    style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Regístrate gratis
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
      </div>

      <Footer />
    </div>
  )
}