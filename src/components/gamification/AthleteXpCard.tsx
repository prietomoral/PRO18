import { useState } from 'react'
import { ATHLETE_RANKS, type GamificationStats } from '@/domain/gamification'

interface AthleteXpCardProps {
  stats: GamificationStats
  compact?: boolean
}

export function AthleteXpCard({ stats, compact = false }: AthleteXpCardProps) {
  const [showRoadmap, setShowRoadmap] = useState(false)

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, rgba(249,115,22,0.14) 0%, rgba(15,23,42,0.95) 65%)',
        border: `1px solid ${stats.rank.color}`,
        borderRadius: 16,
        padding: compact ? '14px 16px' : '18px 20px',
        marginBottom: 18,
      }}
    >
      {/* FILA SUPERIOR: RANGO + NIVEL + RACHA */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: 12,
              background: 'rgba(15, 23, 42, 0.9)',
              border: `2px solid ${stats.rank.color}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
            }}
          >
            {stats.rank.icon}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  background: stats.rank.color,
                  color: '#090d16',
                  fontWeight: 900,
                  fontSize: '0.72rem',
                  padding: '2px 8px',
                  borderRadius: 99,
                  textTransform: 'uppercase',
                }}
              >
                NIVEL {stats.level}
              </span>
              <span style={{ fontSize: '0.78rem', color: 'var(--muted)', fontWeight: 700 }}>
                {stats.totalXp.toLocaleString('es-ES')} XP totales
              </span>
            </div>
            <div style={{ fontSize: '1.12rem', fontWeight: 900, marginTop: 2 }}>
              {stats.rank.title}
            </div>
          </div>
        </div>

        {/* BADGES DE RACHA Y MAPA DE RANGOS */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div
            title={`Racha récord: ${stats.longestStreak} días`}
            style={{
              background: stats.streakDays > 0 ? 'rgba(249,115,22,0.2)' : 'var(--surface-2)',
              border: `1px solid ${stats.streakDays > 0 ? '#f97316' : 'var(--border)'}`,
              padding: '6px 12px',
              borderRadius: 10,
              fontSize: '0.82rem',
              fontWeight: 800,
              color: stats.streakDays > 0 ? '#fdba74' : 'var(--muted)',
            }}
          >
            🔥 {stats.streakDays} {stats.streakDays === 1 ? 'día' : 'días'} en racha
          </div>

          {!compact && (
            <button
              type="button"
              onClick={() => setShowRoadmap((v) => !v)}
              style={{
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
                padding: '6px 10px',
                borderRadius: 10,
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {showRoadmap ? 'Ocultar rangos' : '🎖️ Ver rangos'}
            </button>
          )}
        </div>
      </div>

      {/* BARRA DE PROGRESO DE XP */}
      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.76rem',
            color: 'var(--muted)',
            marginBottom: 5,
            fontWeight: 700,
          }}
        >
          <span>
            Progreso al Nivel {stats.level + 1}:{' '}
            <strong style={{ color: 'var(--text)' }}>
              {stats.currentLevelXp} / {stats.nextLevelXp} XP
            </strong>
          </span>
          <span>
            {stats.nextRank
              ? `Siguiente rango: ${stats.nextRank.icon} ${stats.nextRank.title} (Nvl ${stats.nextRank.minLevel})`
              : '¡Rango máximo alcanzado!'}
          </span>
        </div>

        <div
          style={{
            height: 11,
            width: '100%',
            background: 'rgba(15, 23, 42, 0.9)',
            borderRadius: 99,
            overflow: 'hidden',
            border: '1px solid var(--border)',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${stats.progressPercent}%`,
              background: `linear-gradient(90deg, ${stats.rank.color}, #f97316)`,
              borderRadius: 99,
              transition: 'width 0.5s ease',
            }}
          />
        </div>
      </div>

      {/* HOJA DE RUTA DE RANGOS DESPLEGABLE */}
      {showRoadmap && (
        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid var(--border)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
            gap: 8,
          }}
        >
          {ATHLETE_RANKS.map((r) => {
            const unlocked = stats.level >= r.minLevel
            return (
              <div
                key={r.id}
                style={{
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: unlocked ? 'rgba(30, 41, 59, 0.9)' : 'rgba(15, 23, 42, 0.5)',
                  border: `1px solid ${unlocked ? r.color : 'var(--border)'}`,
                  opacity: unlocked ? 1 : 0.48,
                  fontSize: '0.78rem',
                }}
              >
                <div style={{ fontWeight: 800 }}>
                  {r.icon} {r.title}
                </div>
                <div style={{ color: 'var(--muted)', fontSize: '0.72rem', marginTop: 2 }}>
                  {unlocked ? '✅ Desbloqueado' : `🔒 Nivel ${r.minLevel}`}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}