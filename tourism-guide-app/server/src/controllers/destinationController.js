import { db } from "../db/database.js";
import { toDestination, toPlace, toPackage } from "../db/mappers.js";
import { startingPrice } from "../utils/pricing.js";

const escapeLike = (s) => s.replace(/[\\%_]/g, "\\$&");
const marks = (list) => list.map(() => "?").join(",");

// Adds each destination's packages (with the "from" price for 2 people)
export function withPackages(destinations, full = false) {
  if (!destinations.length) return [];
  const ids = destinations.map((d) => d.id);
  const packages = db.prepare(`SELECT * FROM packages WHERE destination_id IN (${marks(ids)}) ORDER BY days`).all(...ids).map(toPackage);
  const places = db.prepare(`SELECT * FROM places WHERE destination_id IN (${marks(ids)})`).all(...ids).map(toPlace);

  return destinations.map((d) => {
    const dPlaces = places.filter((p) => p.destinationId === d.id);
    const pkgs = packages
      .filter((p) => p.destinationId === d.id)
      .map((p) => ({
        id: p.id, title: p.title, days: p.days, startingPrice: startingPrice(p, dPlaces),
        ...(full && { description: p.description, itinerary: p.itinerary }),
      }));
    return { ...d, packages: pkgs };
  });
}

// GET /api/destinations?q=hunza&tag=Lakes
export function listDestinations(req, res, next) {
  try {
    const { q, tag } = req.query;
    const where = [];
    const params = [];

    // Query values must be plain strings. Values go in as parameters, never inside the SQL text.
    if (typeof q === "string" && q.trim()) {
      const like = `%${escapeLike(q.trim().slice(0, 60))}%`;
      where.push("(name LIKE ? ESCAPE '\\' OR region LIKE ? ESCAPE '\\')");
      params.push(like, like);
    }

    let found = db
      .prepare(`SELECT * FROM destinations ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY name`)
      .all(...params)
      .map(toDestination);
    if (typeof tag === "string" && tag.trim()) found = found.filter((d) => d.tags.includes(tag.trim()));

    res.json({ destinations: withPackages(found) });
  } catch (err) {
    next(err);
  }
}

// GET /api/destinations/:slug  -> destination + packages + places grouped by type
export function getDestination(req, res, next) {
  try {
    const row = db.prepare("SELECT * FROM destinations WHERE slug = ?").get(req.params.slug.toLowerCase());
    if (!row) return res.status(404).json({ message: "Destination not found." });

    const [destination] = withPackages([toDestination(row)], true);
    const places = { hotel: [], restaurant: [], transport: [], activity: [] };
    db.prepare("SELECT * FROM places WHERE destination_id = ? ORDER BY price").all(row.id)
      .map(toPlace)
      .forEach((p) => places[p.type].push(p));

    res.json({ destination, places });
  } catch (err) {
    next(err);
  }
}
