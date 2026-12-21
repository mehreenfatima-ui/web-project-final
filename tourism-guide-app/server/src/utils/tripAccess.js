import { db } from "../db/database.js";
import { toPackage } from "../db/mappers.js";

// Finds the trip in req.params.id and checks the logged-in user may use it.
// Sends the error reply itself and returns null when not allowed.
export function accessTrip(req, res, { ownerOnly = false, ownerMessage = "Only the trip owner can do this." } = {}) {
  const id = /^\d+$/.test(req.params.id) ? Number(req.params.id) : null;
  const row = id ? db.prepare("SELECT * FROM trips WHERE id = ?").get(id) : null;
  const role = row ? db.prepare("SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?").get(id, req.user.id)?.role : null;
  if (!role) { res.status(404).json({ message: "Trip not found." }); return null; }
  if (ownerOnly && role !== "owner") { res.status(403).json({ message: ownerMessage }); return null; }
  const pkg = toPackage(db.prepare("SELECT * FROM packages WHERE id = ?").get(row.package_id));
  return { row, role, pkg };
}
