import type { MuscleIntensity, MuscleKey } from '@/domain/types'

interface Props {
  muscles: Partial<Record<MuscleKey | string, MuscleIntensity>>
  width?: number
  height?: number
  showLabels?: boolean
}

const HEAT_CONFIG: Record<
  number,
  { fill: string; stroke: string; opacity: number; glow?: string }
> = {
  0: {
    fill: '#1e293b',
    stroke: '#334155',
    opacity: 0.72,
  },
  1: {
    fill: 'url(#heatLow)',
    stroke: '#fde047',
    opacity: 0.95,
    glow: 'drop-shadow(0 0 4px rgba(234, 179, 8, 0.45))',
  },
  2: {
    fill: 'url(#heatMid)',
    stroke: '#fdba74',
    opacity: 0.98,
    glow: 'drop-shadow(0 0 6px rgba(249, 115, 22, 0.6))',
  },
  3: {
    fill: 'url(#heatHigh)',
    stroke: '#fecaca',
    opacity: 1,
    glow: 'drop-shadow(0 0 9px rgba(239, 68, 68, 0.85))',
  },
}

const LEVEL_LABELS: Record<number, string> = {
  0: 'Sin carga',
  1: 'Intensidad Baja',
  2: 'Intensidad Media',
  3: 'Intensidad Alta',
}

