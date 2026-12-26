// @ts-nocheck
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

async function discoverFallbackModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
    )
    if (!res.ok) return []
    const data = await res.json()
    const list = Array.isArray(data?.models) ? data.models : []
    return list
      .filter(
        (m: Record<string, unknown>) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent') &&
          typeof m.name === 'string' &&
          /gemini-(3|2\.[5-9]|flash|pro)/i.test(m.name) &&
          !/embedding|imagen|veo|tts|audio|robotics/i.test(m.name)
      )
      .map((m: Record<string, unknown>) => String(m.name).replace(/^models\//, ''))
      .slice(0, 4)
  } catch {
    return []
  }
}

async function callGeminiWithFallback(
  apiKey: string,
  payload: Record<string, unknown>,
  preferredModel?: string | null
) {
  const defaultModels = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite-preview']
  const primaryModels = preferredModel
    ? [preferredModel, ...defaultModels.filter((m) => m !== preferredModel)]
    : defaultModels

  const tried = new Set<string>()
  const errors: string[] = []

  const tryModels = async (modelsToTry: string[]) => {
    for (const model of modelsToTry) {
      if (tried.has(model)) continue
      tried.add(model)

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
    return null
  }

  const firstAttempt = await tryModels(primaryModels)
  if (firstAttempt) return firstAttempt

  const discovered = await discoverFallbackModels(apiKey)
  if (discovered.length > 0) {
    const secondAttempt = await tryModels(discovered)
    if (secondAttempt) return secondAttempt
  }

  return { ok: false, error: errors.join(' | ') }
}

function safeParseJsonObject(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/, '')
    .trim()

  const tryParse = (str: string) => {
    const fixed = str
      // Quita comas finales antes de } o ]
      .replace(/,\s*([}\]])/g, '$1')
      // Arregla el típico 45"" o 45" dentro de valores JSON
      .replace(/(\d+)\s*""/g, '$1 s"')
      // Escapa saltos de línea crudos dentro de strings JSON
      .replace(/\r?\n/g, '\\n')
    return JSON.parse(fixed)
  }

  try {
    return tryParse(cleaned)
  } catch {
    const firstBrace = cleaned.indexOf('{')
    const lastBrace = cleaned.lastIndexOf('}')
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const slice = cleaned.slice(firstBrace, lastBrace + 1)
      try {
        return tryParse(slice)
      } catch {
        // Fallback extra: si solo falla una comilla suelta dentro de "feedback"
        const sanitizedFeedback = slice.replace(
          /("feedback"\s*:\s*")([\s\S]*?)("\s*})/,
          (_m, p1, p2, p3) => `${p1}${String(p2).replace(/"/g, "'")}${p3}`
        )
        return tryParse(sanitizedFeedback)
      }
    }
    throw new Error(`JSON inválido recibido de Gemini: ${cleaned.slice(0, 120)}`)
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 1. Verificar usuario autenticado usando su JWT
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'NO_AUTH', message: 'Sesión no autenticada.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const {
      data: { user },
      error: userError,
    } = await supabaseClient.auth.getUser()

    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: 'NO_AUTH', message: 'Usuario no válido.' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 2. Obtener la clave personal del usuario desde public.user_ai_settings
    const { data: settings, error: settingsError } = await supabaseClient
      .from('user_ai_settings')
      .select('gemini_api_key, model')
      .eq('user_id', user.id)
      .maybeSingle()

    const apiKey = settings?.gemini_api_key?.trim()
    const userModel = settings?.model?.trim() || null

    if (settingsError || !apiKey) {
      return new Response(
        JSON.stringify({
          error: 'NO_USER_API_KEY',
          message: 'No tienes una clave personal de Google Gemini configurada en tu Perfil.',
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const body = await req.json()

    // MODO 1: TRANSCRIBIR FOTO DE PIZARRA
    if (body.mode === 'transcribe-board') {
      const imageBase64 = String(body.imageBase64 || '').trim()
      const mimeType = String(body.mimeType || 'image/jpeg').trim()

      if (!imageBase64) {
        return new Response(
          JSON.stringify({ error: 'Imagen no recibida en el servidor' }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const ocrPrompt = `Eres un entrenador de CrossFit, HYROX y fuerza. Lee el entrenamiento escrito en esta foto de pizarra de gimnasio y transcríbelo a texto limpio en español o nomenclatura estándar de WOD.
Reglas:
1. Extrae bloques, rondas, ejercicios, repeticiones, distancias y pesos.
2. Usa líneas claras y separadas.
3. Ignora nombres de alumnos, tiempos individuales o dibujos.
4. Devuelve ÚNICAMENTE el texto transcrito del entrenamiento, sin saludos ni markdown.`

      const visionResult = await callGeminiWithFallback(
        apiKey,
        {
          contents: [{ parts: [{ text: ocrPrompt }, { inlineData: { mimeType, data: imageBase64 } }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 2048,
          },
        },
        userModel
      )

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

    // MODO 2: SÍNTESIS PREVIA ANTES DE CONFIRMAR
    if (body.mode === 'synthesize') {
      const workoutInput = String(body.rawText || body.text || '').trim()
      if (!workoutInput) {
        return new Response(
          JSON.stringify({ error: 'Texto vacío' }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const synthPrompt = `Eres un analizador experto de entrenamientos (CrossFit, Calistenia, Halterofilia, HYROX, Fuerza, Running).
Analiza el texto completo de forma semántica (no por palabras sueltas) y devuelve ÚNICAMENTE un JSON válido con esta estructura:

{
  "exercises": [
    {
      "key": "Usa una de estas claves si encaja: pull_up | dips | muscle_up | pike_push_up | push_up | dead_hang | plank | box_step_up | squat | deadlift | power_clean | snatch | thruster | press | lunges | wall_ball | kettlebell | dumbbell | sled_push | sled_pull | farmers_carry | sandbag | burpee_broad_jump | burpees | skierg | row | bike | run | reverse_hyper. Si es otro ejercicio distinto, inventa una clave en snake_case (ej: hip_thrust, leg_curl).",
      "name": "Nombre normalizado en español (ej: Bar Muscle-Up con goma, Reverse Hyper / Hiperextensión inversa)",
      "modality": "W | G | M | R",
      "sets": 4,
      "repsPerSet": 10,
      "totalReps": 40,
      "weightKg": 0,
      "isBodyweightLoad": true,
      "needsWeight": false,
      "needsReps": false,
      "summary": "4×10 (40 reps) · +5 kg",
      "notes": "Detalle de progresión si hay pesos distintos por serie"
    }
  ],
  "cardio": {
    "hasCardio": false,
    "distanceKm": 0,
    "paceOrTime": "",
    "needsPaceOrTime": false
  }
}

Reglas críticas:
1. NO omitas NINGÚN ejercicio mencionado por el usuario, aunque tenga faltas de ortografía o esté en spanglish (ej: "reverse hype" = Reverse Hyper / Hiperextensión inversa, key: "reverse_hyper", modality: "W").
2. Rondas y series en cualquier orden:
  - Si dice "4 rondas y diez repeticiones de X" o "4 rondas: 10 X + 10 Y", multiplica rondas × repeticiones (4 × 10 = 40 totalReps).
  - Si dice "1 Bar Muscle-Up con goma 3 series con 35 kg", el número de series es 3 y las reps por serie son 1 -> totalReps = 3 (3×1).
  - Si dice "3 series de 8x10x12", suma las reps: 8 + 10 + 12 = 30 totalReps.
3. Goma / asistencia y erratas de unidad:
  - "con goma de 35 kg" -> weightKg negativo (-35), isBodyweightLoad = true, needsWeight = false.
  - Si dice "35 g" junto a goma o lastre en un ejercicio de fuerza/gimnásticos, interprétalo como 35 kg.
4. Lastre: "lastre de 5 kg" -> weightKg positivo (5), isBodyweightLoad = true, needsWeight = false.
5. Pesos variables por serie ("3 series con 35 kg, 35 kg, 25 kg (3x3x3)" o "70 kg, 80 kg, 85 kg, 85 kg (8x8x8x8)"): pon el peso máximo en weightKg (o el de mayor asistencia si es negativo), suma todas las repeticiones en totalReps, detalla cada serie en "summary" y pon needsWeight = false.
6. Cuándo marcar "needsWeight": true -> SOLO cuando sea un ejercicio que normalmente lleva carga externa (squat, deadlift, clean, snatch, thruster, press, wall_ball, kettlebell, dumbbell, sled, farmers_carry, sandbag) y el usuario NO haya puesto ningún peso en el texto. En gimnásticos sin mención de lastre/goma (dominadas, fondos, flexiones, burpees), weightKg = 0 y needsWeight = false.
7. Cuándo marcar "needsReps": true -> SOLO cuando el usuario escribió un ejercicio sin indicar cuántas repeticiones o series hizo.
8. NO uses comillas dobles (") ni para representar segundos ni para destacar texto dentro de name, summary, notes o feedback. Para segundos escribe siempre "s" o "seg" (ej: "2×45 s", "90 s totales").

Texto del entrenamiento:
"""${workoutInput}"""`

      const synthResult = await callGeminiWithFallback(
        apiKey,
        {
          contents: [{ parts: [{ text: synthPrompt }] }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 4096,
            responseMimeType: 'application/json',
          },
        },
        userModel
      )

      if (!synthResult.ok) {
        return new Response(
          JSON.stringify({ error: synthResult.error }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const rawJson = synthResult.data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '{}'
      const parsed = safeParseJsonObject(rawJson)

      return new Response(
        JSON.stringify({
          exercises: Array.isArray(parsed.exercises) ? parsed.exercises : [],
          cardio: parsed.cardio || { hasCardio: false, distanceKm: 0, paceOrTime: '', needsPaceOrTime: false },
          source: 'gemini',
          model: synthResult.model,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // MODO 3: CÁLCULO FINAL Y FEEDBACK DEL ENTRENADOR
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
Analiza la sesión ya confirmada por el atleta y devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:

{
  "exercises": [
    {
      "key": "pull_up | dips | muscle_up | pike_push_up | push_up | dead_hang | plank | box_step_up | squat | deadlift | power_clean | snatch | thruster | press | lunges | wall_ball | kettlebell | dumbbell | sled_push | sled_pull | farmers_carry | sandbag | burpee_broad_jump | burpees | skierg | row | bike | reverse_hyper | u otro snake_case si no está en la lista",
      "name": "Nombre limpio en español",
      "modality": "W | G | M | R",
      "summary": "Resumen claro",
      "totalReps": 24,
      "maxWeightKg": -15,
      "tonnageKg": 0,
      "isBodyweightLoad": true
    }
  ],
  "weights": { "pull_up": -15 },
  "repsMap": { "pull_up": 24 },
  "tonnage": 2485,
  "kcal": 420,
  "muscles": { "back": 3, "chest": 2, "shoulders": 3, "arms": 2, "quads": 3, "hamstrings": 3, "glutes": 3, "core": 2, "calves": 1 },
  "feedback": "Feedback de entrenador cercano, motivador y específico en español (90-130 palabras)."
}

Reglas:
- NO omitas ningún ejercicio mencionado (ej: "reverse hype" = Reverse Hyper / Hiperextensión inversa).
- Si dice "1 [ejercicio] ... 3 series", multiplica 3 × 1 = 3 totalReps.
- Si dice "35 g" junto a goma/lastre, interprétalo como 35 kg.
- NO uses comillas dobles (") ni para representar segundos ni para destacar texto dentro de name, summary, notes o feedback. Para segundos escribe siempre "s" o "seg" (ej: "2×45 s", "90 s totales").
- El campo "feedback" debe ser un único párrafo en una sola línea (sin saltos de línea ni comillas dobles).

Datos confirmados de la sesión:
- Texto del atleta: """${workoutInput}"""
- Síntesis confirmada: ${structuredSummary || 'Ninguno'}
- Sensación / Esfuerzo percibido: ${effortContext}
- Pesos confirmados: ${JSON.stringify(weights || {})}
- Tonelaje/Kcal calculados: ${tonnage || 0} kg / ${kcal || 0} kcal
- Músculos base: ${JSON.stringify(muscles || {})}
${runningData ? `- Carrera: ${runningData.distanceKm} km en ${runningData.durationFormatted} (${runningData.paceFormatted})` : ''}
- Perfil: ${athleteWeight} kg, objetivo: ${athleteGoal}
- Historial reciente: ${recentWorkouts || 'Sin historial'}`

    const textResult = await callGeminiWithFallback(
      apiKey,
      {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 4096,
          responseMimeType: 'application/json',
        },
      },
      userModel
    )

    if (!textResult.ok) {
      return new Response(
        JSON.stringify({ error: textResult.error }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const rawJsonText = textResult.data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '{}'
    const parsed = safeParseJsonObject(rawJsonText)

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