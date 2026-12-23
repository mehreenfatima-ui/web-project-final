import { db } from "../db/database.js";
import { toDestination, toPlace, toPackage } from "../db/mappers.js";
import { calcQuote } from "../utils/pricing.js";
import { addDays } from "../utils/dates.js";
import { generateItems, FILLERS, toMin } from "../utils/itinerary.js";
import { forecastFor, matchTripDays, storedDay } from "../utils/forecastStore.js";
import { WeatherError, ATTRIBUTION, ATTRIBUTION_URL } from "../utils/weather.js";

const WEATHER = ["sunny", "cloudy", "rain"];
const FUN_KINDS = ["activity", "fun"];

// ---------- helpers ----------
// Finds the trip and checks the user may use it. Sends the error itself and returns null if not.
function access(req, res, ownerOnly) {
  const id = /^\d+$/.test(req.params.id) ? Number(req.params.id) : null;
  const row = id ? db.prepare("SELECT * FROM trips WHERE id = ?").get(id) : null;
  const role = row ? db.prepare("SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?").get(id, req.user.id)?.role : null;
  if (!role) { res.status(404).json({ message: "Trip not found." }); return null; }
  if (ownerOnly && role !== "owner") {
    res.status(403).json({ message: "Only the trip owner can change the itinerary." });
    return null;
  }
  const pkg = toPackage(db.prepare("SELECT * FROM packages WHERE id = ?").get(row.package_id));
  return { row, role, pkg };
}

const chosenPlaces = (tripId) =>
  db.prepare("SELECT p.* FROM trip_choices tc JOIN places p ON p.id = tc.place_id WHERE tc.trip_id = ? ORDER BY p.id")
    .all(tripId).map(toPlace);

const selectionOf = (places) => ({
  hotel: places.find((p) => p.type === "hotel")?.id ?? null,
  restaurant: places.find((p) => p.type === "restaurant")?.id ?? null,
  transport: places.find((p) => p.type === "transport")?.id ?? null,
  activities: places.filter((p) => p.type === "activity").map((p) => p.id),
});

const weatherOf = (tripId, day) =>
  db.prepare("SELECT weather FROM itinerary_days WHERE trip_id = ? AND day = ?").get(tripId, day)?.weather ?? "sunny";