export function BodyHeatmapSvg({ muscles, width, height, showLabels = true }: Props) {
  const m = muscles as Record<string, number>

  const getLevel = (...keys: string[]): number => {
    let max = 0
    for (const k of keys) {
      if ((m[k] ?? 0) > max) max = m[k]
    }
    return Math.min(3, Math.max(0, max))
  }

  const paint = (level: number) => {
    const cfg = HEAT_CONFIG[level] ?? HEAT_CONFIG[0]
    return {
      fill: cfg.fill,
      stroke: cfg.stroke,
      strokeWidth: level > 0 ? 1.2 : 0.75,
      fillOpacity: cfg.opacity,
      style: {
        filter: cfg.glow,
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        cursor: 'pointer',
      } as React.CSSProperties,
    }
  }

  const lvl = {
    chest: getLevel('chest'),
    shoulders: getLevel('shoulders'),
    biceps: getLevel('biceps'),
    triceps: getLevel('triceps'),
    forearms: getLevel('forearms'),
    core: getLevel('core'),
    back: getLevel('back'),
    glutes: getLevel('glutes'),
    quads: getLevel('quads'),
    hamstrings: getLevel('hamstrings'),
    calves: getLevel('calves'),
  }

  return (
    <svg
      viewBox="0 0 360 310"
      style={{
        width: width ? `${width}px` : '100%',
        maxWidth: width ? `${width}px` : 560,
        height: height ? `${height}px` : 'auto',
        display: 'block',
        margin: '0 auto',
      }}
      aria-label="Mapa anatómico de activación muscular"
    >
      <defs>
        <radialGradient id="heatLow" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#a16207" />
        </radialGradient>

        <radialGradient id="heatMid" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fed7aa" />
          <stop offset="50%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#9a3412" />
        </radialGradient>

        <radialGradient id="heatHigh" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fecaca" />
          <stop offset="45%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#991b1b" />
        </radialGradient>

        <linearGradient id="silhouetteGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1e293b" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0.85" />
        </linearGradient>
      </defs>

      {showLabels && (
        <>
          <text
            x="92"
            y="16"
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="10.5"
            fontWeight="800"
            letterSpacing="1.6"
          >
            FRONTAL
          </text>
          <text
            x="268"
            y="16"
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="10.5"
            fontWeight="800"
            letterSpacing="1.6"
          >
            TRASERA
          </text>
        </>
      )}

      <line
        x1="180"
        y1="26"
        x2="180"
        y2="296"
        stroke="#1e293b"
        strokeWidth="1"
        strokeDasharray="4 4"
      />

      {/* ==================== VISTA FRONTAL (Centro X = 92) ==================== */}
      <g>
        <path
          d="M 92 25
             C 101 25, 106 32, 105 41
             C 104 48, 100 52, 99 54
             L 103 61
             C 116 63, 128 66, 134 76
             C 138 84, 139 98, 138 112
             C 143 124, 147 139, 148 153
             C 150 159, 151 167, 147 171
             C 144 173, 141 168, 140 160
             C 136 146, 131 131, 127 117
             C 124 108, 121 98, 119 91
             C 117 104, 114 119, 114 134
             C 117 148, 120 166, 118 187
             C 116 202, 113 213, 112 222
             C 115 235, 115 252, 111 269
             C 109 278, 109 286, 113 292
             C 114 295, 107 297, 102 295
             C 99 293, 99 284, 99 273
             C 97 256, 95 239, 95 222
             C 94 203, 93 182, 92 165
             C 91 182, 90 203, 89 222
             C 89 239, 87 256, 85 273
             C 85 284, 85 293, 82 295
             C 77 297, 70 295, 71 292
             C 75 286, 75 278, 73 269
             C 69 252, 69 235, 72 222
             C 71 213, 68 202, 66 187
             C 64 166, 67 148, 70 134
             C 70 119, 67 104, 65 91
             C 63 98, 60 108, 57 117
             C 53 131, 48 146, 44 160
             C 43 168, 40 173, 37 171
             C 33 167, 34 159, 36 153
             C 37 139, 41 124, 46 112
             C 45 98, 46 84, 50 76
             C 56 66, 68 63, 81 61
             L 85 54
             C 84 52, 80 48, 79 41
             C 78 32, 83 25, 92 25 Z"
          fill="url(#silhouetteGrad)"
          stroke="#475569"
          strokeWidth="1.25"
        />

        <path
          d="M 83 56 L 71 63 L 84 65 Z M 101 56 L 113 63 L 100 65 Z"
          {...paint(Math.max(lvl.back, lvl.shoulders))}
        />

        <g {...paint(lvl.shoulders)}>
          <title>Hombros — {LEVEL_LABELS[lvl.shoulders]}</title>
          <path d="M 69 64 C 57 65, 50 72, 49 85 C 55 88, 63 85, 67 77 Z" />
          <path d="M 115 64 C 127 65, 134 72, 135 85 C 129 88, 121 85, 117 77 Z" />
        </g>

        <g {...paint(lvl.chest)}>
          <title>Pectoral — {LEVEL_LABELS[lvl.chest]}</title>
          <path d="M 70 66 C 78 65, 86 67, 90.5 70 L 90.5 92 C 81 95, 70 92, 67 84 C 66 78, 67 71, 70 66 Z" />
          <path d="M 114 66 C 106 65, 98 67, 93.5 70 L 93.5 92 C 103 95, 114 92, 117 84 C 118 78, 117 71, 114 66 Z" />
        </g>

        <g {...paint(lvl.biceps)}>
          <title>Bíceps — {LEVEL_LABELS[lvl.biceps]}</title>
          <path d="M 50 87 C 46 95, 46 107, 51 114 C 56 113, 61 104, 63 92 C 59 89, 54 88, 50 87 Z" />
          <path d="M 134 87 C 138 95, 138 107, 133 114 C 128 113, 123 104, 121 92 C 125 89, 130 88, 134 87 Z" />
        </g>

        <g {...paint(lvl.forearms)}>
          <title>Antebrazos — {LEVEL_LABELS[lvl.forearms]}</title>
          <path d="M 49 116 C 43 126, 40 140, 39 152 L 45 153 C 50 142, 54 128, 55 117 Z" />
          <path d="M 135 116 C 141 126, 144 140, 145 152 L 139 153 C 134 142, 130 128, 129 117 Z" />
        </g>

        <g {...paint(lvl.core)}>
          <title>Core / Abdomen — {LEVEL_LABELS[lvl.core]}</title>
          <path d="M 68 92 C 71 95, 74 96, 77 96 L 78 139 C 73 136, 70 129, 71 119 C 71 109, 69 99, 68 92 Z" />
          <path d="M 116 92 C 113 95, 110 96, 107 96 L 106 139 C 111 136, 114 129, 113 119 C 113 109, 115 99, 116 92 Z" />
          <rect x="80" y="96" width="10.5" height="10" rx="3" />
          <rect x="93.5" y="96" width="10.5" height="10" rx="3" />
          <rect x="80" y="108.5" width="10.5" height="10" rx="3" />
          <rect x="93.5" y="108.5" width="10.5" height="10" rx="3" />
          <rect x="81" y="121" width="9.5" height="11" rx="3" />
          <rect x="93.5" y="121" width="9.5" height="11" rx="3" />
          <path d="M 82 134 L 91 134 L 91 148 L 85 144 Z" />
          <path d="M 102 134 L 93 134 L 93 148 L 99 144 Z" />
        </g>

        <g {...paint(lvl.quads)}>
          <title>Cuádriceps — {LEVEL_LABELS[lvl.quads]}</title>
          <path d="M 71 146 C 66 162, 66 184, 72 204 L 82 205 C 83 185, 81 164, 78 150 Z" />
          <path d="M 80 152 C 83 166, 85 185, 84 204 L 89 203 C 91 185, 90 166, 86 154 Z" />
          <path d="M 113 146 C 118 162, 118 184, 112 204 L 102 205 C 101 185, 103 164, 106 150 Z" />
          <path d="M 104 152 C 101 166, 99 185, 100 204 L 95 203 C 93 185, 94 166, 98 154 Z" />
        </g>

        <g {...paint(lvl.calves)}>
          <title>Gemelos — {LEVEL_LABELS[lvl.calves]}</title>
          <path d="M 73 224 C 69 236, 70 252, 75 268 L 83 268 C 85 252, 85 236, 83 224 Z" />
          <path d="M 111 224 C 115 236, 114 252, 109 268 L 101 268 C 99 252, 99 236, 101 224 Z" />
        </g>
      </g>

      {/* ==================== VISTA TRASERA (Centro X = 268) ==================== */}
      <g>
        <path
          d="M 268 25
             C 277 25, 282 32, 281 41
             C 280 48, 276 52, 275 54
             L 279 61
             C 292 63, 304 66, 310 76
             C 314 84, 315 98, 314 112
             C 319 124, 323 139, 324 153
             C 326 159, 327 167, 323 171
             C 320 173, 317 168, 316 160
             C 312 146, 307 131, 303 117
             C 300 108, 297 98, 295 91
             C 293 104, 290 119, 290 134
             C 293 148, 296 166, 294 187
             C 292 202, 289 213, 288 222
             C 291 235, 291 252, 287 269
             C 285 278, 285 286, 289 292
             C 290 295, 283 297, 278 295
             C 275 293, 275 284, 275 273
             C 273 256, 271 239, 271 222
             C 270 203, 269 182, 268 165
             C 267 182, 266 203, 265 222
             C 265 239, 263 256, 261 273
             C 261 284, 261 293, 258 295
             C 253 297, 246 295, 247 292
             C 251 286, 251 278, 249 269
             C 245 252, 245 235, 248 222
             C 247 213, 244 202, 242 187
             C 240 166, 243 148, 246 134
             C 246 119, 243 104, 241 91
             C 239 98, 236 108, 233 117
             C 229 131, 224 146, 220 160
             C 219 168, 216 173, 213 171
             C 209 167, 210 159, 212 153
             C 213 139, 217 124, 222 112
             C 221 98, 222 84, 226 76
             C 232 66, 244 63, 257 61
             L 261 54
             C 260 52, 256 48, 255 41
             C 254 32, 259 25, 268 25 Z"
          fill="url(#silhouetteGrad)"
          stroke="#475569"
          strokeWidth="1.25"
        />

        <g {...paint(lvl.shoulders)}>
          <title>Hombros — {LEVEL_LABELS[lvl.shoulders]}</title>
          <path d="M 245 64 C 233 65, 226 72, 225 85 C 231 88, 239 85, 243 77 Z" />
          <path d="M 291 64 C 303 65, 310 72, 311 85 C 305 88, 297 85, 293 77 Z" />
        </g>

        <g {...paint(lvl.back)}>
          <title>Espalda / Dorsal — {LEVEL_LABELS[lvl.back]}</title>
          <path d="M 260 54 L 276 54 L 288 64 L 268 89 L 248 64 Z" />
          <path d="M 245 77 C 242 92, 245 110, 254 124 L 266 126 L 266 91 L 248 67 Z" />
          <path d="M 291 77 C 294 92, 291 110, 282 124 L 270 126 L 270 91 L 288 67 Z" />
        </g>

        <g {...paint(lvl.triceps)}>
          <title>Tríceps — {LEVEL_LABELS[lvl.triceps]}</title>
          <path d="M 226 87 C 222 96, 223 108, 228 115 C 233 113, 237 104, 239 92 C 235 89, 230 88, 226 87 Z" />
          <path d="M 310 87 C 314 96, 313 108, 308 115 C 303 113, 299 104, 297 92 C 301 89, 306 88, 310 87 Z" />
        </g>

        <g {...paint(lvl.forearms)}>
          <title>Antebrazos — {LEVEL_LABELS[lvl.forearms]}</title>
          <path d="M 225 116 C 219 126, 216 140, 215 152 L 221 153 C 226 142, 230 128, 231 117 Z" />
          <path d="M 311 116 C 317 126, 320 140, 321 152 L 315 153 C 310 142, 306 128, 305 117 Z" />
        </g>

        <g {...paint(lvl.glutes)}>
          <title>Glúteos — {LEVEL_LABELS[lvl.glutes]}</title>
          <path d="M 248 127 L 266.5 129 L 266.5 157 C 254 160, 244 152, 245 138 Z" />
          <path d="M 288 127 L 269.5 129 L 269.5 157 C 282 160, 292 152, 291 138 Z" />
        </g>

        <g {...paint(lvl.hamstrings)}>
          <title>Isquiotibiales — {LEVEL_LABELS[lvl.hamstrings]}</title>
          <path d="M 246 157 C 243 173, 244 191, 249 208 L 265 208 C 266 190, 266 173, 265 159 Z" />
          <path d="M 290 157 C 293 173, 292 191, 287 208 L 271 208 C 270 190, 270 173, 271 159 Z" />
        </g>

        <g {...paint(lvl.calves)}>
          <title>Gemelos — {LEVEL_LABELS[lvl.calves]}</title>
          <path d="M 249 221 C 244 233, 245 248, 251 264 L 260 264 C 263 248, 263 233, 260 221 Z" />
          <path d="M 287 221 C 292 233, 291 248, 285 264 L 276 264 C 273 248, 273 233, 276 221 Z" />
        </g>
      </g>
    </svg>
  )
}