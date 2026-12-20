import { db } from "../db/database.js";
import { toDestination, toPlace, toPackage } from "../db/mappers.js";
import { calcQuote, defaultSelection } from "../utils/pricing.js";

// Returns { pkg, destination, places } or null when the id is not a valid, existing package
function loadPackage(id) {
  if (!/^\d+$/.test(String(id))) return null;
  const row = db.prepare("SELECT * FROM packages WHERE id = ?").get(Number(id));
  if (!row) return null;
  const destination = toDestination(db.prepare("SELECT * FROM destinations WHERE id = ?").get(row.destination_id));
  const places = db.prepare("SELECT * FROM places WHERE destination_id = ? ORDER BY price").all(row.destination_id).map(toPlace);
  return { pkg: toPackage(row), destination, places };
}

// GET /api/packages/:id -> package, its destination, places by type, default choices
export function getPackage(req, res, next) {
  try {
    const found = loadPackage(req.params.id);
    if (!found) return res.status(404).json({ message: "Package not found." });

    const grouped = { hotel: [], restaurant: [], transport: [], activity: [] };
    found.places.forEach((p) => grouped[p.type].push(p));

    res.json({
      package: { ...found.pkg, destination: found.destination },
      places: grouped,
      defaults: defaultSelection(found.places),
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/packages/:id/quote  body: { members, hotel, restaurant, transport, activities: [] }
export function quote(req, res, next) {
  try {
    const found = loadPackage(req.params.id);
    if (!found) return res.status(404).json({ message: "Package not found." });

    const { members, hotel, restaurant, transport, activities } = req.body;
    const m = Number(members);
    if (!Number.isInteger(m) || m < 1 || m > 20) {
      return res.status(400).json({ message: "Members must be a whole number from 1 to 20." });
    }
    const isId = (v) => v === undefined || v === null || Number.isInteger(v) || (typeof v === "string" && /^\d+$/.test(v));
    const list = activities === undefined ? [] : activities;
    if (![hotel, restaurant, transport].every(isId) || !Array.isArray(list) || list.length > 50 || !list.every(isId)) {
      return res.status(400).json({ message: "Invalid selection." });
    }

    res.json(calcQuote(found.pkg, found.places, { hotel, restaurant, transport, activities: list }, m));
  } catch (err) {
    next(err);
  }
}
