import { User, PlayerEntry, TeamDraft } from "../types";
import { supabase } from "./supabase";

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

// ─── Sorteio via Supabase Edge Function segura (sem expor chave no frontend) ─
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
        rating: details?.rating || p.rating || 3,
        position: details?.position || p.position || 'Meio',
        weight: details?.weight || p.weight || 75,
      };
    });

  try {
    const { data, error } = await supabase.functions.invoke('gemini-assistant', {
      body: {
        action: 'balanceTeams',
        players: playerData,
      },
    });

    if (error || !data || !Array.isArray(data.teamAmarelo) || !Array.isArray(data.teamLaranja)) {
      throw error || new Error(data?.error || 'Resposta inválida da Edge Function');
    }

    return {
      teamAmarelo: data.teamAmarelo,
      teamLaranja: data.teamLaranja,
      justification: data.justification || 'Times equilibrados pela IA.',
      usedFallback: false,
    };
  } catch (err: any) {
    console.warn('⚠️ Gemini indisponível via Edge Function. Usando algoritmo local de sorteio.', err);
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

  // 1. Tenta Gemini Maps Grounding via Edge Function segura
  try {
    const { data, error } = await supabase.functions.invoke('gemini-assistant', {
      body: {
        action: 'searchLocation',
        query,
        userCoords,
      },
    });

    if (!error && data && Array.isArray(data.chunks)) {
      data.chunks.forEach((chunk: any) => {
        if (chunk.maps?.uri) {
          const title = chunk.maps.title || query;
          const cleanAddress = (data.text || '').split('\n')[0]?.replace(/\*/g, '').trim() || title;
          candidates.push({
            title,
            address: cleanAddress,
            uri: chunk.maps.uri,
            embedUrl: `https://maps.google.com/maps?q=${encodeURIComponent(title + ' ' + cleanAddress)}&z=16&output=embed`,
          });
        }
      });
    }
  } catch (err) {
    console.warn('Gemini Maps grounding indisponível, usando Nominatim:', err);
  }

  // 2. Complementa/faz fallback com Nominatim (OpenStreetMap)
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

  // 3. Fallback final garantido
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
