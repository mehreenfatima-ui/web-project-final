import { db } from "../db/database.js";
import { fetchForecast, classify, describeCode, WeatherError, FORECAST_DAYS } from "./weather.js";
import { addDays } from "./dates.js";

const ageHours = (fetchedAt, now) => (now - Date.parse(`${fetchedAt.replace(" ", "T")}Z`)) / 3_600_000;

const toDay = (r) => ({
  date: r.date, code: r.code, text: describeCode(r.code),
  weather: classify({ code: r.code, rainChance: r.rain_chance, rainMm: r.rain_mm }),
  tempMax: r.temp_max, tempMin: r.temp_min, rainChance: r.rain_chance, rainMm: r.rain_mm,
});

// The stored forecast for one date (or null). Never uses the internet.
export function storedDay(destinationId, date) {
  const r = db.prepare("SELECT * FROM weather_cache WHERE destination_id = ? AND date = ?").get(destinationId, date);
  return r ? toDay(r) : null;
}

// The forecast for a destination. Uses what is stored when it is fresh enough, otherwise asks Open-Meteo and stores the answer.
// If the service cannot be reached, older stored data is used (stale: true) rather than nothing.
// -> { days: [...], fetchedAt, stale }
export async function forecastFor(destination, { maxAgeHours = 3, now = Date.now(), fetchImpl, env } = {}) {
  const rows = db.prepare("SELECT * FROM weather_cache WHERE destination_id = ? ORDER BY date").all(destination.id);
  const fetchedAt = rows.length ? rows.map((r) => r.fetched_at).sort()[0] : null;
  if (rows.length && ageHours(fetchedAt, now) < maxAgeHours) return { days: rows.map(toDay), fetchedAt, stale: false };

  try {
    const fresh = await fetchForecast({ lat: destination.lat, lng: destination.lng }, { fetchImpl, env });
    if (!fresh.length) throw new WeatherError(502, "The weather service sent an answer we could not read.", "unreadable");
    const stamp = new Date(now).toISOString().slice(0, 19).replace("T", " ");
    const put = db.prepare(
      "INSERT INTO weather_cache (destination_id, date, code, temp_max, temp_min, rain_chance, rain_mm, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    db.exec("BEGIN");
    try {
      db.prepare("DELETE FROM weather_cache WHERE destination_id = ?").run(destination.id);
      for (const d of fresh) put.run(destination.id, d.date, d.code, d.tempMax, d.tempMin, d.rainChance, d.rainMm, stamp);
      db.exec("COMMIT");
    } catch (err) { db.exec("ROLLBACK"); throw err; }
    return { days: fresh, fetchedAt: stamp, stale: false };
  } catch (err) {
    if (rows.length && err instanceof WeatherError) return { days: rows.map(toDay), fetchedAt, stale: true };
    throw err;
  }
}

// Lines up a trip's dates with the forecast.
// status: "available" (we have a forecast) | "past" (before the forecast starts) | "too_far" (not forecast yet; opensOn says when it will be)
export function matchTripDays(dates, forecastDays) {
  const byDate = new Map(forecastDays.map((d) => [d.date, d]));
  const first = forecastDays[0]?.date, last = forecastDays.at(-1)?.date;
  return dates.map((date) => {
    const forecast = byDate.get(date);
    if (forecast) return { date, status: "available", forecast };
    if (first && date < first) return { date, status: "past", forecast: null };
    return { date, status: "too_far", forecast: null, opensOn: addDays(date, -(FORECAST_DAYS - 1)), after: last ?? null };
  });
}
