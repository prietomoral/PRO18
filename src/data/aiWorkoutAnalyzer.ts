import type {
  Modality,
  ModalityBreakdown,
  MuscleIntensity,
  MuscleKey,
  ParsedExercise,
  RunningData,
  UserProfile,
} from '@/domain/types'
import {
  formatPaceFromSec,
  formatSecondsToClock,
  parseRunningSession,
  parseWorkoutText,
} from '@/domain/workoutCalculator'

export interface AiAnalyzedWorkout {
  summaryTitle: string
  exercises: ParsedExercise[]
  directMetrics?: {
    kcal: number
    tonnage: number
    modalities: ModalityBreakdown
    muscles: Partial<Record<MuscleKey, MuscleIntensity>>
    runningData?: RunningData | null
    coachInsight?: string
  }
  usedRealAi: boolean
}

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY as string | undefined

export async function analyzeWorkoutWithAI(
  rawText: string,
  profile: UserProfile | null
): Promise<AiAnalyzedWorkout> {
  if (!GEMINI_API_KEY || GEMINI_API_KEY.trim() === '') {
    return runLocalFallback(rawText, profile)
  }

  const weightKg = profile?.weightKg ?? 75
  const sex = profile?.sex ?? 'male'
  const level = profile?.experienceLevel ?? 'intermediate'
  const localRunInfo = parseRunningSession(rawText, profile)

  const prompt = `Eres un entrenador experto en Cross Training, Hyrox, Calistenia y Running.
Analiza el siguiente entrenamiento escrito por el atleta y devuelve ÚNICAMENTE un objeto JSON válido (sin markdown, sin bloques \`\`\`json).

Datos del atleta:
- Peso corporal: ${weightKg} kg
- Sexo: ${sex}
- Nivel: ${level}

Texto del entrenamiento:
"""${rawText}"""

Reglas de cálculo fisiológico:
1. Si es RUNNING (ej: "5km a 6 min/km", "10K en 45:30", "series de carrera"): calcula el tiempo total (distancia * ritmo), las calorías reales usando ~1.03 kcal * pesoKg * km (ajustado por intensidad del ritmo y desnivel) y activa principalmente "calves": 3, "quads": 2, "hamstrings": 2, "glutes": 2, "core": 1. Modalidad "R".
2. Si es CALISTENIA (ej: dominadas, fondos/dips, flexiones, muscle-ups, pino/HSPU, L-sit, pistol squats, abdominales): cuenta series x repeticiones reales, estima el gasto energético según volumen y peso corporal, activa los músculos específicos con intensidad 1 (bajo), 2 (medio) o 3 (alto). Modalidad "G". Si el texto no menciona lastre/chaleco, "weighted" debe ser false.
3. Si hay ejercicios con CARGA EXTERNA (barra, mancuernas, kettlebell, trineo, wall ball, sacos o calistenia lastrada): marca "weighted": true en esos ejercicios para que la app pueda confirmar los kilos si el usuario no los escribió, o extrae el peso en kg si ya aparece en el texto (ej: "con 60kg"). Modalidad "W".
4. Si es cardio en máquina (remo, bici, ski erg, comba): Modalidad "M".
5. Solo usa estas claves exactas en "muscles": "chest", "shoulders", "arms", "core", "quads", "calves", "back", "lowerback", "glutes", "hamstrings". Valores enteros: 1, 2 o 3.

Devuelve exactamente esta estructura JSON:
{
  "summaryTitle": "Resumen limpio y claro de la sesión en español",
  "coachInsight": "Frase breve (máx 120 caracteres) con feedback técnico o fisiológico de la sesión",
  "kcal": 380,
  "modalities": { "M": 0, "W": 0, "G": 0, "R": 1 },
  "muscles": { "calves": 3, "quads": 2, "hamstrings": 2 },
  "exercises": [
    {
      "name": "Nombre estandarizado del ejercicio",
      "modality": "R",
      "estReps": 1,
      "weighted": false,
      "detectedWeightKg": 0,
      "kcalBase": 360,
      "muscles": { "calves": 3, "quads": 2 }
    }
  ]
}`

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      }
    )

    if (!response.ok) {
      throw new Error(`Gemini HTTP ${response.status}`)
    }

    const result = await response.json()
    const rawJsonText: string =
      result?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
    const parsed = JSON.parse(rawJsonText)

    const exercises: ParsedExercise[] = Array.isArray(parsed.exercises)
      ? parsed.exercises.map((ex: Record<string, unknown>) => ({
          name: String(ex.name || 'Ejercicio'),
          keys: [],
          modality: (['M', 'W', 'G', 'R'].includes(String(ex.modality))
            ? String(ex.modality)
            : 'M') as Modality,
          defaultReps: Number(ex.estReps) || 15,
          estReps: Number(ex.estReps) || 15,
          weighted: Boolean(ex.weighted),
          detectedWeightKg: Number(ex.detectedWeightKg) || 0,
          kcalBase: Number(ex.kcalBase) || 90,
          muscles: (ex.muscles as Partial<Record<MuscleKey, MuscleIntensity>>) || { core: 2 },
        }))
      : []

    const hasRunModality =
      Number(parsed.modalities?.R) > 0 ||
      exercises.some((ex) => ex.modality === 'R') ||
      Boolean(localRunInfo)

    const runningData: RunningData | null = localRunInfo
      ? {
          distanceKm: localRunInfo.distanceKm,
          durationSec: localRunInfo.durationSec,
          paceSecPerKm: localRunInfo.paceSecPerKm,
          paceFormatted: localRunInfo.paceFormatted,
          durationFormatted: localRunInfo.durationFormatted,
          elevationGainM: localRunInfo.elevationGainM,
          runType: localRunInfo.runType,
        }
      : null

    return {
      summaryTitle: String(parsed.summaryTitle || rawText),
      exercises,
      directMetrics: {
        kcal: Math.max(50, Math.round(Number(parsed.kcal) || 250)),
        tonnage: 0,
        modalities: {
          M: Number(parsed.modalities?.M) || 0,
          W: Number(parsed.modalities?.W) || 0,
          G: Number(parsed.modalities?.G) || 0,
          R: Number(parsed.modalities?.R) || (hasRunModality ? 1 : 0),
        },
        muscles: parsed.muscles || {},
        runningData,
        coachInsight: parsed.coachInsight ? String(parsed.coachInsight) : undefined,
      },
      usedRealAi: true,
    }
  } catch (err) {
    console.warn('Fallo llamada Gemini, usando analizador local:', err)
    return runLocalFallback(rawText, profile)
  }
}

