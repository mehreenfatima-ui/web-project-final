import { calcQuote, itemCost } from "./pricing.js";

// When a package costs more than the group's balance, finds a cheaper package that keeps as many
// of the group's votes as possible.  Each step makes the cheapest sacrifice in votes:
//   - a cheaper hotel / restaurant / transport, or
//   - a cheaper replacement activity, or dropping an activity.
// If a single step can close the gap, the one that loses the fewest votes (and saves no more than needed) wins.
export function fitToBudget({ pkg, members, budget, places, selection, counts }) {
  const byId = new Map(places.map((p) => [p.id, p]));
  const votes = (id) => counts.get(id) ?? 0;
  const cost = (sel) => calcQuote(pkg, places, sel, members).total;
  const price = (p) => itemCost(pkg, members, p);

  const sel = { ...selection, activities: [...selection.activities] };
  let total = cost(sel);

  for (let guard = 0; total > budget && guard < 80; guard++) {
    const shortfall = total - budget;
    const moves = [];

    for (const type of ["hotel", "restaurant", "transport"]) {
      const cur = sel[type] ? byId.get(sel[type]) : null;
      if (!cur) continue;
      for (const alt of places.filter((p) => p.type === type && price(p) < price(cur))) {
        moves.push({ saving: price(cur) - price(alt), votesLost: votes(cur.id) - votes(alt.id), apply: () => { sel[type] = alt.id; } });
      }
    }
    for (const id of sel.activities) {
      const cur = byId.get(id);
      moves.push({ saving: price(cur), votesLost: votes(id), apply: () => { sel.activities = sel.activities.filter((x) => x !== id); } });
      for (const alt of places.filter((p) => p.type === "activity" && !sel.activities.includes(p.id) && price(p) < price(cur))) {
        moves.push({ saving: price(cur) - price(alt), votesLost: votes(id) - votes(alt.id),
                     apply: () => { sel.activities = sel.activities.map((x) => (x === id ? alt.id : x)); } });
      }
    }

    if (!moves.length) break; // nothing cheaper is left
    const fixers = moves.filter((m) => m.saving >= shortfall);
    const pool = fixers.length ? fixers : moves;
    pool.sort(fixers.length
      ? (a, b) => a.votesLost - b.votesLost || a.saving - b.saving
      : (a, b) => a.votesLost / a.saving - b.votesLost / b.saving || b.saving - a.saving);
    pool[0].apply();
    total = cost(sel);
  }

  // Describe the net difference between what the group had and the cheaper package
  const slim = (p) => p && { id: p.id, name: p.name, type: p.type, price: p.price, setting: p.setting ?? null };
  const changes = [];
  for (const type of ["hotel", "restaurant", "transport"]) {
    if (sel[type] !== selection[type]) {
      const from = selection[type] ? byId.get(selection[type]) : null;
      const to = sel[type] ? byId.get(sel[type]) : null;
      changes.push({ category: type, action: "swap", from: slim(from), to: slim(to),
        saving: (from ? price(from) : 0) - (to ? price(to) : 0), votesLost: (from ? votes(from.id) : 0) - (to ? votes(to.id) : 0) });
    }
  }
  for (const id of selection.activities.filter((x) => !sel.activities.includes(x))) {
    const from = byId.get(id);
    changes.push({ category: "activity", action: "remove", from: slim(from), to: null, saving: price(from), votesLost: votes(id) });
  }
  for (const id of sel.activities.filter((x) => !selection.activities.includes(x))) {
    const to = byId.get(id);
    changes.push({ category: "activity", action: "add", from: null, to: slim(to), saving: -price(to), votesLost: -votes(id) });
  }

  return { feasible: total <= budget, total, shortfall: Math.max(0, total - budget), selection: sel, changes };
}
