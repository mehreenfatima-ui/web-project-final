// Equal splitting of money in whole rupees.  Everything here adds up EXACTLY:
// the shares of an amount always sum to that amount, so nobody gains or loses a rupee.

export const CATEGORIES = ["medical", "food", "souvenirs", "transport", "tickets", "other"];

// Splits `amount` between n people. If it does not divide evenly, a few people pay 1 rupee more;
// `offset` rotates who they are so it is not always the same person.
export function splitEqual(amount, n, offset = 0) {
  const base = Math.floor(amount / n);
  const extra = amount % n;
  return Array.from({ length: n }, (_, i) => base + ((((i - offset) % n) + n) % n < extra ? 1 : 0));
}

// Who should pay whom so that everyone is even.  rows: [{ name, net }]  (net > 0 is owed money)
export function settle(rows) {
  const debtors = rows.filter((r) => r.net < 0).map((r) => ({ name: r.name, left: -r.net })).sort((a, b) => b.left - a.left);
  const creditors = rows.filter((r) => r.net > 0).map((r) => ({ name: r.name, left: r.net })).sort((a, b) => b.left - a.left);
  const out = [];
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].left, creditors[j].left);
    out.push({ from: debtors[i].name, to: creditors[j].name, amount: pay });
    debtors[i].left -= pay;
    creditors[j].left -= pay;
    if (debtors[i].left === 0) i++;
    if (creditors[j].left === 0) j++;
  }
  return out;
}

// members: people who joined the trip [{ id, name }] (owner first)
// travellers: how many people are travelling (the trip's member count) - everything is divided by this
// expenses: [{ id, amount, paidBy }]
export function buildSummary({ members, travellers, packageTotal, packageOffset = 0, expenses }) {
  const k = members.length;
  const n = Math.max(travellers, k, 1);

  const packageShares = splitEqual(packageTotal, n, packageOffset);
  const extraShares = new Array(n).fill(0);
  const paid = new Array(k).fill(0);
  const byCategory = {};
  let extrasTotal = 0;

  for (const e of expenses) {
    splitEqual(e.amount, n, e.id).forEach((v, i) => { extraShares[i] += v; });
    const idx = members.findIndex((m) => m.id === e.paidBy);
    if (idx >= 0) paid[idx] += e.amount;
    extrasTotal += e.amount;
    byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
  }

  const people = members.map((m, i) => ({
    id: m.id, name: m.name, joined: true, count: 1,
    packageShare: packageShares[i], extrasShare: extraShares[i], total: packageShares[i] + extraShares[i],
    paid: paid[i], net: paid[i] - extraShares[i],
  }));
  if (n > k) { // travellers who have no account on the trip yet: their share is still counted
    const sum = (arr) => arr.slice(k).reduce((a, b) => a + b, 0);
    people.push({
      id: null, name: `Not joined yet (${n - k})`, joined: false, count: n - k,
      packageShare: sum(packageShares), extrasShare: sum(extraShares), total: sum(packageShares) + sum(extraShares),
      paid: 0, net: -sum(extraShares),
    });
  }

  const grandTotal = packageTotal + extrasTotal;
  return {
    travellers: n,
    joined: k,
    package: { total: packageTotal, perPerson: Math.round(packageTotal / n) },
    extras: { total: extrasTotal, count: expenses.length, perPerson: Math.round(extrasTotal / n), byCategory },
    grandTotal,
    averagePerPerson: Math.round(grandTotal / n),
    people,
    settlements: settle(people), // about the extras only; the package is paid when booking
  };
}