// Builds the plan from the trip's current choices and saves it (replacing any earlier plan)
function buildAndStore(row, pkg, pace) {
  const chosen = chosenPlaces(row.id);
  const items = generateItems({
    days: pkg.days,
    pace,
    hotel: chosen.find((p) => p.type === "hotel") ?? null,
    restaurant: chosen.find((p) => p.type === "restaurant") ?? null,
    activities: chosen.filter((p) => p.type === "activity"),
  });
  const add = db.prepare(
    `INSERT INTO itinerary_items (trip_id, day, position, start_time, end_time, kind, ref, title, location, setting, place_id, bonus)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM itinerary_items WHERE trip_id = ?").run(row.id);
    db.prepare("INSERT INTO itineraries (trip_id, pace) VALUES (?, ?) ON CONFLICT(trip_id) DO UPDATE SET pace = excluded.pace").run(row.id, pace);
    for (const i of items) {
      add.run(row.id, i.day, i.position, i.start, i.end, i.kind, i.ref, i.title, i.location, i.setting, i.placeId, i.bonus);
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

function ensureItinerary(row, pkg) {
  if (!db.prepare("SELECT 1 FROM itineraries WHERE trip_id = ?").get(row.id)) buildAndStore(row, pkg, "max");
}

// ---------- the response the website receives ----------
function itineraryResponse(row, role, pkg) {
  const destination = toDestination(db.prepare("SELECT * FROM destinations WHERE id = ?").get(row.destination_id));
  const chosen = chosenPlaces(row.id);
  const quote = calcQuote(pkg, chosen, selectionOf(chosen), row.members);
  const pace = db.prepare("SELECT pace FROM itineraries WHERE trip_id = ?").get(row.id).pace;

  const rows = db.prepare(
    `SELECT i.*, p.price AS place_price, p.name AS place_name, p.lat AS place_lat, p.lng AS place_lng
     FROM itinerary_items i LEFT JOIN places p ON p.id = i.place_id
     WHERE i.trip_id = ? ORDER BY i.day, i.position`
  ).all(row.id);

  // Where is each plan on the map? An activity has its own place. Breakfast, check-in/out and the rest break happen at the chosen
  // hotel, lunch and dinner at the chosen restaurant. Free-time slots and transport have no position.
  const hotel = chosen.find((p) => p.type === "hotel");
  const restaurant = chosen.find((p) => p.type === "restaurant");
  const spotOf = (r) => {
    if (r.place_id && r.place_lat != null) return { type: "activity", name: r.place_name, lat: r.place_lat, lng: r.place_lng };
    const ref = r.ref ?? "";
    const at = ref === "meal:breakfast" || ref.startsWith("stay:") || ref === "rest" ? ["hotel", hotel]
      : ref.startsWith("meal:") ? ["restaurant", restaurant] : [null, null];
    return at[1]?.lat != null ? { type: at[0], name: at[1].name, lat: at[1].lat, lng: at[1].lng } : null;
  };

  const days = [];
  for (let d = 1; d <= pkg.days; d++) {
    const weather = weatherOf(row.id, d);
    const date = addDays(row.start_date, d - 1);
    const f = storedDay(row.destination_id, date); // from the saved forecast; never waits for the internet
    const items = rows.filter((r) => r.day === d).map((r) => ({
      ...(() => { const spot = spotOf(r); return { lat: spot?.lat ?? null, lng: spot?.lng ?? null, spot: spot?.name ?? null, spotType: spot?.type ?? null }; })(),
      id: r.id, start: r.start_time, end: r.end_time, kind: r.kind, title: r.title, location: r.location,
      setting: r.setting, placeId: r.place_id, placePrice: r.place_price ?? null, bonus: Boolean(r.bonus),
      adjusted: r.orig_title !== null,
      originalTitle: r.orig_title,
      affected: weather === "rain" && r.setting === "outdoor",
    }));
    const acts = items.filter((i) => i.kind === "activity").map((i) => i.title);
    days.push({
      day: d,
      date,
      weather,
      forecast: f && { text: f.text, weather: f.weather, tempMax: f.tempMax, tempMin: f.tempMin, rainChance: f.rainChance, rainMm: f.rainMm },
      theme: acts.length ? acts.slice(0, 2).join(" and ") : "Free exploring",
      funMinutes: items.filter((i) => FUN_KINDS.includes(i.kind)).reduce((s, i) => s + toMin(i.end) - toMin(i.start), 0),
      affectedCount: items.filter((i) => i.affected).length,
      adjustedCount: items.filter((i) => i.adjusted).length,
      items,
    });
  }

  const scheduled = new Set(rows.map((r) => r.place_id).filter(Boolean));
  const chosenIds = new Set(chosen.map((p) => p.id));
  const activities = db.prepare("SELECT * FROM places WHERE destination_id = ? AND type = 'activity' ORDER BY id")
    .all(row.destination_id).map(toPlace).map((p) => ({ ...p, inTrip: chosenIds.has(p.id) }));

  return {
    trip: { id: row.id, title: row.title, startDate: row.start_date, endDate: addDays(row.start_date, pkg.days - 1), days: pkg.days,
            members: row.members, budget: row.budget },
    destination: { id: destination.id, name: destination.name, slug: destination.slug, region: destination.region, lat: destination.lat, lng: destination.lng },
    pace,
    canEdit: role === "owner",
    days,
    activities,                                    // every activity of the destination (for swapping)
    unscheduled: chosen.filter((p) => p.type === "activity" && !scheduled.has(p.id)),
    cost: { total: quote.total, budget: row.budget, remaining: row.budget - quote.total },
  };
}

// ---------- database actions used by several handlers ----------
const getItem = (tripId, itemId) =>
  /^\d+$/.test(String(itemId)) ? db.prepare("SELECT * FROM itinerary_items WHERE id = ? AND trip_id = ?").get(Number(itemId), tripId) : null;

// After an item stops using a place, drop that place from the trip's choices (unless another item still uses it)
function releasePlace(tripId, placeId) {
  if (!placeId) return;
  const stillUsed = db.prepare("SELECT 1 FROM itinerary_items WHERE trip_id = ? AND place_id = ?").get(tripId, placeId);
  if (!stillUsed) db.prepare("DELETE FROM trip_choices WHERE trip_id = ? AND place_id = ?").run(tripId, placeId);
}

// Replace an activity item with another activity. Remembers the original the first time.
function swapActivity(item, place) {
  const remember = item.orig_title === null;
  db.prepare(
    `UPDATE itinerary_items SET title = ?, location = ?, setting = ?, place_id = ?,
       orig_title = ?, orig_location = ?, orig_setting = ?, orig_kind = ?, orig_place_id = ? WHERE id = ?`
  ).run(
    place.name, place.location, place.setting ?? "outdoor", place.id,
    remember ? item.title : item.orig_title,
    remember ? item.location : item.orig_location,
    remember ? item.setting : item.orig_setting,
    remember ? item.kind : item.orig_kind,
    remember ? item.place_id : item.orig_place_id,
    item.id
  );
  db.prepare("INSERT OR IGNORE INTO trip_choices (trip_id, place_id) VALUES (?, ?)").run(item.trip_id, place.id);
  releasePlace(item.trip_id, item.place_id);
}

// Swap a generic outdoor item (night walk, sunset...) for its indoor version
function applyRainFiller(item) {
  const key = item.ref?.startsWith("filler:") ? item.ref.slice(7) : null;
  const alt = key && FILLERS[key]?.rain;
  if (!alt) return false;
  db.prepare(
    `UPDATE itinerary_items SET title = ?, location = ?, setting = ?, kind = ?,
       orig_title = ?, orig_location = ?, orig_setting = ?, orig_kind = ? WHERE id = ?`
  ).run(alt.title, alt.location, alt.setting, alt.kind, item.title, item.location, item.setting, item.kind, item.id);
  return true;
}

// Put an adjusted item back exactly as it was
function restoreOne(item) {
  if (item.orig_title === null) return false;
  if (item.place_id !== item.orig_place_id && item.orig_place_id) {
    const original = db.prepare("SELECT * FROM places WHERE id = ?").get(item.orig_place_id);
    if (original) db.prepare("INSERT OR IGNORE INTO trip_choices (trip_id, place_id) VALUES (?, ?)").run(item.trip_id, original.id);
  }
  db.prepare(
    `UPDATE itinerary_items SET title = ?, location = ?, setting = ?, kind = ?, place_id = ?,
       orig_title = NULL, orig_location = NULL, orig_setting = NULL, orig_kind = NULL, orig_place_id = NULL WHERE id = ?`
  ).run(item.orig_title, item.orig_location, item.orig_setting, item.orig_kind, item.orig_place_id ?? item.place_id, item.id);
  if (item.place_id !== item.orig_place_id) releasePlace(item.trip_id, item.place_id);
  return true;
}

const transaction = (fn) => {
  db.exec("BEGIN");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
};

const parseDay = (req, pkg) => {
  const d = /^\d+$/.test(req.params.day) ? Number(req.params.day) : 0;
  return d >= 1 && d <= pkg.days ? d : null;
};

const reply = (res, ctx, message) => res.json({ ...(message && { message }), itinerary: itineraryResponse(ctx.row, ctx.role, ctx.pkg) });

// ---------- route handlers ----------

// GET /api/trips/:id/itinerary  (creates the plan the first time)
export function getItinerary(req, res, next) {
  try {
    const ctx = access(req, res, false);
    if (!ctx) return;
    ensureItinerary(ctx.row, ctx.pkg);
    reply(res, ctx);
  } catch (err) { next(err); }
}

// PUT /api/trips/:id/itinerary/pace   { pace: "relaxed" | "max" }
export function setPace(req, res, next) {
  try {
    const ctx = access(req, res, true);
    if (!ctx) return;
    if (!["relaxed", "max"].includes(req.body.pace)) return res.status(400).json({ message: "Pace must be relaxed or max." });
    buildAndStore(ctx.row, ctx.pkg, req.body.pace);
    reply(res, ctx, req.body.pace === "max" ? "Showing the full plan with bonus fun slots." : "Showing a relaxed plan.");
  } catch (err) { next(err); }
}

// PUT /api/trips/:id/itinerary/days/:day   { weather: "sunny" | "cloudy" | "rain" }
export function setWeather(req, res, next) {
  try {
    const ctx = access(req, res, true);
    if (!ctx) return;
    const day = parseDay(req, ctx.pkg);
    if (!day) return res.status(404).json({ message: "Day not found." });
    if (!WEATHER.includes(req.body.weather)) return res.status(400).json({ message: "Weather must be sunny, cloudy or rain." });
    ensureItinerary(ctx.row, ctx.pkg);
    db.prepare(
      "INSERT INTO itinerary_days (trip_id, day, weather) VALUES (?, ?, ?) ON CONFLICT(trip_id, day) DO UPDATE SET weather = excluded.weather"
    ).run(ctx.row.id, day, req.body.weather);
    reply(res, ctx);
  } catch (err) { next(err); }
}

// Switches a day's outdoor plans to indoor ones (used by the Adjust button and by the forecast). -> { total, switched, stuck }
function adjustDayCore(ctx, day) {
  const todo = db.prepare("SELECT * FROM itinerary_items WHERE trip_id = ? AND day = ? AND setting = 'outdoor' AND orig_title IS NULL ORDER BY position")
    .all(ctx.row.id, day);
  const inTrip = new Set(chosenPlaces(ctx.row.id).map((p) => p.id));
  // indoor activities not yet in the trip, cheapest first
  const candidates = db.prepare("SELECT * FROM places WHERE destination_id = ? AND type = 'activity' AND setting = 'indoor' ORDER BY price, id")
    .all(ctx.row.destination_id).map(toPlace).filter((p) => !inTrip.has(p.id));

  let switched = 0;
  const stuck = [];
  transaction(() => {
    for (const item of todo) {
      if (item.kind === "activity" && item.place_id) {
        const next = candidates.shift();
        if (next) { swapActivity(item, next); switched++; } else stuck.push(item.title);
      } else if (applyRainFiller(item)) {
        switched++;
      } else {
        stuck.push(item.title);
      }
    }
  });
  return { total: todo.length, switched, stuck };
}

// Puts every adjusted plan of a day back as it was. -> how many were restored
function restoreDayCore(ctx, day) {
  const adjusted = db.prepare("SELECT * FROM itinerary_items WHERE trip_id = ? AND day = ? AND orig_title IS NOT NULL").all(ctx.row.id, day);
  transaction(() => adjusted.forEach(restoreOne));
  return adjusted.length;
}

// POST /api/trips/:id/itinerary/days/:day/adjust  -> replace outdoor plans with indoor ones (rain days)
export function adjustDay(req, res, next) {
  try {
    const ctx = access(req, res, true);
    if (!ctx) return;
    const day = parseDay(req, ctx.pkg);
    if (!day) return res.status(404).json({ message: "Day not found." });
    ensureItinerary(ctx.row, ctx.pkg);
    if (weatherOf(ctx.row.id, day) !== "rain") {
      return res.status(400).json({ message: "Set this day's weather to Rain first." });
    }

    const { total, switched, stuck } = adjustDayCore(ctx, day);
    let message = total === 0 ? "Nothing to change: this day has no outdoor plans left."
      : `${switched} plan${switched === 1 ? "" : "s"} switched to indoor options.`;
    if (stuck.length) message += ` No indoor option was left for: ${stuck.join(", ")}.`;
    reply(res, ctx, message);
  } catch (err) { next(err); }
}

// POST /api/trips/:id/itinerary/days/:day/restore  -> undo every adjustment on a day
export function restoreDay(req, res, next) {
  try {
    const ctx = access(req, res, true);
    if (!ctx) return;
    const day = parseDay(req, ctx.pkg);
    if (!day) return res.status(404).json({ message: "Day not found." });
    ensureItinerary(ctx.row, ctx.pkg);
    const n = restoreDayCore(ctx, day);
    reply(res, ctx, n ? `Restored ${n} original plan${n === 1 ? "" : "s"}.` : "Nothing to restore.");
  } catch (err) { next(err); }
}

// ---------- live weather forecast (Open-Meteo, no key) ----------
const destinationOf = (row) => db.prepare("SELECT id, name, lat, lng FROM destinations WHERE id = ?").get(row.destination_id);
const tripDates = (row, pkg) => Array.from({ length: pkg.days }, (_, i) => addDays(row.start_date, i));
const dayWord = (days) => `Day${days.length === 1 ? "" : "s"} ${days.join(", ")}`;
const sendWeatherError = (err, res, next) =>
  err instanceof WeatherError ? res.status(err.status).json({ message: err.message, code: err.code }) : next(err);

// GET /api/trips/:id/itinerary/forecast  -> what the forecast says for each day of the trip (any member; changes nothing)
export async function getForecast(req, res, next) {
  try {
    const ctx = access(req, res, false);
    if (!ctx) return;
    ensureItinerary(ctx.row, ctx.pkg);
    const result = await forecastFor(destinationOf(ctx.row));
    const plan = matchTripDays(tripDates(ctx.row, ctx.pkg), result.days);
    res.json({
      source: "Open-Meteo", attribution: ATTRIBUTION, attributionUrl: ATTRIBUTION_URL,
      fetchedAt: result.fetchedAt, stale: result.stale,
      days: plan.map((p, i) => ({
        day: i + 1, date: p.date, status: p.status, opensOn: p.opensOn ?? null,
        current: weatherOf(ctx.row.id, i + 1),                 // what the itinerary uses now
        suggested: p.forecast?.weather ?? null,                // what the forecast says
        forecast: p.forecast && { text: p.forecast.text, tempMax: p.forecast.tempMax, tempMin: p.forecast.tempMin, rainChance: p.forecast.rainChance, rainMm: p.forecast.rainMm },
      })),
    });
  } catch (err) { sendWeatherError(err, res, next); }
}

// POST /api/trips/:id/itinerary/forecast/apply   { adjust?: boolean }  (owner)
// Sets every day's weather from the forecast. With adjust (the default) it also switches outdoor plans to indoor ones on
// rainy days, and puts earlier indoor changes back on days that are now dry.
export async function applyForecast(req, res, next) {
  try {
    const ctx = access(req, res, true);
    if (!ctx) return;
    const adjust = req.body.adjust === undefined ? true : req.body.adjust;
    if (typeof adjust !== "boolean") return res.status(400).json({ message: "adjust must be true or false." });
    ensureItinerary(ctx.row, ctx.pkg);

    const result = await forecastFor(destinationOf(ctx.row), { maxAgeHours: 1 });
    const plan = matchTripDays(tripDates(ctx.row, ctx.pkg), result.days);
    const available = plan.map((p, i) => ({ ...p, day: i + 1 })).filter((p) => p.status === "available");

    const save = db.prepare("INSERT INTO itinerary_days (trip_id, day, weather) VALUES (?, ?, ?) ON CONFLICT(trip_id, day) DO UPDATE SET weather = excluded.weather");
    transaction(() => available.forEach((p) => save.run(ctx.row.id, p.day, p.forecast.weather)));

    const rainy = [], dry = [];
    for (const p of available) {
      const f = p.forecast;
      if (f.weather === "rain") {
        let text = `Day ${p.day}: ${f.text.toLowerCase()}${f.rainChance != null ? ` (${f.rainChance}% chance)` : ""}`;
        if (adjust) {
          const r = adjustDayCore(ctx, p.day);
          text += r.total === 0 ? ", no outdoor plans to change" : `, ${r.switched} plan${r.switched === 1 ? "" : "s"} switched to indoor options`;
          if (r.stuck.length) text += ` (no indoor option left for ${r.stuck.join(", ")})`;
        } else text += ", outdoor plans left as they are";
        rainy.push(text);
      } else {
        const restored = adjust ? restoreDayCore(ctx, p.day) : 0;
        dry.push(restored ? `Day ${p.day}: ${f.text.toLowerCase()}, so ${restored} earlier indoor change${restored === 1 ? " was" : "s were"} undone` : p.day);
      }
    }
    const dryDays = dry.filter((d) => typeof d === "number");
    const parts = [`Forecast applied (${ATTRIBUTION}).`];
    if (rainy.length) parts.push(`${rainy.join(". ")}.`);
    if (dryDays.length) parts.push(`${dayWord(dryDays)}: no rain expected.`);
    dry.filter((d) => typeof d === "string").forEach((d) => parts.push(`${d}.`));
    const far = plan.map((p, i) => ({ ...p, day: i + 1 })).filter((p) => p.status === "too_far");
    if (far.length) parts.push(`${dayWord(far.map((p) => p.day))} ${far.length === 1 ? "is" : "are"} too far ahead for a forecast (it opens on ${far[0].opensOn}).`);
    const past = plan.filter((p) => p.status === "past");
    if (past.length) parts.push(`${past.length} day${past.length === 1 ? " has" : "s have"} already passed and ${past.length === 1 ? "was" : "were"} left alone.`);
    if (!available.length) parts[0] = "No forecast is available for these dates yet.";
    if (result.stale) parts.push("The weather service could not be reached, so the last saved forecast was used.");
    reply(res, ctx, parts.join(" "));
  } catch (err) { sendWeatherError(err, res, next); }
}

// POST /api/trips/:id/itinerary/items/:itemId/swap   { placeId }
export function swapItem(req, res, next) {
  try {
    const ctx = access(req, res, true);
    if (!ctx) return;
    ensureItinerary(ctx.row, ctx.pkg);
    const item = getItem(ctx.row.id, req.params.itemId);
    if (!item) return res.status(404).json({ message: "Plan item not found." });
    if (item.kind !== "activity" || !item.place_id) return res.status(400).json({ message: "Only activities can be swapped." });

    const raw = req.body.placeId;
    const placeId = Number.isInteger(raw) ? raw : typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : null;
    const place = placeId ? db.prepare("SELECT * FROM places WHERE id = ?").get(placeId) : null;
    if (!place || place.type !== "activity" || place.destination_id !== ctx.row.destination_id) {
      return res.status(400).json({ message: "Choose an activity from this destination." });
    }
    if (db.prepare("SELECT 1 FROM trip_choices WHERE trip_id = ? AND place_id = ?").get(ctx.row.id, place.id)) {
      return res.status(400).json({ message: "That activity is already in your trip." });
    }

    transaction(() => swapActivity(item, toPlace(place)));
    reply(res, ctx, `Swapped to ${place.name}.`);
  } catch (err) { next(err); }
}

// POST /api/trips/:id/itinerary/items/:itemId/restore
export function restoreItem(req, res, next) {
  try {
    const ctx = access(req, res, true);
    if (!ctx) return;
    ensureItinerary(ctx.row, ctx.pkg);
    const item = getItem(ctx.row.id, req.params.itemId);
    if (!item) return res.status(404).json({ message: "Plan item not found." });
    if (item.orig_title === null) return res.status(400).json({ message: "This plan has not been changed." });
    transaction(() => restoreOne(item));
    reply(res, ctx, "Original plan restored.");
  } catch (err) { next(err); }
}
