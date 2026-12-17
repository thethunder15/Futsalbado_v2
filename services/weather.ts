// Serviço gratuito de previsão do tempo usando Open-Meteo (sem chave de API)

export interface WeatherForecast {
  tempC: number;
  rainChance: number;
  emoji: string;
  label: string;
}

const forecastCache = new Map<string, WeatherForecast | null>();

const mapWmoCode = (code: number): { emoji: string; label: string } => {
  if (code === 0) return { emoji: '☀️', label: 'Céu limpo' };
  if (code <= 2) return { emoji: '⛅', label: 'Parcialmente nublado' };
  if (code === 3) return { emoji: '☁️', label: 'Nublado' };
  if (code === 45 || code === 48) return { emoji: '🌫️', label: 'Neblina' };
  if (code >= 51 && code <= 57) return { emoji: '🌦️', label: 'Garoa' };
  if (code >= 61 && code <= 67) return { emoji: '🌧️', label: 'Chuva' };
  if (code >= 80 && code <= 82) return { emoji: '🌦️', label: 'Pancadas' };
  if (code >= 95) return { emoji: '⛈️', label: 'Tempestade' };
  return { emoji: '🌤️', label: 'Tempo aberto' };
};

const extractCoordsFromUri = (uri?: string): { lat: number; lng: number } | null => {
  if (!uri) return null;
  // Formatos comuns: ?query=-27.59,-48.54 | @-27.59,-48.54,15z | q=-27.59,-48.54
  const match = uri.match(/(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/);
  if (!match) return null;
  const lat = parseFloat(match[1]);
  const lng = parseFloat(match[2]);
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    return { lat, lng };
  }
  return null;
};

const geocodeCityFallback = async (location: string): Promise<{ lat: number; lng: number }> => {
  try {
    // Tenta extrair a última parte após vírgula (normalmente cidade) ou usa a string inteira
    const parts = location.split(',').map(s => s.trim()).filter(Boolean);
    const searchTerm = parts.length > 1 ? parts[parts.length - 1].replace(/\s*-\s*[A-Z]{2}$/i, '') : location;
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(searchTerm)}&count=1&language=pt&format=json&countryCode=BR`
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.results?.[0]) {
        return { lat: data.results[0].latitude, lng: data.results[0].longitude };
      }
    }
  } catch {
    // fallback silencioso
  }
  // Fallback regional padrão (Grande Florianópolis - SC)
  return { lat: -27.5954, lng: -48.548 };
};

export const getMatchWeather = async (
  date: string,
  time: string,
  location: string,
  locationUri?: string
): Promise<WeatherForecast | null> => {
  if (!date) return null;

  // Open-Meteo retorna previsão confiável até 15 dias à frente (e hoje)
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const targetDate = new Date(`${date}T12:00:00`);
  const diffDays = Math.round((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0 || diffDays > 15) return null;

  const hour = Math.min(23, Math.max(0, parseInt((time || '09:00').split(':')[0], 10) || 9));
  const cacheKey = `${date}_${hour}_${locationUri || location}`;
  if (forecastCache.has(cacheKey)) {
    return forecastCache.get(cacheKey) || null;
  }

  try {
    const coords = extractCoordsFromUri(locationUri) || (await geocodeCityFallback(location));
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&hourly=temperature_2m,precipitation_probability,weather_code&start_date=${date}&end_date=${date}&timezone=America%2FSao_Paulo`;
    const res = await fetch(url);
    if (!res.ok) {
      forecastCache.set(cacheKey, null);
      return null;
    }

    const data = await res.json();
    const temps: number[] = data?.hourly?.temperature_2m || [];
    const rains: number[] = data?.hourly?.precipitation_probability || [];
    const codes: number[] = data?.hourly?.weather_code || [];

    if (temps[hour] === undefined) {
      forecastCache.set(cacheKey, null);
      return null;
    }

    const { emoji, label } = mapWmoCode(codes[hour] ?? 0);
    const forecast: WeatherForecast = {
      tempC: Math.round(temps[hour]),
      rainChance: Math.round(rains[hour] ?? 0),
      emoji,
      label,
    };

    forecastCache.set(cacheKey, forecast);
    return forecast;
  } catch {
    forecastCache.set(cacheKey, null);
    return null;
  }
};
