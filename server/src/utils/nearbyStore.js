import { db } from "../db/database.js";
import { buildQuery, runQuery, parseElements, shared, OverpassError } from "./overpass.js";

const MAX_AGE_DAYS = 7; // hotels and sights change slowly
const ageDays = (fetchedAt, now) => (now - Date.parse(`${fetchedAt.replace(" ", "T")}Z`)) / 86_400_000;

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Marks places that are already in our own packages (same name), so they are not shown twice as "new".
function markKnown(places, destinationId) {
  const ours = db.prepare("SELECT name FROM places WHERE destination_id = ?").all(destinationId).map((r) => norm(r.name)).filter(Boolean);
  return places.map((p) => {
    const n = norm(p.name);
    return { ...p, known: n.length >= 4 && ours.some((o) => o === n || (n.length >= 6 && (o.includes(n) || n.includes(o)))) };
  });
}

// Places of one kind around a destination. Uses the saved copy when it is recent, otherwise asks OpenStreetMap and saves the answer.
// If OpenStreetMap cannot be reached, an older saved copy is used (stale: true).
export async function nearbyFor(destination, kind, radius, { now = Date.now(), fetchImpl, env } = {}) {
  const saved = db.prepare("SELECT data, fetched_at FROM nearby_cache WHERE destination_id = ? AND kind = ? AND radius = ?").get(destination.id, kind, radius);
  const done = (places, fetchedAt, stale) => ({ places: markKnown(places, destination.id), fetchedAt, stale });
  if (saved && ageDays(saved.fetched_at, now) < MAX_AGE_DAYS) return done(JSON.parse(saved.data), saved.fetched_at, false);

  try {
    const places = await shared(`${destination.id}:${kind}:${radius}`, async () => {
      const json = await runQuery(buildQuery(kind, destination.lat, destination.lng, radius), { fetchImpl, env });
      return parseElements(json, destination);
    });
    const stamp = new Date(now).toISOString().slice(0, 19).replace("T", " ");
    db.prepare(
      `INSERT INTO nearby_cache (destination_id, kind, radius, data, fetched_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(destination_id, kind, radius) DO UPDATE SET data = excluded.data, fetched_at = excluded.fetched_at`
    ).run(destination.id, kind, radius, JSON.stringify(places), stamp);
    return done(places, stamp, false);
  } catch (err) {
    if (saved && err instanceof OverpassError) return done(JSON.parse(saved.data), saved.fetched_at, true);
    throw err;
  }
}
