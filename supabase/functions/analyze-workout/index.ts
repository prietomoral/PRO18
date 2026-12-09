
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
    const { rawText, exercises, tonnage, kcal, modalities, muscles, runningData, profile } = body

    const prompt = `Eres un entrenador experto en fuerza, calistenia, CrossFit/HYROX y resistencia. Analiza esta sesiÃ³n de entrenamiento y da un feedback tÃ©cnico, directo, motivador y accionable en espaÃ±ol (mÃ¡ximo 130 palabras, en 2-3 pÃ¡rrafos cortos).

Datos de la sesiÃ³n:
- DescripciÃ³n: ${rawText || 'No especificada'}
- Ejercicios detectados: ${JSON.stringify(exercises || [])}
- Tonelaje total: ${tonnage || 0} kg
- CalorÃ­as estimadas: ${kcal || 0} kcal
- Modalidades (W=Fuerza, G=GimnÃ¡sticos/Calistenia, M=MetabÃ³lico, R=Carrera): ${JSON.stringify(modalities || {})}
- Grupos musculares implicados (1-3): ${JSON.stringify(muscles || {})}
${runningData ? `- Carrera: ${runningData.distanceKm} km en ${runningData.durationFormatted} (${runningData.paceFormatted})` : ''}
${profile ? `- Perfil atleta: ${profile.weightKg || 75} kg, objetivo: ${profile.goal || 'rendimiento general'}` : ''}

Destaca el estÃ­mulo principal de la sesiÃ³n, el equilibrio entre patrones de movimiento o cargas, y da 1 recomendaciÃ³n concreta de recuperaciÃ³n o progresiÃ³n para la prÃ³xima sesiÃ³n.`

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 450,
          },
        }),
      }
    )

    const data = await response.json()
    if (!response.ok) {
      throw new Error(data?.error?.message || `Gemini HTTP ${response.status}`)
    }

    const feedback =
      data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      'SesiÃ³n registrada con Ã©xito. Buen trabajo completando el volumen planificado.'

    return new Response(
      JSON.stringify({ feedback, source: 'gemini' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno en analyze-workout'
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
