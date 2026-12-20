import { db } from "../db/database.js";
import { transaction } from "../db/transaction.js";
import { toDestination, toPackage } from "../db/mappers.js";
import { calcQuote, itemCost } from "../utils/pricing.js";
import { addDays } from "../utils/dates.js";
import { tallyWinners, activitySlots } from "../utils/voting.js";
import { fitToBudget } from "../utils/budgetFit.js";
import { readSelection, parseId } from "../utils/selection.js";
import { accessTrip } from "../utils/tripAccess.js";
import { destinationPlaces, chosenPlaces, selectionOf, writeChoices } from "../utils/tripData.js";

const MAX_BUDGET = 10_000_000;
const CATEGORIES = [
  { key: "hotel", label: "Hotels", multi: false, help: "Pick one hotel. Each member has one vote; click again to take it back." },
  { key: "restaurant", label: "Restaurants", multi: false, help: "Pick one restaurant for lunch and dinner. Breakfast is at the hotel." },
  { key: "transport", label: "Transport", multi: false, help: "Pick one vehicle for the whole group." },
  { key: "activity", label: "Activities", multi: true, help: "Vote for every activity you would like, indoor or outdoor. The most-voted ones make the plan." },
];

// ---------- reading votes ----------
// Only votes of people who are (still) on the trip count
function voteRows(tripId) {
  return db.prepare(
    `SELECT v.place_id, v.user_id, u.name FROM votes v
     JOIN trip_members tm ON tm.trip_id = v.trip_id AND tm.user_id = v.user_id
     JOIN users u ON u.id = v.user_id WHERE v.trip_id = ?`
  ).all(tripId);
}
function countsOf(rows) {
  const m = new Map();
  rows.forEach((r) => m.set(r.place_id, (m.get(r.place_id) ?? 0) + 1));
  return m;
}

// ---------- the voting screen's data ----------
function buildVoting(tripId, userId) {
  const row = db.prepare("SELECT * FROM trips WHERE id = ?").get(tripId);
  const role = db.prepare("SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?").get(tripId, userId).role;
  const pkg = toPackage(db.prepare("SELECT * FROM packages WHERE id = ?").get(row.package_id));
  const destination = toDestination(db.prepare("SELECT * FROM destinations WHERE id = ?").get(row.destination_id));
  const places = destinationPlaces(row.destination_id);

  const rows = voteRows(tripId);
  const counts = countsOf(rows);
  const current = selectionOf(chosenPlaces(tripId));
  const slots = activitySlots(pkg.days);
  const leaders = tallyWinners({ places, counts, slots, current });

  const members = db.prepare(
    `SELECT u.id, u.name, tm.role, EXISTS (SELECT 1 FROM ballots b WHERE b.trip_id = tm.trip_id AND b.user_id = tm.user_id) AS submitted
     FROM trip_members tm JOIN users u ON u.id = tm.user_id WHERE tm.trip_id = ?
     ORDER BY (tm.role = 'owner') DESC, tm.joined_at, u.id`
  ).all(tripId).map((m) => ({
    id: m.id, name: m.name, role: m.role, submitted: Boolean(m.submitted),
    votedCategories: CATEGORIES.filter((c) => rows.some((r) => r.user_id === m.id && places.find((p) => p.id === r.place_id)?.type === c.key)).length,
  }));
  const submitted = members.filter((m) => m.submitted).length;

  const mine = new Set(rows.filter((r) => r.user_id === userId).map((r) => r.place_id));
  const categories = CATEGORIES.map((c) => ({
    ...c,
    options: places.filter((p) => p.type === c.key).map((p) => ({
      ...p,
      votes: counts.get(p.id) ?? 0,
      voters: rows.filter((r) => r.place_id === p.id).map((r) => r.name),
      mine: mine.has(p.id),
      tripCost: itemCost(pkg, row.members, p), // what this option adds to the trip total
    })),
  }));

  const price = (sel) => calcQuote(pkg, places, sel, row.members).total;
  const total = price(current);
  const leadersTotal = price(leaders);
  const applied = db.prepare("SELECT applied_at, applied_by FROM vote_results WHERE trip_id = ?").get(tripId);

  return {
    trip: { id: row.id, title: row.title, startDate: row.start_date, endDate: addDays(row.start_date, pkg.days - 1),
            days: pkg.days, members: row.members, budget: row.budget, packageTitle: pkg.title },
    destination: { id: destination.id, name: destination.name, region: destination.region },
    canEdit: role === "owner",
    capacity: { joined: members.length, max: row.members },
    members,
    progress: { submitted, total: members.length, complete: members.length > 0 && submitted === members.length },
    me: {
      id: userId,
      submitted: members.find((m) => m.id === userId).submitted,
      missing: CATEGORIES.filter((c) => !places.some((p) => p.type === c.key && mine.has(p.id))).map((c) => c.label),
    },
    applied: applied ? { at: applied.applied_at, by: applied.applied_by } : null,
    categories,
    slots,
    current,
    leaders,
    cost: { total, budget: row.budget, remaining: row.budget - total, over: total > row.budget,
            suggestedBudget: total > row.budget ? Math.ceil(total / 1000) * 1000 : row.budget },
    leadersCost: { total: leadersTotal, remaining: row.budget - leadersTotal, over: leadersTotal > row.budget },
  };
}

