import type { Achievement } from '@/domain/achievements'

const TIER_COLORS: Record<Achievement['tier'], string> = {
  bronze: '#cd7f32',
  silver: '#94a3b8',
  gold: '#eab308',
  legend: '#22c55e',
}

interface AchievementsGridProps {
  achievements: Achievement[]
}

export function AchievementsGrid({ achievements }: AchievementsGridProps) {
  const unlockedCount = achievements.filter((a) => a.unlocked).length

  return (
    <div className="card" style={{ marginTop: 18 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 14,
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1.05rem' }}>🏅 Vitrina de Insignias y Medallas</h3>
        <span className="brand-pill">
          {unlockedCount} / {achievements.length} DESBLOQUEADAS
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
          gap: 10,
        }}
      >
        {achievements.map((badge) => {
          const borderColor = badge.unlocked ? TIER_COLORS[badge.tier] : 'var(--border)'
          return (
            <div
              key={badge.id}
              style={{
                background: badge.unlocked ? 'var(--surface-2)' : 'rgba(15, 23, 42, 0.55)',
                border: `1px solid ${borderColor}`,
                borderRadius: 12,
                padding: '12px 14px',
                opacity: badge.unlocked ? 1 : 0.62,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: '1.55rem' }}>{badge.unlocked ? badge.icon : '🔒'}</span>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>{badge.title}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--muted)', lineHeight: 1.3 }}>
                    {badge.description}
                  </div>
                </div>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.7rem',
                    color: badge.unlocked ? TIER_COLORS[badge.tier] : 'var(--muted)',
                    fontWeight: 700,
                    marginBottom: 4,
                  }}
                >
                  <span>{badge.unlocked ? '✅ Conseguida' : 'En progreso'}</span>
                  <span>{badge.progressLabel}</span>
                </div>
                <div
                  style={{
                    height: 6,
                    borderRadius: 99,
                    background: 'var(--bg)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${badge.progressPercent}%`,
                      background: badge.unlocked ? TIER_COLORS[badge.tier] : 'var(--accent)',
                    }}
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}