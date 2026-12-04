import { useState } from 'react'
import { useAuthStore } from '@/features/auth/useAuthStore'

export function ChangePasswordCard() {
  const { isRecoveryMode, updatePassword } = useAuthStore()
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)

    if (newPassword.length < 6) {
      setMsg({ type: 'err', text: 'La contraseña debe tener al menos 6 caracteres.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setMsg({ type: 'err', text: 'Las dos contraseñas no coinciden.' })
      return
    }

    setSaving(true)
    try {
      await updatePassword(newPassword)
      setNewPassword('')
      setConfirmPassword('')
      setMsg({ type: 'ok', text: '✅ Contraseña actualizada correctamente.' })
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="card"
      style={{
        marginTop: 18,
        border: isRecoveryMode ? '1px solid var(--accent)' : undefined,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ margin: 0, fontSize: '1.05rem' }}>🔐 Seguridad y Contraseña</h3>
        {isRecoveryMode && <span className="brand-pill">ESTABLECE TU NUEVA CLAVE</span>}
      </div>

      {isRecoveryMode && (
        <div
          style={{
            marginBottom: 12,
            padding: '10px 12px',
            borderRadius: 10,
            background: 'rgba(249,115,22,0.14)',
            border: '1px solid var(--accent)',
            fontSize: '0.84rem',
            fontWeight: 600,
          }}
        >
          🔑 Has entrado mediante un enlace de recuperación. Escribe tu nueva contraseña abajo para guardarla.
        </div>
      )}

      {msg && (
        <div
          style={{
            marginBottom: 12,
            padding: '10px 12px',
            borderRadius: 10,
            fontSize: '0.84rem',
            fontWeight: 600,
            background: msg.type === 'ok' ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.14)',
            border: `1px solid ${msg.type === 'ok' ? 'rgba(34,197,94,0.4)' : 'rgba(239,68,68,0.4)'}`,
            color: msg.type === 'ok' ? '#86efac' : '#fca5a5',
          }}
        >
          {msg.text}
        </div>
      )}

      <form onSubmit={handleChangePassword} style={{ display: 'grid', gap: 10, maxWidth: 420 }}>
        <div>
          <label>Nueva contraseña</label>
          <input
            type="password"
            minLength={6}
            required
            placeholder="Mínimo 6 caracteres"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>

        <div>
          <label>Repite la nueva contraseña</label>
          <input
            type="password"
            minLength={6}
            required
            placeholder="Repite la contraseña"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>

        <button type="submit" className="btn-primary" disabled={saving} style={{ width: 'fit-content' }}>
          {saving ? 'Guardando...' : '💾 Actualizar contraseña'}
        </button>
      </form>
    </div>
  )
}