function runLocalFallback(
  rawText: string,
  profile: UserProfile | null
): AiAnalyzedWorkout {
  const runInfo = parseRunningSession(rawText, profile)

  if (runInfo) {
    const runningData: RunningData = {
      distanceKm: runInfo.distanceKm,
      durationSec: runInfo.durationSec,
      paceSecPerKm: runInfo.paceSecPerKm,
      paceFormatted: formatPaceFromSec(runInfo.paceSecPerKm),
      durationFormatted: formatSecondsToClock(runInfo.durationSec),
      elevationGainM: runInfo.elevationGainM,
      runType: runInfo.runType,
    }

    return {
      summaryTitle: `Carrera ${runInfo.distanceKm} km · Ritmo ${runningData.paceFormatted} (${runningData.durationFormatted})`,
      exercises: [
        {
          name: `Running ${runInfo.distanceKm} km`,
          keys: ['run'],
          modality: 'R',
          defaultReps: 1,
          estReps: 1,
          weighted: false,
          kcalBase: runInfo.kcal,
          muscles: { calves: 3, quads: 2, hamstrings: 2, glutes: 2, core: 1 },
        },
      ],
      directMetrics: {
        kcal: runInfo.kcal,
        tonnage: 0,
        modalities: { M: 0, W: 0, G: 0, R: 1 },
        muscles: {
          calves: runInfo.distanceKm >= 8 ? 3 : 2,
          quads: runInfo.distanceKm >= 12 ? 3 : 2,
          hamstrings: 2,
          glutes: 2,
          core: 1,
        },
        runningData,
        coachInsight: `Rodaje de ${runInfo.distanceKm} km completado en ${runningData.durationFormatted} a ${runningData.paceFormatted}.`,
      },
      usedRealAi: false,
    }
  }

  return {
    summaryTitle: rawText,
    exercises: parseWorkoutText(rawText),
    usedRealAi: false,
  }
}