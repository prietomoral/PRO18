import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return json({ error: 'No autorizado.' }, 401)
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )

    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      return json({ error: 'Sesión inválida.' }, 401)
    }

    // Lee SOLO la clave personal del usuario (nunca una global del servidor)
    const { data: settings, error: settingsError } = await supabase
      .from('user_ai_settings')
      .select('gemini_api_key, model')
      .eq('user_id', user.id)
      .maybeSingle()

    if (settingsError || !settings?.gemini_api_key) {
      return json(
        { error: 'Conecta primero tu clave gratuita de Google en tu Perfil.' },
        400
      )
    }

    const { prompt, workouts, rms } = await req.json()
    if (!prompt) {
      return json({ error: 'Falta la pregunta.' }, 400)
    }

    const model = settings.model || 'gemini-2.5-flash'
    const apiKey = settings.gemini_api_key

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Eres el entrenador personal IA de Pro18. Responde en español, de forma clara y directa.\n\nDatos recientes:\nEntrenos: ${JSON.stringify(workouts ?? [])}\nRMs: ${JSON.stringify(rms ?? [])}\n\nPregunta del usuario:\n${prompt}`,
                },
              ],
            },
          ],
        }),
      }
    )

    const data = await geminiRes.json()
    if (!geminiRes.ok) {
      const msg = data?.error?.message || 'Error al consultar la API de Gemini.'
      return json({ error: msg }, geminiRes.status)
    }

    const answer =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'No se pudo generar respuesta.'

    return json({ answer }, 200)
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'Error interno.' },
      500
    )
  }
})

function json(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}