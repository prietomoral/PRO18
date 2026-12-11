// @ts-nocheck
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY')
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'GEMINI_API_KEY no configurada en Supabase Secrets' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const body = await req.json()
    const {
      rawText,
      text,
      structuredSummary,
      recentWorkouts,
      weights,
      tonnage,
      kcal,
      modalities,
      muscles,
      runningData,
      weightKg,
      profile,
    } = body

    const workoutInput = String(rawText || text || '').trim()
    if (!workoutInput) {
      return new Response(
        JSON.stringify({ error: 'Texto del entrenamiento vacío' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const athleteWeight = profile?.weightKg || weightKg || 75
    const athleteGoal = profile?.goal || 'rendimiento general'

    const prompt = `Eres un entrenador personal experto en fuerza, calistenia, CrossFit/HYROX y resistencia.
Analiza el texto libre de la sesión (puede venir de dictado por voz con erratas como "15 g" = 15 kg de goma, "5k" = 5 kg, "lasstre" = lastre, "otra con 60" = 1 serie con 60 kg) y devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:

{
  "exercises": [
    {
      "key": "pull_up | dips | muscle_up | pike_push_up | push_up | dead_hang | plank | box_step_up | squat | deadlift | power_clean | snatch | thruster | press | lunges | wall_ball | kettlebell | dumbbell | sled_push | sled_pull | farmers_carry | sandbag | burpee_broad_jump | burpees | skierg | row | bike",
      "name": "Nombre limpio en español (ej: Dominadas (con goma azul))",
      "modality": "W | G | M | R",
      "summary": "Resumen claro (ej: 4×6 (24 reps) · -15 kg  o  2 series (50 kg) + 1 serie (60 kg))",
      "totalReps": 24,
      "maxWeightKg": -15,
      "tonnageKg": 0,
      "isBodyweightLoad": true
    }
  ],
  "weights": { "pull_up": -15, "dips": 5, "press": 20, "squat": 50, "deadlift": 60 },
  "repsMap": { "pull_up": 24, "dips": 21, "press": 24, "squat": 24, "deadlift": 15 },
  "tonnage": 2485,
  "kcal": 420,
  "muscles": { "back": 3, "chest": 2, "shoulders": 3, "triceps": 2, "biceps": 2, "quads": 3, "hamstrings": 3, "glutes": 3, "core": 2, "calves": 1 },
  "feedback": "Feedback de entrenador cercano, motivador y muy específico en español (90-130 palabras). Menciona los ejercicios reales hechos, el equilibrio empuje/tracción o tren superior/inferior, un objetivo concreto para la próxima sesión basado en las cargas/series de hoy, y un consejo breve de nutrición o descanso."
}

Reglas de interpretación:
1. Goma / banda de asistencia ("goma de 15", "goma azul"): maxWeightKg y weights[key] NEGATIVOS (-15), isBodyweightLoad = true, tonnageKg = 0.
2. Lastre en ejercicios corporales ("lastre de 5k"): maxWeightKg y weights[key] POSITIVOS (5), isBodyweightLoad = true, tonnageKg = totalReps * 5.
3. Mancuernas / pesas dobles ("pesas de 10 kg", "mancuernas de 15", "en cada mano"): multiplica por 2 -> maxWeightKg = 20.
4. Series progresivas sin reps explícitas ("2 series con 50 kg y otra con 60 kg"): resume como "2 series (50 kg) + 1 serie (60 kg)", estima 5 reps por serie si no se indican y suma el tonelaje exacto.
5. Intensidad muscular ("muscles"): enteros de 1 a 3 usando solo: chest, back, shoulders, biceps, triceps, forearms, core, quads, hamstrings, glutes, calves.

Datos de la sesión:
- Texto del atleta: """${workoutInput}"""
- Pre-análisis local: ${structuredSummary || 'Ninguno'}
- Pesos locales: ${JSON.stringify(weights || {})}
- Tonelaje/Kcal locales: ${tonnage || 0} kg / ${kcal || 0} kcal
- Músculos locales: ${JSON.stringify(muscles || {})}
${runningData ? `- Carrera: ${runningData.distanceKm} km en ${runningData.durationFormatted} (${runningData.paceFormatted})` : ''}
- Perfil: ${athleteWeight} kg, objetivo: ${athleteGoal}
- Historial reciente: ${recentWorkouts || 'Sin historial'}`

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 2048,
            responseMimeType: 'application/json',
          },
        }),
      }
    )

    const data = await response.json()
    if (!response.ok) {
      throw new Error(data?.error?.message || `Gemini HTTP ${response.status}`)
    }

    const rawJsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '{}'
    const cleanJsonText = rawJsonText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim()
    const parsed = JSON.parse(cleanJsonText)

    return new Response(
      JSON.stringify({
        exercises: Array.isArray(parsed.exercises) ? parsed.exercises : [],
        weights: parsed.weights && typeof parsed.weights === 'object' ? parsed.weights : {},
        repsMap: parsed.repsMap && typeof parsed.repsMap === 'object' ? parsed.repsMap : {},
        tonnage: typeof parsed.tonnage === 'number' ? Math.round(parsed.tonnage) : tonnage || 0,
        kcal: typeof parsed.kcal === 'number' ? Math.round(parsed.kcal) : kcal || 0,
        muscles: parsed.muscles && typeof parsed.muscles === 'object' ? parsed.muscles : muscles || {},
        feedback:
          typeof parsed.feedback === 'string' && parsed.feedback.trim().length > 0
            ? parsed.feedback.trim()
            : 'Sesión registrada con éxito. Buen trabajo completando el volumen planificado.',
        source: 'gemini',
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno en analyze-workout'
    console.error('[analyze-workout error]:', message)
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})