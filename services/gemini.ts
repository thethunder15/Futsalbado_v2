
import { GoogleGenAI, Type } from "@google/genai";
import { User, PlayerEntry, TeamDraft } from "../types";

const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY });

// ─── Algoritmo local de fallback ────────────────────────────────────────────
// Usado quando a API do Gemini estiver indisponível (cota esgotada, etc.)
const balanceTeamsLocally = (
  playerData: { name: string; rating: number; position: string; weight: number }[]
): TeamDraft & { usedFallback: boolean } => {
  const positionsOrder = ['Goleiro', 'Zagueiro', 'Lateral', 'Meio', 'Atacante'];
  const teamAmarelo: string[] = [];
  const teamLaranja: string[] = [];
  let sumAmarelo = 0;
  let sumLaranja = 0;
  let weightAmarelo = 0;
  let weightLaranja = 0;

  const grouped = new Map<string, typeof playerData>();
  positionsOrder.forEach(pos => grouped.set(pos, []));

  playerData.forEach(p => {
    const bucket = grouped.get(p.position) || grouped.get('Meio')!;
    bucket.push(p);
  });

  // Distribui posição por posição, ordenando por rating e peso, sempre escolhendo o time mais leve/fraco e com menos jogadores
  positionsOrder.forEach(pos => {
    const group = (grouped.get(pos) || []).sort((a, b) => (b.rating - a.rating) || (b.weight - a.weight));
    group.forEach(p => {
      const pickAmarelo =
        teamAmarelo.length < teamLaranja.length
          ? true
          : teamLaranja.length < teamAmarelo.length
            ? false
            : sumAmarelo !== sumLaranja
              ? sumAmarelo < sumLaranja
              : weightAmarelo <= weightLaranja;

      if (pickAmarelo) {
        teamAmarelo.push(p.name);
        sumAmarelo += p.rating;
        weightAmarelo += p.weight;
      } else {
        teamLaranja.push(p.name);
        sumLaranja += p.rating;
        weightLaranja += p.weight;
      }
    });
  });

  const diffRating = Math.abs(sumAmarelo - sumLaranja).toFixed(1);
  const diffWeight = Math.abs(weightAmarelo - weightLaranja);
  const goalkeepersCount = (grouped.get('Goleiro') || []).length;
  const justification = `Sorteio local (IA indisponível): times equilibrados por posição, rating (dif. ${diffRating}) e peso físico (dif. ${diffWeight}kg). Goleiros: ${goalkeepersCount}.`;

  return { teamAmarelo, teamLaranja, justification, usedFallback: true };
};

