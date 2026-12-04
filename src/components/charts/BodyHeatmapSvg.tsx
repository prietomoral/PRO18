import type { MuscleIntensity, MuscleKey } from '@/domain/types'

interface BodyHeatmapSvgProps {
  muscles?: Partial<Record<MuscleKey, MuscleIntensity>>
  width?: number
  height?: number
  showLabels?: boolean
}

const COLORS: Record<number, string> = {
  0: '#334155',
  1: '#eab308',
  2: '#f97316',
  3: '#ef4444',
}

export function BodyHeatmapSvg({
  muscles = {},
  width = 200,
  height = 185,
  showLabels = true,
}: BodyHeatmapSvgProps) {
  const c = (key: MuscleKey) => COLORS[muscles[key] ?? 0]

  return (
    <svg viewBox="0 0 220 200" width={width} height={height}>
      {/* VISTA FRONTAL */}
      {showLabels && (
        <text x="55" y="14" fill="#94a3b8" fontSize="9" fontWeight="bold" textAnchor="middle">
          FRONTAL
        </text>
      )}
      <circle cx="55" cy="30" r="10" fill="#334155" />
      <rect x="41" y="44" width="28" height="20" rx="5" fill={c('chest')} />
      <circle cx="35" cy="48" r="7" fill={c('shoulders')} />
      <circle cx="75" cy="48" r="7" fill={c('shoulders')} />
      <rect x="27" y="56" width="9" height="32" rx="4" fill={c('arms')} />
      <rect x="74" y="56" width="9" height="32" rx="4" fill={c('arms')} />
      <rect x="44" y="66" width="22" height="28" rx="4" fill={c('core')} />
      <rect x="41" y="98" width="12" height="44" rx="5" fill={c('quads')} />
      <rect x="57" y="98" width="12" height="44" rx="5" fill={c('quads')} />
      <rect x="43" y="146" width="9" height="36" rx="4" fill={c('calves')} />
      <rect x="58" y="146" width="9" height="36" rx="4" fill={c('calves')} />

      {/* VISTA TRASERA */}
      {showLabels && (
        <text x="165" y="14" fill="#94a3b8" fontSize="9" fontWeight="bold" textAnchor="middle">
          TRASERA
        </text>
      )}
      <circle cx="165" cy="30" r="10" fill="#334155" />
      <polygon points="148,44 182,44 176,78 154,78" fill={c('back')} />
      <circle cx="143" cy="48" r="6" fill={c('shoulders')} />
      <circle cx="187" cy="48" r="6" fill={c('shoulders')} />
      <rect x="136" y="56" width="8" height="30" rx="4" fill={c('arms')} />
      <rect x="186" y="56" width="8" height="30" rx="4" fill={c('arms')} />
      <rect x="155" y="79" width="20" height="14" rx="3" fill={c('lowerback')} />
      <rect x="150" y="95" width="30" height="18" rx="7" fill={c('glutes')} />
      <rect x="151" y="115" width="12" height="32" rx="5" fill={c('hamstrings')} />
      <rect x="167" y="115" width="12" height="32" rx="5" fill={c('hamstrings')} />
      <rect x="153" y="150" width="9" height="34" rx="4" fill={c('calves')} />
      <rect x="168" y="150" width="9" height="34" rx="4" fill={c('calves')} />
    </svg>
  )
}