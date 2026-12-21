import { db } from "../db/database.js";
import { toDestination, toPlace, toPackage } from "../db/mappers.js";
import { calcQuote } from "../utils/pricing.js";
import { addDays } from "../utils/dates.js";
import { generateItems, FILLERS, toMin } from "../utils/itinerary.js";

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
    `SELECT i.*, p.price AS place_price FROM itinerary_items i LEFT JOIN places p ON p.id = i.place_id
     WHERE i.trip_id = ? ORDER BY i.day, i.position`
  ).all(row.id);

  const days = [];
  for (let d = 1; d <= pkg.days; d++) {
    const weather = weatherOf(row.id, d);
    const items = rows.filter((r) => r.day === d).map((r) => ({
      id: r.id, start: r.start_time, end: r.end_time, kind: r.kind, title: r.title, location: r.location,
      setting: r.setting, placeId: r.place_id, placePrice: r.place_price ?? null, bonus: Boolean(r.bonus),
      adjusted: r.orig_title !== null,
      originalTitle: r.orig_title,
      affected: weather === "rain" && r.setting === "outdoor",
    }));
    const acts = items.filter((i) => i.kind === "activity").map((i) => i.title);
    days.push({
      day: d,
      date: addDays(row.start_date, d - 1),
      weather,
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
    destination: { id: destination.id, name: destination.name, region: destination.region },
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

    let message = todo.length === 0 ? "Nothing to change: this day has no outdoor plans left."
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
    const adjusted = db.prepare("SELECT * FROM itinerary_items WHERE trip_id = ? AND day = ? AND orig_title IS NOT NULL").all(ctx.row.id, day);
    transaction(() => adjusted.forEach(restoreOne));
    reply(res, ctx, adjusted.length ? `Restored ${adjusted.length} original plan${adjusted.length === 1 ? "" : "s"}.` : "Nothing to restore.");
  } catch (err) { next(err); }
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
