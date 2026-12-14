// @ts-nocheck
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

async function callGeminiWithFallback(apiKey: string, payload: unknown) {
  const models = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview', 'gemini-2.5-flash']
  const errors: string[] = []

  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      )
      const data = await res.json()
      if (res.ok) {
        return { ok: true, data, model }
      }
      const msg = data?.error?.message || `HTTP ${res.status}`
      errors.push(`${model}: ${msg}`)
      console.warn(`[analyze-workout] Fallo con ${model}:`, msg)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      errors.push(`${model}: ${msg}`)
    }
  }

  return { ok: false, error: errors.join(' | ') }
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
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const body = await req.json()

    // MODO 1: TRANSCRIBIR FOTO DE PIZARRA DE GIMNASIO / BOX
    if (body.mode === 'transcribe-board') {
      const imageBase64 = String(body.imageBase64 || '').trim()
      const mimeType = String(body.mimeType || 'image/jpeg').trim()

      if (!imageBase64) {
        return new Response(
          JSON.stringify({ error: 'Imagen no recibida en el servidor' }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const ocrPrompt = `Eres un entrenador de CrossFit, HYROX y fuerza. Lee el entrenamiento escrito en esta foto de pizarra de gimnasio y transcríbelo a texto limpio en español o nomenclatura estándar de WOD, listo para que un atleta lo registre.

Reglas:
1. Extrae bloques (ej. Fuerza, WOD, AMRAP, EMOM, For Time, Finisher), rondas, ejercicios, repeticiones, distancias y pesos (Rx/Scaled si aparecen, conservando los pesos principales).
2. Usa líneas claras y separadas (ej: "4 series de 8 Back Squat con 60 kg" o "3 rondas: 400m Run + 15 Wall Balls 9 kg + 12 Pull-ups").
3. Ignora nombres de alumnos apuntados en la pizarra, tiempos individuales de otras personas o dibujos decorativos.
4. Devuelve ÚNICAMENTE el texto transcrito del entrenamiento, sin saludos, sin explicaciones y sin bloques markdown.`

      const visionResult = await callGeminiWithFallback(apiKey, {
        contents: [
          {
            parts: [
              { text: ocrPrompt },
              {
                inlineData: {
                  mimeType,
                  data: imageBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 1024,
        },
      })

      if (!visionResult.ok) {
        return new Response(
          JSON.stringify({ error: `Gemini Vision: ${visionResult.error}` }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const transcribedText =
        visionResult.data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || ''

      return new Response(
        JSON.stringify({ transcribedText, model: visionResult.model }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // MODO 2: ANÁLISIS DE SESIÓN DE ENTRENAMIENTO
    const {
      rawText,
      text,
      structuredSummary,
      recentWorkouts,
      weights,
      tonnage,
      kcal,
      muscles,
      runningData,
      weightKg,
      profile,
      effortLabel,
      rpe,
    } = body

    const workoutInput = String(rawText || text || '').trim()
    if (!workoutInput) {
      return new Response(
        JSON.stringify({ error: 'Texto del entrenamiento vacío' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const athleteWeight = profile?.weightKg || weightKg || 75
    const athleteGoal = profile?.goal || 'rendimiento general'
    const effortContext = effortLabel
      ? `${effortLabel}${typeof rpe === 'number' ? ` (RPE ${rpe}/10)` : ''}`
      : 'No especificado'

    const prompt = `Eres un entrenador personal experto en fuerza, calistenia, CrossFit/HYROX y resistencia.
Analiza el texto libre de la sesión y devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:

{
  "exercises": [
    {
      "key": "pull_up | dips | muscle_up | pike_push_up | push_up | dead_hang | plank | box_step_up | squat | deadlift | power_clean | snatch | thruster | press | lunges | wall_ball | kettlebell | dumbbell | sled_push | sled_pull | farmers_carry | sandbag | burpee_broad_jump | burpees | skierg | row | bike",
      "name": "Nombre limpio en español (ej: Dominadas (con goma azul))",
      "modality": "W | G | M | R",
      "summary": "Resumen claro (ej: 4×6 (24 reps) · -15 kg)",
      "totalReps": 24,
      "maxWeightKg": -15,
      "tonnageKg": 0,
      "isBodyweightLoad": true
    }
  ],
  "weights": { "pull_up": -15, "dips": 15, "press": 20, "squat": 50, "deadlift": 60 },
  "repsMap": { "pull_up": 24, "dips": 15, "press": 24, "squat": 24, "deadlift": 15 },
  "tonnage": 2485,
  "kcal": 420,
  "muscles": { "back": 3, "chest": 2, "shoulders": 3, "arms": 2, "quads": 3, "hamstrings": 3, "glutes": 3, "core": 2, "calves": 1 },
  "feedback": "Feedback de entrenador cercano, motivador y muy específico en español (90-130 palabras). Menciona los ejercicios reales hechos, tiene en cuenta la sensación/RPE reportado por el atleta para ajustar el consejo de recuperación o progresión, y da un objetivo concreto para la próxima sesión."
}

Reglas de interpretación:
1. Goma / banda de asistencia ("goma de 15", "goma azul"): maxWeightKg y weights[key] NEGATIVOS (-15), isBodyweightLoad = true, tonnageKg = 0.
2. Lastre en ejercicios corporales ("lastre de 5k"): maxWeightKg y weights[key] POSITIVOS (5), isBodyweightLoad = true, tonnageKg = totalReps * 5.
3. Mancuernas / pesas dobles ("pesas de 10 kg", "mancuernas de 15", "en cada mano"): multiplica por 2 -> maxWeightKg = 20.
4. Series con progresión de peso ("fondos con lastre 3 series con 5kg, 10kg y 15kg 5x5x5" o "2 series con 50 kg y otra con 60 kg"): NO aplanes todo al peso máximo. Desglosa cada bloque en "summary" (ej: "1×5 (+5 kg) + 1×5 (+10 kg) + 1×5 (+15 kg)" o "2 series (50 kg) + 1 serie (60 kg)"), pon el peso máximo alcanzado en "maxWeightKg" y "weights[key]", y calcula "tonnageKg" sumando cada serie por su peso real (5×5 + 5×10 + 5×15 = 150 kg). Si no se indican reps, estima 5 reps por serie.
5. Intensidad muscular ("muscles"): enteros de 1 a 3 usando solo: chest, back, shoulders, arms, core, quads, hamstrings, glutes, calves, lowerback.
6. Sensación / RPE: Si el atleta indica que fue "Cómodo" (RPE <= 6), anímale a subir ligeramente carga o ritmo en la próxima sesión. Si indica "Duro" o "Al límite" (RPE >= 8.5), prioriza recuperación activa, sueño y descarga muscular.

Datos de la sesión:
- Texto del atleta: """${workoutInput}"""
- Sensación / Esfuerzo percibido: ${effortContext}
- Pre-análisis local: ${structuredSummary || 'Ninguno'}
- Pesos locales: ${JSON.stringify(weights || {})}
- Tonelaje/Kcal locales: ${tonnage || 0} kg / ${kcal || 0} kcal
- Músculos locales: ${JSON.stringify(muscles || {})}
${runningData ? `- Carrera: ${runningData.distanceKm} km en ${runningData.durationFormatted} (${runningData.paceFormatted})` : ''}
- Perfil: ${athleteWeight} kg, objetivo: ${athleteGoal}
- Historial reciente: ${recentWorkouts || 'Sin historial'}`

    const textResult = await callGeminiWithFallback(apiKey, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.5,
        maxOutputTokens: 2048,
        responseMimeType: 'application/json',
      },
    })

    if (!textResult.ok) {
      return new Response(
        JSON.stringify({ error: textResult.error }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const rawJsonText = textResult.data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '{}'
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
        model: textResult.model,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno en analyze-workout'
    console.error('[analyze-workout error]:', message)
    return new Response(
      JSON.stringify({ error: message }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})