import crypto from "node:crypto";
import { db } from "../db/database.js";
import { transaction } from "../db/transaction.js";
import { accessTrip } from "../utils/tripAccess.js";
import { addDays } from "../utils/dates.js";

const newCode = () => crypto.randomBytes(6).toString("base64url"); // 8 random characters

const activeInvite = (tripId) =>
  db.prepare("SELECT code, created_at FROM trip_invites WHERE trip_id = ? AND revoked = 0 ORDER BY created_at DESC, rowid DESC LIMIT 1").get(tripId);
const joinedCount = (tripId) => db.prepare("SELECT COUNT(*) AS n FROM trip_members WHERE trip_id = ?").get(tripId).n;

// GET /api/trips/:id/invite   (owner)  -> the current invite code, or null
export function getInvite(req, res, next) {
  try {
    const ctx = accessTrip(req, res, { ownerOnly: true, ownerMessage: "Only the trip owner can see the invite link." });
    if (!ctx) return;
    res.json({ code: activeInvite(ctx.row.id)?.code ?? null, joined: joinedCount(ctx.row.id), max: ctx.row.members });
  } catch (err) { next(err); }
}

// POST /api/trips/:id/invite   (owner)  -> a new code; the old one stops working
export function createInvite(req, res, next) {
  try {
    const ctx = accessTrip(req, res, { ownerOnly: true, ownerMessage: "Only the trip owner can create an invite link." });
    if (!ctx) return;
    const code = newCode();
    transaction(() => {
      db.prepare("UPDATE trip_invites SET revoked = 1 WHERE trip_id = ?").run(ctx.row.id);
      db.prepare("INSERT INTO trip_invites (code, trip_id, created_by) VALUES (?, ?, ?)").run(code, ctx.row.id, req.user.id);
    });
    res.status(201).json({ code, joined: joinedCount(ctx.row.id), max: ctx.row.members });
  } catch (err) { next(err); }
}

// Finds the trip an invite code belongs to (null when the code is wrong or replaced)
function findInvite(code) {
  if (typeof code !== "string" || !/^[A-Za-z0-9_-]{8}$/.test(code)) return null;
  const inv = db.prepare("SELECT * FROM trip_invites WHERE code = ? AND revoked = 0").get(code);
  if (!inv) return null;
  const row = db.prepare("SELECT * FROM trips WHERE id = ?").get(inv.trip_id);
  return row ? { inv, row } : null;
}

// GET /api/invites/:code  -> what the join page shows
export function previewInvite(req, res, next) {
  try {
    const found = findInvite(req.params.code);
    if (!found) return res.status(404).json({ message: "This invite link is not valid any more." });
    const { row } = found;
    const days = db.prepare("SELECT days FROM packages WHERE id = ?").get(row.package_id).days;
    const joined = joinedCount(row.id);
    res.json({
      trip: {
        title: row.title,
        destination: db.prepare("SELECT name FROM destinations WHERE id = ?").get(row.destination_id).name,
        startDate: row.start_date,
        endDate: addDays(row.start_date, days - 1),
        days,
        owner: db.prepare("SELECT name FROM users WHERE id = ?").get(row.owner_id).name,
        joined,
        max: row.members,
      },
      alreadyMember: Boolean(db.prepare("SELECT 1 FROM trip_members WHERE trip_id = ? AND user_id = ?").get(row.id, req.user.id)),
      full: joined >= row.members,
    });
  } catch (err) { next(err); }
}

// POST /api/invites/:code/join
export function joinTrip(req, res, next) {
  try {
    const found = findInvite(req.params.code);
    if (!found) return res.status(404).json({ message: "This invite link is not valid any more." });
    const { row } = found;

    if (db.prepare("SELECT 1 FROM trip_members WHERE trip_id = ? AND user_id = ?").get(row.id, req.user.id)) {
      return res.json({ tripId: row.id, message: "You are already on this trip." });
    }
    const joined = joinedCount(row.id);
    if (joined >= row.members) {
      return res.status(409).json({
        message: `This trip is full: all ${row.members} travellers have joined. Ask the trip owner to raise the number of members.`,
      });
    }
    db.prepare("INSERT INTO trip_members (trip_id, user_id, role) VALUES (?, ?, 'member')").run(row.id, req.user.id);
    res.status(201).json({ tripId: row.id, message: "You joined the trip." });
  } catch (err) { next(err); }
}
