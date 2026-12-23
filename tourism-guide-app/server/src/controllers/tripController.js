import { db } from "../db/database.js";
import { toDestination, toPlace, toPackage } from "../db/mappers.js";
import { calcQuote } from "../utils/pricing.js";
import { isValidDate, todayISO, addDays } from "../utils/dates.js";
import { parseId, readSelection } from "../utils/selection.js";

const MAX_BUDGET = 10_000_000;

// ---------- small helpers ----------
const roleOf = (tripId, userId) =>
  db.prepare("SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?").get(tripId, userId)?.role ?? null;

const chosenPlaces = (tripId) =>
  db.prepare("SELECT p.* FROM trip_choices tc JOIN places p ON p.id = tc.place_id WHERE tc.trip_id = ? ORDER BY p.price")
    .all(tripId).map(toPlace);

const selectionOf = (places) => ({
  hotel: places.find((p) => p.type === "hotel")?.id ?? null,
  restaurant: places.find((p) => p.type === "restaurant")?.id ?? null,
  transport: places.find((p) => p.type === "transport")?.id ?? null,
  activities: places.filter((p) => p.type === "activity").map((p) => p.id),
});

// Checks everything the traveller sent and returns clean values, or an error message
function readTripInput(body, pkgRow, destPlaces, existingDate = null) {
  if (body.title !== undefined && typeof body.title !== "string") return { error: "Invalid trip name." };
  const title = body.title?.trim() ? body.title.trim().slice(0, 80) : pkgRow.title;

  if (!isValidDate(body.startDate)) return { error: "Please choose a valid start date." };
  if (body.startDate !== existingDate && body.startDate < todayISO()) {
    return { error: "The start date cannot be in the past." };
  }

  const members = body.members === undefined ? 2 : Number(body.members);
  if (!Number.isInteger(members) || members < 1 || members > 20) {
    return { error: "Members must be a whole number from 1 to 20." };
  }
  const budget = body.budget === undefined ? 40000 : Number(body.budget);
  if (!Number.isInteger(budget) || budget < 0 || budget > MAX_BUDGET) {
    return { error: "Balance must be a whole number of PKR between 0 and 10,000,000." };
  }

  const sel = readSelection(body, destPlaces);
  if (sel.error) return { error: sel.error };

  return { value: { title, startDate: body.startDate, members, budget, placeIds: sel.placeIds } };
}

function writeChoices(tripId, placeIds) {
  db.prepare("DELETE FROM trip_choices WHERE trip_id = ?").run(tripId);
  const add = db.prepare("INSERT INTO trip_choices (trip_id, place_id) VALUES (?, ?)");
  placeIds.forEach((id) => add.run(tripId, id));
}

const placesOfDestination = (destinationId) =>
  db.prepare("SELECT * FROM places WHERE destination_id = ?").all(destinationId).map(toPlace);

// ---------- response builders ----------
function tripSummary(row, role) {
  const pkg = toPackage(db.prepare("SELECT * FROM packages WHERE id = ?").get(row.package_id));
  const destination = toDestination(db.prepare("SELECT * FROM destinations WHERE id = ?").get(row.destination_id));
  const chosen = chosenPlaces(row.id);
  const quote = calcQuote(pkg, chosen, selectionOf(chosen), row.members);
  return {
    id: row.id,
    title: row.title,
    startDate: row.start_date,
    endDate: addDays(row.start_date, pkg.days - 1),
    days: pkg.days,
    members: row.members,
    budget: row.budget,
    role,
    isOwner: role === "owner",
    destination: { id: destination.id, name: destination.name, slug: destination.slug, region: destination.region,
                   image: destination.image, imageQuery: destination.imageQuery, lat: destination.lat, lng: destination.lng },
    total: quote.total,
    remaining: row.budget - quote.total,
    createdAt: row.created_at,
  };
}

function tripDetail(tripId, userId) {
  const row = db.prepare("SELECT * FROM trips WHERE id = ?").get(tripId);
  const role = row ? roleOf(tripId, userId) : null;
  if (!role) return null; // not found, or you are not part of this trip

  const pkg = toPackage(db.prepare("SELECT * FROM packages WHERE id = ?").get(row.package_id));
  const chosen = chosenPlaces(tripId);
  const selection = selectionOf(chosen);
  const quote = calcQuote(pkg, chosen, selection, row.members);
  const teamMembers = db.prepare(
    `SELECT u.id, u.name, tm.role FROM trip_members tm JOIN users u ON u.id = tm.user_id
     WHERE tm.trip_id = ? ORDER BY (tm.role = 'owner') DESC, tm.joined_at`
  ).all(tripId);

  return {
    trip: tripSummary(row, role),
    package: { id: pkg.id, title: pkg.title, description: pkg.description, days: pkg.days, itinerary: pkg.itinerary },
    choices: {
      hotel: chosen.find((p) => p.type === "hotel") ?? null,
      restaurant: chosen.find((p) => p.type === "restaurant") ?? null,
      transport: chosen.find((p) => p.type === "transport") ?? null,
      activities: chosen.filter((p) => p.type === "activity"),
    },
    selection,
    quote,
    teamMembers,
  };
}