// ─── Função principal ────────────────────────────────────────────────────────
export const balanceTeams = async (
  players: PlayerEntry[],
  userDetails: Record<string, User>
): Promise<TeamDraft & { usedFallback?: boolean }> => {
  const playerData = players
    .filter(p => p.status === 'confirmado')
    .map(p => {
      const details = userDetails[p.userId];
      return {
        name: p.name,
        rating: details?.rating || 3,
        position: details?.position || 'Meio',
        weight: details?.weight || 75
      };
    });

  const prompt = `
    Organize esses jogadores de futebol em dois times equilibrados (Colete Amarelo e Colete Laranja).
    REGRAS OBRIGATÓRIAS:
    1. Não permita que 2 Goleiros fiquem no mesmo time. Se houver 2 goleiros, coloque um em cada time.
    2. Equilibre os times por posição (ex: distribua os Zagueiros, Meias e Atacantes igualmente entre os times).
    3. Considere o nível de habilidade (rating de 1 a 5) para que a soma das habilidades de cada time seja o mais próxima possível.
    4. Considere o peso (weight em kg) dos jogadores, de modo a formar times fisicamente equilibrados também (distribua os jogadores mais pesados igualmente).
    
    Jogadores: ${JSON.stringify(playerData)}
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            teamAmarelo: { type: Type.ARRAY, items: { type: Type.STRING } },
            teamLaranja: { type: Type.ARRAY, items: { type: Type.STRING } },
            justification: { type: Type.STRING, description: "Explicação breve de por que os times estão equilibrados" }
          },
          required: ["teamAmarelo", "teamLaranja", "justification"]
        }
      }
    });

    return { ...JSON.parse(response.text), usedFallback: false };

  } catch (err: any) {
    const status = err?.status ?? err?.errorDetails?.[0]?.reason ?? '';
    const isQuota = err?.message?.includes('429') || err?.message?.includes('RESOURCE_EXHAUSTED') || String(status) === '429';

    if (isQuota) {
      console.warn('⚠️ Cota da API Gemini esgotada. Usando algoritmo local de sorteio.');
    } else {
      console.error('Erro na API Gemini:', err);
    }

    // Fallback: sorteio local
    return balanceTeamsLocally(playerData);
  }
};

export interface LocationResult {
  title: string;
  address: string;
  uri: string;
  lat?: number;
  lng?: number;
  embedUrl: string;
}

const searchNominatim = async (
  query: string,
  userCoords?: { lat: number; lng: number }
): Promise<LocationResult[]> => {
  const params = new URLSearchParams({
    format: 'json',
    addressdetails: '1',
    countrycodes: 'br',
    limit: '5',
    q: query,
  });

  if (userCoords) {
    // Prioriza resultados próximos ao usuário (~50km) sem bloquear resultados mais distantes
    const delta = 0.5;
    params.set(
      'viewbox',
      `${userCoords.lng - delta},${userCoords.lat + delta},${userCoords.lng + delta},${userCoords.lat - delta}`
    );
  }

  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return [];
  const items = await res.json();
  if (!Array.isArray(items)) return [];

  return items.map((item: any) => {
    const lat = parseFloat(item.lat);
    const lng = parseFloat(item.lon);
    const addr = item.address || {};
    const shortParts = [
      item.name || addr.road,
      addr.house_number,
      addr.suburb || addr.neighbourhood,
      addr.city || addr.town || addr.village,
      addr.state,
    ].filter(Boolean);

    const address = shortParts.length > 0 ? shortParts.join(', ') : item.display_name;
    const title = item.name || shortParts[0] || query;
    const uri = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    const embedUrl = `https://maps.google.com/maps?q=${lat},${lng}&z=16&output=embed`;

    return { title, address, uri, lat, lng, embedUrl };
  });
};

export const searchLocationOnMaps = async (
  query: string,
  userCoords?: { lat: number; lng: number }
): Promise<{ text: string; uri: string | null; candidates: LocationResult[] }> => {
  const candidates: LocationResult[] = [];

  // 1. Tenta Gemini com Google Maps Grounding
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Encontre o endereço completo e o link oficial do Google Maps para o local de futebol/quadra no Brasil: "${query}". Responda apenas com o nome do local e endereço completo em uma linha.`,
      config: {
        tools: [{ googleMaps: {} }],
        toolConfig: userCoords ? {
          retrievalConfig: {
            latLng: {
              latitude: userCoords.lat,
              longitude: userCoords.lng
            }
          }
        } : undefined
      },
    });

    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    chunks.forEach((chunk: any) => {
      if (chunk.maps?.uri) {
        const title = chunk.maps.title || query;
        const cleanAddress = (response.text || '').split('\n')[0]?.replace(/\*/g, '').trim() || title;
        candidates.push({
          title,
          address: cleanAddress,
          uri: chunk.maps.uri,
          embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(title + ' ' + cleanAddress)}&z=16&output=embed`,
        });
      }
    });
  } catch (err) {
    console.warn('Gemini Maps grounding indisponível, usando geocodificação alternativa:', err);
  }

  // 2. Complementa/faz fallback com Nominatim (OpenStreetMap) para garantir coordenadas exatas
  try {
    const nomResults = await searchNominatim(query, userCoords);
    nomResults.forEach(r => {
      if (!candidates.some(c => c.uri === r.uri)) {
        candidates.push(r);
      }
    });
  } catch (err) {
    console.warn('Erro ao buscar no Nominatim:', err);
  }

  // 3. Fallback final garantido: link direto de busca no Google Maps para o texto digitado
  if (candidates.length === 0) {
    const fallbackUri = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    candidates.push({
      title: query,
      address: query,
      uri: fallbackUri,
      embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=15&output=embed`,
    });
  }

  const best = candidates[0];
  return {
    text: best.address,
    uri: best.uri,
    candidates,
  };
};

export const generateMatchHype = async (matchTitle: string, location: string): Promise<string> => {
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: `Crie uma convocação animada e engraçada para uma pelada de futebol chamada "${matchTitle}" que vai acontecer em "${location}". Use gírias de futebol brasileiro.`,
  });
  return response.text;
};
