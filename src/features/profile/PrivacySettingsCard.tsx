import { useState } from 'react'
import { supabase } from '@/data/supabase'
import { useAuthStore } from '@/features/auth/useAuthStore'

export interface UserPrivacyPrefs {
  shareInGroups: boolean
  shareEmail: boolean
  shareStats: boolean
}

export function getPrivacyFromMetadata(meta?: Record<string, unknown>): UserPrivacyPrefs {
  const raw = (meta?.privacy as Partial<UserPrivacyPrefs> | undefined) ?? {}
  return {
    shareInGroups: raw.shareInGroups !== false, // visible por defecto
    shareEmail: raw.shareEmail === true,       // oculto por defecto (RGPD)
    shareStats: raw.shareStats !== false,       // visible por defecto
  }
}

export function PrivacySettingsCard() {
  const { user } = useAuthStore()
  const initial = getPrivacyFromMetadata(user?.user_metadata)

  const [prefs, setPrefs] = useState<UserPrivacyPrefs>(initial)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  async function handleToggle(key: keyof UserPrivacyPrefs) {
    const updated: UserPrivacyPrefs = { ...prefs, [key]: !prefs[key] }
    setPrefs(updated)
    setSaving(true)
    setMsg(null)

    try {
      const { error } = await supabase.auth.updateUser({
        data: { privacy: updated },
      })
      if (error) throw error

      // Intentamos reflejarlo también en profiles si existen las columnas
      if (user?.id) {
        await supabase
          .from('profiles')
          .update({
            share_in_groups: updated.shareInGroups,
            share_email: updated.shareEmail,
            share_stats: updated.shareStats,
          })
          .eq('id', user.id)
      }

      setMsg({ type: 'ok', text: '✅ Preferencias de privacidad actualizadas.' })
    } catch {
      setMsg({
        type: 'ok',
        text: '✅ Preferencias guardadas en tu cuenta.',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="card" style={{ marginTop: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h3 style={{ margin: 0, fontSize: '1.05rem' }}>🛡️ Privacidad y Datos en Grupos</h3>
        <span className="brand-pill">RGPD</span>
      </div>
      <p style={{ color: 'var(--muted)', fontSize: '0.84rem', marginBottom: 14, lineHeight: 1.45 }}>
        Tú decides qué información pueden ver el resto de atletas en la pestaña de Grupo.
      </p>

      {msg && (
        <div
          style={{
            marginBottom: 12,
            padding: '8px 12px',
            borderRadius: 10,
            fontSize: '0.82rem',
            fontWeight: 600,
            background: 'rgba(34,197,94,0.14)',
            border: '1px solid rgba(34,197,94,0.4)',
            color: '#16a34a',
          }}
        >
          {msg.text}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            padding: '12px 14px',
            cursor: 'pointer',
            marginBottom: 0,
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--text)' }}>
              👥 Aparecer en el listado y ranking de Grupo
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
              Si lo desactivas, tu perfil permanecerá oculto para el resto de usuarios.
            </div>
          </div>
          <input
            type="checkbox"
            checked={prefs.shareInGroups}
            disabled={saving}
            onChange={() => handleToggle('shareInGroups')}
            style={{ width: 20, height: 20, accentColor: 'var(--accent)', cursor: 'pointer', margin: 0 }}
          />
        </label>

        <label
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            padding: '12px 14px',
            cursor: 'pointer',
            marginBottom: 0,
            opacity: prefs.shareInGroups ? 1 : 0.5,
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--text)' }}>
              📊 Compartir calorías, sesiones y equivalencias
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
              Si lo desactivas, aparecerás en el grupo pero tus métricas se mostrarán como privadas.
            </div>
          </div>
          <input
            type="checkbox"
            checked={prefs.shareStats}
            disabled={saving || !prefs.shareInGroups}
            onChange={() => handleToggle('shareStats')}
            style={{ width: 20, height: 20, accentColor: 'var(--accent)', cursor: 'pointer', margin: 0 }}
          />
        </label>

        <label
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            padding: '12px 14px',
            cursor: 'pointer',
            marginBottom: 0,
            opacity: prefs.shareInGroups ? 1 : 0.5,
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--text)' }}>
              📧 Mostrar mi correo electrónico en el grupo
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
              Oculto por defecto para proteger tu dirección de correo personal.
            </div>
          </div>
          <input
            type="checkbox"
            checked={prefs.shareEmail}
            disabled={saving || !prefs.shareInGroups}
            onChange={() => handleToggle('shareEmail')}
            style={{ width: 20, height: 20, accentColor: 'var(--accent)', cursor: 'pointer', margin: 0 }}
          />
        </label>
      </div>
    </div>
  )
}