// ---------- route handlers (all need a logged-in user) ----------

// POST /api/trips
export function createTrip(req, res, next) {
  try {
    const pr = parseId(req.body.packageId);
    const pkgRow = pr.ok && pr.value ? db.prepare("SELECT * FROM packages WHERE id = ?").get(pr.value) : null;
    if (!pkgRow) return res.status(400).json({ message: "Package not found." });

    const parsed = readTripInput(req.body, pkgRow, placesOfDestination(pkgRow.destination_id));
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const v = parsed.value;

    db.exec("BEGIN");
    let tripId;
    try {
      tripId = Number(
        db.prepare(
          `INSERT INTO trips (owner_id, package_id, destination_id, title, start_date, members, budget)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(req.user.id, pkgRow.id, pkgRow.destination_id, v.title, v.startDate, v.members, v.budget).lastInsertRowid
      );
      db.prepare("INSERT INTO trip_members (trip_id, user_id, role) VALUES (?, ?, 'owner')").run(tripId, req.user.id);
      writeChoices(tripId, v.placeIds);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    res.status(201).json(tripDetail(tripId, req.user.id));
  } catch (err) {
    next(err);
  }
}

// GET /api/trips  -> every trip you belong to
export function listTrips(req, res, next) {
  try {
    const rows = db.prepare(
      `SELECT t.*, tm.role AS my_role FROM trips t
       JOIN trip_members tm ON tm.trip_id = t.id AND tm.user_id = ?
       ORDER BY t.start_date ASC, t.id DESC`
    ).all(req.user.id);
    res.json({ trips: rows.map((r) => tripSummary(r, r.my_role)) });
  } catch (err) {
    next(err);
  }
}

// GET /api/trips/:id
export function getTrip(req, res, next) {
  try {
    const detail = /^\d+$/.test(req.params.id) ? tripDetail(Number(req.params.id), req.user.id) : null;
    if (!detail) return res.status(404).json({ message: "Trip not found." });
    res.json(detail);
  } catch (err) {
    next(err);
  }
}

// PUT /api/trips/:id  (owner only)
export function updateTrip(req, res, next) {
  try {
    const id = /^\d+$/.test(req.params.id) ? Number(req.params.id) : null;
    const row = id ? db.prepare("SELECT * FROM trips WHERE id = ?").get(id) : null;
    const role = row ? roleOf(id, req.user.id) : null;
    if (!role) return res.status(404).json({ message: "Trip not found." });
    if (role !== "owner") return res.status(403).json({ message: "Only the trip owner can change this trip." });

    const pkgRow = db.prepare("SELECT * FROM packages WHERE id = ?").get(row.package_id);
    const parsed = readTripInput(req.body, pkgRow, placesOfDestination(row.destination_id), row.start_date);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const v = parsed.value;

    const joined = db.prepare("SELECT COUNT(*) AS n FROM trip_members WHERE trip_id = ?").get(id).n;
    if (v.members < joined) {
      return res.status(400).json({ message: `${joined} people have joined this trip, so the number of members cannot be below ${joined}.` });
    }

    db.exec("BEGIN");
    try {
      db.prepare(
        `UPDATE trips SET title = ?, start_date = ?, members = ?, budget = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(v.title, v.startDate, v.members, v.budget, id);
      writeChoices(id, v.placeIds);
      db.prepare("DELETE FROM itinerary_items WHERE trip_id = ?").run(id); // plan is rebuilt from the new choices
      db.prepare("DELETE FROM itineraries WHERE trip_id = ?").run(id);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    res.json(tripDetail(id, req.user.id));
  } catch (err) {
    next(err);
  }
}

// DELETE /api/trips/:id  (owner only)
export function deleteTrip(req, res, next) {
  try {
    const id = /^\d+$/.test(req.params.id) ? Number(req.params.id) : null;
    const row = id ? db.prepare("SELECT id FROM trips WHERE id = ?").get(id) : null;
    const role = row ? roleOf(id, req.user.id) : null;
    if (!role) return res.status(404).json({ message: "Trip not found." });
    if (role !== "owner") return res.status(403).json({ message: "Only the trip owner can delete this trip." });

    db.prepare("DELETE FROM trips WHERE id = ?").run(id); // members and choices are removed automatically
    res.json({ message: "Trip deleted." });
  } catch (err) {
    next(err);
  }
}
