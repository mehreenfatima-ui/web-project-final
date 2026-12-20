import { db } from "../db/database.js";
import { accessTrip } from "../utils/tripAccess.js";
import { chosenPlaces, selectionOf } from "../utils/tripData.js";
import { calcQuote } from "../utils/pricing.js";
import { isValidDate, todayISO } from "../utils/dates.js";
import { buildSummary, splitEqual, CATEGORIES } from "../utils/expenses.js";

const MAX_AMOUNT = 10_000_000;
const MAX_EXPENSES = 500;

// Everything the expense page shows for one trip
function buildExpenses(tripId, userId) {
  const row = db.prepare("SELECT * FROM trips WHERE id = ?").get(tripId);
  const role = db.prepare("SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?").get(tripId, userId).role;
  const pkg = db.prepare("SELECT days, meals_per_day FROM packages WHERE id = ?").get(row.package_id);
  const chosen = chosenPlaces(tripId);
  const packageTotal = calcQuote({ days: pkg.days, mealsPerDay: pkg.meals_per_day }, chosen, selectionOf(chosen), row.members).total;

  const members = db.prepare(
    `SELECT u.id, u.name FROM trip_members tm JOIN users u ON u.id = tm.user_id
     WHERE tm.trip_id = ? ORDER BY (tm.role = 'owner') DESC, tm.joined_at, u.id`
  ).all(tripId);

  const rows = db.prepare(
    `SELECT e.*, p.name AS paid_name, a.name AS added_name FROM expenses e
     JOIN users p ON p.id = e.paid_by JOIN users a ON a.id = e.added_by
     WHERE e.trip_id = ? ORDER BY e.spent_on DESC, e.id DESC`
  ).all(tripId);

  const summary = buildSummary({
    members, travellers: row.members, packageTotal, packageOffset: tripId,
    expenses: rows.map((e) => ({ id: e.id, amount: e.amount, paidBy: e.paid_by, category: e.category })),
  });

  const n = summary.travellers;
  const expenses = rows.map((e) => ({
    id: e.id, subject: e.subject, category: e.category, amount: e.amount, spentOn: e.spent_on,
    paidBy: { id: e.paid_by, name: e.paid_name }, addedBy: { id: e.added_by, name: e.added_name },
    perPerson: Math.round(e.amount / n), exactSplit: e.amount % n === 0,
    canDelete: role === "owner" || e.added_by === userId,
  }));

  return {
    trip: { id: row.id, title: row.title, travellers: row.members, budget: row.budget },
    members,
    expenses,
    summary: { ...summary, budget: row.budget, remaining: row.budget - summary.grandTotal, over: summary.grandTotal > row.budget },
  };
}

const reply = (res, ctx, userId, message, status = 200) =>
  res.status(status).json({ ...(message && { message }), ...buildExpenses(ctx.row.id, userId) });

const pkr = (n) => `PKR ${n.toLocaleString("en-US")}`;

// GET /api/trips/:id/expenses
export function getExpenses(req, res, next) {
  try {
    const ctx = accessTrip(req, res);
    if (ctx) reply(res, ctx, req.user.id);
  } catch (err) { next(err); }
}

// POST /api/trips/:id/expenses   { subject, amount, category?, paidBy?, spentOn? }
export function addExpense(req, res, next) {
  try {
    const ctx = accessTrip(req, res);
    if (!ctx) return;
    const { subject, amount, category, paidBy, spentOn } = req.body;

    if (typeof subject !== "string" || subject.trim().length < 2 || subject.trim().length > 80) {
      return res.status(400).json({ message: "Please enter a subject of 2 to 80 characters, for example Medicine." });
    }
    const amt = typeof amount === "number" || (typeof amount === "string" && amount.trim() !== "") ? Number(amount) : NaN;
    if (!Number.isInteger(amt) || amt < 1 || amt > MAX_AMOUNT) {
      return res.status(400).json({ message: "Amount must be a whole number of PKR from 1 to 10,000,000." });
    }
    if (category !== undefined && !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: "Please choose a category from the list." });
    }
    if (spentOn !== undefined && !isValidDate(spentOn)) {
      return res.status(400).json({ message: "Please choose a valid date." });
    }

    let payer = req.user.id;
    if (paidBy !== undefined && paidBy !== null && paidBy !== "") {
      const id = Number.isInteger(paidBy) ? paidBy : typeof paidBy === "string" && /^\d+$/.test(paidBy) ? Number(paidBy) : null;
      if (!id || !db.prepare("SELECT 1 FROM trip_members WHERE trip_id = ? AND user_id = ?").get(ctx.row.id, id)) {
        return res.status(400).json({ message: "The person who paid must be a member of this trip." });
      }
      payer = id;
    }
    if (db.prepare("SELECT COUNT(*) AS n FROM expenses WHERE trip_id = ?").get(ctx.row.id).n >= MAX_EXPENSES) {
      return res.status(400).json({ message: "This trip has reached the limit of 500 expenses." });
    }

    db.prepare(
      "INSERT INTO expenses (trip_id, subject, category, amount, paid_by, added_by, spent_on) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(ctx.row.id, subject.trim(), category ?? "other", amt, payer, req.user.id, spentOn ?? todayISO());

    const n = Math.max(ctx.row.members, 1);
    const each = Math.round(amt / n);
    reply(res, ctx, req.user.id,
      `Added ${subject.trim()}: ${pkr(amt)}. That is ${amt % n === 0 ? "" : "about "}${pkr(each)} for each of ${n} traveller${n === 1 ? "" : "s"}.`, 201);
  } catch (err) { next(err); }
}

// DELETE /api/trips/:id/expenses/:expenseId   (whoever added it, or the trip owner)
export function deleteExpense(req, res, next) {
  try {
    const ctx = accessTrip(req, res);
    if (!ctx) return;
    const id = /^\d+$/.test(req.params.expenseId) ? Number(req.params.expenseId) : null;
    const e = id ? db.prepare("SELECT * FROM expenses WHERE id = ? AND trip_id = ?").get(id, ctx.row.id) : null;
    if (!e) return res.status(404).json({ message: "Expense not found." });
    if (ctx.role !== "owner" && e.added_by !== req.user.id) {
      return res.status(403).json({ message: "Only the person who added this expense, or the trip owner, can delete it." });
    }
    db.prepare("DELETE FROM expenses WHERE id = ?").run(id);
    reply(res, ctx, req.user.id, `Deleted ${e.subject}.`);
  } catch (err) { next(err); }
}
