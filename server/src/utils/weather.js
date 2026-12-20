// Weather forecasts from Open-Meteo (https://open-meteo.com): free, NO API KEY. The free service is for non-commercial use and
// asks for a credit line ("Weather data by Open-Meteo.com"). Only the destination's coordinates are sent, never user data.
export const ATTRIBUTION = "Weather data by Open-Meteo.com";
export const ATTRIBUTION_URL = "https://open-meteo.com/";
export const FORECAST_DAYS = 16; // the most the service gives (about two weeks ahead)

// When does a day count as "rain" for the itinerary? Change these numbers to be more or less careful.
export const TUNING = {
  rainChance: 60, // percent: a drizzle day only counts as rain when the chance is at least this...
  rainMm: 1,      // ...and at least this much rain is expected
};

export class WeatherError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

// WMO weather codes used by Open-Meteo
const TEXT = {
  0: "Clear sky", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Freezing fog",
  51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 56: "Freezing drizzle", 57: "Freezing drizzle",
  61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain",
  71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains",
  80: "Rain showers", 81: "Rain showers", 82: "Violent rain showers", 85: "Snow showers", 86: "Heavy snow showers",
  95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with heavy hail",
};
const WET = new Set([61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]); // rain, snow, showers, storms
const CLEAR = new Set([0, 1]);

export const describeCode = (code) => TEXT[code] ?? "Unknown";

// -> "rain" | "cloudy" | "sunny" (the three values the itinerary understands)
export function classify({ code, rainChance, rainMm }) {
  if (WET.has(code)) return "rain";
  if ((rainChance ?? 0) >= TUNING.rainChance && (rainMm ?? 0) >= TUNING.rainMm) return "rain"; // a wet drizzle or an unlucky code
  if (CLEAR.has(code)) return "sunny";
  return "cloudy";
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

// Asks Open-Meteo for the next 16 days at a place. Returns [{ date, code, text, weather, tempMax, tempMin, rainChance, rainMm }]
export async function fetchForecast({ lat, lng }, { fetchImpl = fetch, env = process.env } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new WeatherError(400, "This destination has no map position.", "no_position");
  const base = env.OPEN_METEO_URL || "https://api.open-meteo.com/v1/forecast";
  const query = new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lng.toFixed(4),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max",
    timezone: "auto",            // days start at midnight at the destination, which is what travellers expect
    forecast_days: String(FORECAST_DAYS),
  });

  let res;
  try {
    res = await fetchImpl(`${base}?${query}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  } catch (err) {
    console.error("Weather: could not reach Open-Meteo:", err.name, err.message);
    throw new WeatherError(502, "Could not reach the weather service. Check the server's internet connection.", "network");
  }
  if (res.status === 429) throw new WeatherError(503, "The weather service is busy. Please try again in a minute.", "busy");
  if (!res.ok) {
    console.error("Weather: Open-Meteo answered", res.status, (await res.text().catch(() => "")).slice(0, 200));
    throw new WeatherError(502, "The weather service could not give a forecast right now.", "upstream");
  }

  const data = await res.json().catch(() => null);
  const d = data?.daily;
  if (!d || !Array.isArray(d.time) || !d.time.length) {
    console.error("Weather: unexpected reply from Open-Meteo");
    throw new WeatherError(502, "The weather service sent an answer we could not read.", "unreadable");
  }
  return d.time
    .map((date, i) => {
      const code = num(d.weather_code?.[i]);
      const rainChance = num(d.precipitation_probability_max?.[i]);
      const rainMm = num(d.precipitation_sum?.[i]);
      return {
        date: String(date), code, text: describeCode(code),
        weather: code === null ? null : classify({ code, rainChance, rainMm }),
        tempMax: num(d.temperature_2m_max?.[i]), tempMin: num(d.temperature_2m_min?.[i]),
        rainChance: rainChance === null ? null : Math.round(rainChance), rainMm,
      };
    })
    .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date) && day.weather !== null);
}