const reply = (res, ctx, userId, message, status = 200) =>
  res.status(status).json({ ...(message && { message }), voting: buildVoting(ctx.row.id, userId) });

// Turns the votes into the trip's package (also removes the old itinerary so it is rebuilt)
function applyResults(row, pkg, by) {
  const places = destinationPlaces(row.destination_id);
  const winners = tallyWinners({
    places, counts: countsOf(voteRows(row.id)), slots: activitySlots(pkg.days), current: selectionOf(chosenPlaces(row.id)),
  });
  const ids = [winners.hotel, winners.restaurant, winners.transport, ...winners.activities].filter(Boolean);
  transaction(() => {
    writeChoices(row.id, ids);
    db.prepare(
      `INSERT INTO vote_results (trip_id, applied_by) VALUES (?, ?)
       ON CONFLICT(trip_id) DO UPDATE SET applied_at = datetime('now'), applied_by = excluded.applied_by`
    ).run(row.id, by);
  });
  return winners;
}

// ---------- route handlers ----------

// GET /api/trips/:id/voting
export function getVoting(req, res, next) {
  try {
    const ctx = accessTrip(req, res);
    if (ctx) reply(res, ctx, req.user.id);
  } catch (err) { next(err); }
}

// POST /api/trips/:id/votes   { placeId }  -> adds or removes MY vote for that option
export function castVote(req, res, next) {
  try {
    const ctx = accessTrip(req, res);
    if (!ctx) return;
    const pid = parseId(req.body.placeId);
    const place = pid.ok && pid.value ? db.prepare("SELECT * FROM places WHERE id = ? AND destination_id = ?").get(pid.value, ctx.row.destination_id) : null;
    if (!place) return res.status(400).json({ message: "Choose an option from this destination." });

    if (db.prepare("SELECT 1 FROM ballots WHERE trip_id = ? AND user_id = ?").get(ctx.row.id, req.user.id)) {
      return res.status(409).json({ message: "You already submitted your votes. Press Edit my votes to change them." });
    }

    const had = db.prepare("SELECT 1 FROM votes WHERE trip_id = ? AND user_id = ? AND place_id = ?").get(ctx.row.id, req.user.id, place.id);
    transaction(() => {
      if (had) {
        db.prepare("DELETE FROM votes WHERE trip_id = ? AND user_id = ? AND place_id = ?").run(ctx.row.id, req.user.id, place.id);
        return;
      }
      if (place.type !== "activity") { // one vote per member for hotel, restaurant and transport
        db.prepare("DELETE FROM votes WHERE trip_id = ? AND user_id = ? AND place_id IN (SELECT id FROM places WHERE type = ?)")
          .run(ctx.row.id, req.user.id, place.type);
      }
      db.prepare("INSERT INTO votes (trip_id, user_id, place_id) VALUES (?, ?, ?)").run(ctx.row.id, req.user.id, place.id);
    });
    reply(res, ctx, req.user.id);
  } catch (err) { next(err); }
}

