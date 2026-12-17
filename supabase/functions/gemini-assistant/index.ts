import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const geminiKey = Deno.env.get('GEMINI_API_KEY');

  if (!geminiKey) {
    return jsonResponse({ error: 'GEMINI_API_KEY secret não configurada no Supabase.' }, 503);
  }

  // 1. Validar JWT do usuário autenticado
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user: callerUser }, error: callerError } = await callerClient.auth.getUser();
  if (callerError || !callerUser) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  // 2. Validar se o usuário é administrador
  const adminClient = createClient(supabaseUrl, serviceKey);
  const { data: callerProfile, error: profileError } = await adminClient
    .from('users')
    .select('isAdmin')
    .eq('id', callerUser.id)
    .single();

  if (profileError || !callerProfile?.isAdmin) {
    return jsonResponse({ error: 'Forbidden: apenas administradores podem usar a IA.' }, 403);
  }

  try {
    const body = await req.json();
    const { action } = body;

    if (action === 'balanceTeams') {
      const players = body.players;
      if (!Array.isArray(players) || players.length < 2) {
        return jsonResponse({ error: 'São necessários pelo menos 2 jogadores.' }, 400);
      }

      const prompt = `
        Organize esses jogadores de futebol em dois times equilibrados (Colete Amarelo e Colete Laranja).
        REGRAS OBRIGATÓRIAS:
        1. Não permita que 2 Goleiros fiquem no mesmo time. Se houver 2 goleiros, coloque um em cada time.
        2. Equilibre os times por posição (ex: distribua os Zagueiros, Laterais, Meias e Atacantes igualmente entre os times).
        3. Considere o nível de habilidade (rating de 1 a 5) para que a soma das habilidades de cada time seja o mais próxima possível.
        4. Considere o peso (weight em kg) dos jogadores, de modo a formar times fisicamente equilibrados também (distribua os jogadores mais pesados igualmente).

        Jogadores: ${JSON.stringify(players)}
      `;

      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: 'OBJECT',
                properties: {
                  teamAmarelo: { type: 'ARRAY', items: { type: 'STRING' } },
                  teamLaranja: { type: 'ARRAY', items: { type: 'STRING' } },
                  justification: {
                    type: 'STRING',
                    description: 'Explicação breve de por que os times estão equilibrados',
                  },
                },
                required: ['teamAmarelo', 'teamLaranja', 'justification'],
              },
            },
          }),
        }
      );

      if (!geminiRes.ok) {
        const errText = await geminiRes.text();
        return jsonResponse({ error: 'Gemini API error', status: geminiRes.status, details: errText }, geminiRes.status);
      }

      const geminiData = await geminiRes.json();
      const text = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        return jsonResponse({ error: 'Resposta vazia da API Gemini' }, 502);
      }

      const parsed = JSON.parse(text);
      return jsonResponse(parsed, 200);
    }

    if (action === 'searchLocation') {
      const query = String(body.query || '').trim();
      const userCoords = body.userCoords;
      if (!query) {
        return jsonResponse({ error: 'query é obrigatória' }, 400);
      }

      const payload: Record<string, unknown> = {
        contents: [
          {
            parts: [
              {
                text: `Encontre o endereço completo e o link oficial do Google Maps para o local de futebol/quadra no Brasil: "${query}". Responda apenas com o nome do local e endereço completo em uma linha.`,
              },
            ],
          },
        ],
        tools: [{ googleMaps: {} }],
      };

      if (userCoords && typeof userCoords.lat === 'number' && typeof userCoords.lng === 'number') {
        payload.toolConfig = {
          retrievalConfig: {
            latLng: {
              latitude: userCoords.lat,
              longitude: userCoords.lng,
            },
          },
        };
      }

      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
          },
          body: JSON.stringify(payload),
        }
      );

      if (!geminiRes.ok) {
        const errText = await geminiRes.text();
        return jsonResponse({ error: 'Gemini Maps error', status: geminiRes.status, details: errText }, geminiRes.status);
      }

      const geminiData = await geminiRes.json();
      const candidate = geminiData?.candidates?.[0];
      const text = candidate?.content?.parts?.[0]?.text || '';
      const chunks = candidate?.groundingMetadata?.groundingChunks || [];
      return jsonResponse({ text, chunks }, 200);
    }

    return jsonResponse({ error: 'Ação inválida' }, 400);
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'Erro interno' }, 500);
  }
});