// POST /api/trips/:id/votes/submit  -> I am done. When the LAST member submits, the package is updated.
export function submitBallot(req, res, next) {
  try {
    const ctx = accessTrip(req, res);
    if (!ctx) return;
    const { row, pkg } = ctx;

    if (db.prepare("SELECT 1 FROM ballots WHERE trip_id = ? AND user_id = ?").get(row.id, req.user.id)) {
      return reply(res, ctx, req.user.id, "You already submitted your votes.");
    }
    const voted = (type) => db.prepare(
      `SELECT 1 FROM votes v JOIN places p ON p.id = v.place_id WHERE v.trip_id = ? AND v.user_id = ? AND p.type = ? LIMIT 1`
    ).get(row.id, req.user.id, type);
    const missing = CATEGORIES.filter((c) => !voted(c.key)).map((c) => c.label);
    if (missing.length) return res.status(400).json({ message: `Please vote in: ${missing.join(", ")}.` });

    db.prepare("INSERT OR IGNORE INTO ballots (trip_id, user_id) VALUES (?, ?)").run(row.id, req.user.id);

    const total = db.prepare("SELECT COUNT(*) AS n FROM trip_members WHERE trip_id = ?").get(row.id).n;
    const done = db.prepare("SELECT COUNT(*) AS n FROM ballots b JOIN trip_members tm ON tm.trip_id = b.trip_id AND tm.user_id = b.user_id WHERE b.trip_id = ?").get(row.id).n;
    if (done === total) {
      applyResults(row, pkg, "everyone");
      return reply(res, ctx, req.user.id, "Everyone has voted. The package was updated from the group's votes.");
    }
    reply(res, ctx, req.user.id, `Your votes are in. Waiting for ${total - done} more member${total - done === 1 ? "" : "s"}.`);
  } catch (err) { next(err); }
}

// POST /api/trips/:id/votes/reopen  -> let me change my votes again
export function reopenBallot(req, res, next) {
  try {
    const ctx = accessTrip(req, res);
    if (!ctx) return;
    db.prepare("DELETE FROM ballots WHERE trip_id = ? AND user_id = ?").run(ctx.row.id, req.user.id);
    reply(res, ctx, req.user.id, "You can change your votes now. Submit again when you are done.");
  } catch (err) { next(err); }
}

// POST /api/trips/:id/votes/apply   (owner) -> use the votes so far, without waiting for everyone
export function applyVotes(req, res, next) {
  try {
    const ctx = accessTrip(req, res, { ownerOnly: true, ownerMessage: "Only the trip owner can apply the votes early." });
    if (!ctx) return;
    if (voteRows(ctx.row.id).length === 0) return res.status(400).json({ message: "Nobody has voted yet." });
    applyResults(ctx.row, ctx.pkg, "owner");
    reply(res, ctx, req.user.id, "The package was updated from the votes so far.");
  } catch (err) { next(err); }
}

// GET /api/trips/:id/budget/fit  -> a cheaper package that keeps as many votes as possible
export function getFit(req, res, next) {
  try {
    const ctx = accessTrip(req, res);
    if (!ctx) return;
    const { row, pkg } = ctx;
    const places = destinationPlaces(row.destination_id);
    const selection = selectionOf(chosenPlaces(row.id));
    const total = calcQuote(pkg, places, selection, row.members).total;
    if (total <= row.budget) return res.json({ over: false, total, budget: row.budget });

    const fit = fitToBudget({ pkg, members: row.members, budget: row.budget, places, selection, counts: countsOf(voteRows(row.id)) });
    res.json({ over: true, total, budget: row.budget, shortfall: total - row.budget,
               suggestedBudget: Math.ceil(total / 1000) * 1000, fit });
  } catch (err) { next(err); }
}

// PUT /api/trips/:id/budget   { budget }   (owner)
export function setBudget(req, res, next) {
  try {
    const ctx = accessTrip(req, res, { ownerOnly: true, ownerMessage: "Only the trip owner can change the balance." });
    if (!ctx) return;
    const budget = Number(req.body.budget);
    if (!Number.isInteger(budget) || budget < 0 || budget > MAX_BUDGET) {
      return res.status(400).json({ message: "Balance must be a whole number of PKR between 0 and 10,000,000." });
    }
    db.prepare("UPDATE trips SET budget = ?, updated_at = datetime('now') WHERE id = ?").run(budget, ctx.row.id);
    reply(res, ctx, req.user.id, `Balance updated to PKR ${budget.toLocaleString("en-US")}.`);
  } catch (err) { next(err); }
}

// PUT /api/trips/:id/choices   { hotel, restaurant, transport, activities }   (owner) -> swap the package by hand
export function setChoices(req, res, next) {
  try {
    const ctx = accessTrip(req, res, { ownerOnly: true, ownerMessage: "Only the trip owner can change the package." });
    if (!ctx) return;
    const sel = readSelection(req.body, destinationPlaces(ctx.row.destination_id));
    if (sel.error) return res.status(400).json({ message: sel.error });
    transaction(() => writeChoices(ctx.row.id, sel.placeIds));
    reply(res, ctx, req.user.id, "Package updated.");
  } catch (err) { next(err); }
}
