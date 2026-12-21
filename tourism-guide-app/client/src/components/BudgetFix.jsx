import { useEffect, useState } from "react";
import { api } from "../services/api.js";

const pkr = (n) => `PKR ${Math.round(n).toLocaleString()}`;
const singular = { hotel: "Hotel", restaurant: "Restaurant", transport: "Transport", activity: "Activity" };

// Shown when the package costs more than the group balance. Three ways out:
// raise the balance, let the system fit the package, or swap options by hand.
export default function BudgetFix({ voting, tripId, token, onUpdate }) {
  const { cost, current, categories, canEdit } = voting;
  const [newBudget, setNewBudget] = useState(cost.suggestedBudget);
  const [fit, setFit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [addId, setAddId] = useState("");

  // a proposal is only valid for the package it was made for
  useEffect(() => { setFit(null); setNewBudget(cost.suggestedBudget); }, [cost.total, cost.budget, cost.suggestedBudget]);

  const call = async (path, method, body) => {
    setBusy(true); setError("");
    try {
      const res = await api(`/trips/${tripId}${path}`, { method, body, token });
      if (res.voting) onUpdate(res.voting, res.message);
      return res;
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const showFit = async () => {
    setBusy(true); setError("");
    try { setFit(await api(`/trips/${tripId}/budget/fit`, { token })); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const options = (type) => categories.find((c) => c.key === type).options;
  const optionOf = (type) => options(type).find((o) => o.id === current[type]);
  const putChoices = (selection) => call("/choices", "PUT", selection);
  const effect = (delta) => (delta === 0 ? "same cost" : delta < 0 ? `saves ${pkr(-delta)}` : `costs ${pkr(delta)} more`);
  const notInTrip = options("activity").filter((o) => !current.activities.includes(o.id));

  return (
    <section className="card border-2 border-red-300 flex flex-col gap-5" aria-labelledby="budget-heading">
      <div>
        <h2 id="budget-heading" className="text-xl font-semibold text-red-800">Over budget by {pkr(cost.total - cost.budget)}</h2>
        <p className="text-sm text-gray-700 mt-1">
          The package costs {pkr(cost.total)} but the group balance is {pkr(cost.budget)}. Choose how to fix it.
        </p>
      </div>
      {error && <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-2 text-sm">{error}</p>}

      {/* Option 1 */}
      <div className="flex flex-col gap-2">
        <h3 className="font-semibold">Option 1: increase the balance</h3>
        {canEdit ? (
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="new-budget" className="text-sm font-medium">New balance (PKR)</label>
              <input id="new-budget" type="number" min="0" step="1000" className="input w-48" value={newBudget} onChange={(e) => setNewBudget(e.target.value)} />
            </div>
            <button className="btn" disabled={busy} onClick={() => call("/budget", "PUT", { budget: Math.round(Number(newBudget)) })}>Set balance</button>
          </div>
        ) : (
          <p className="text-sm text-gray-700">Ask the trip owner to raise the balance to at least {pkr(cost.suggestedBudget)}.</p>
        )}
      </div>

      {/* Option 2 */}
      <div className="flex flex-col gap-3">
        <h3 className="font-semibold">Option 2: fit the package to the balance</h3>
        <p className="text-sm text-gray-700">The system gives up the least popular choices first and keeps what the group voted for.</p>
        {!fit && <button className="btn-outline self-start" disabled={busy} onClick={showFit}>Suggest a cheaper package</button>}
        {fit && fit.over && fit.fit.feasible && (
          <div className="bg-green-50 border border-green-300 rounded-lg p-3 flex flex-col gap-2">
            <p className="text-sm font-medium">New total {pkr(fit.fit.total)}, which leaves {pkr(cost.budget - fit.fit.total)} to spare.</p>
            <ul className="text-sm flex flex-col gap-2">
              {fit.fit.changes.map((c, i) => (
                <li key={i} className="bg-white rounded-lg border border-green-200 p-2">
                  <strong>{singular[c.category]}:</strong>{" "}
                  {c.action === "swap" && <>{c.from?.name ?? "none"} &rarr; {c.to?.name ?? "none"}</>}
                  {c.action === "remove" && <>remove {c.from.name}</>}
                  {c.action === "add" && <>add {c.to.name} (cheaper replacement)</>}
                  <span className="block text-xs text-gray-600">
                    {c.saving >= 0 ? `Saves ${pkr(c.saving)}` : `Costs ${pkr(-c.saving)}`}
                    {c.votesLost > 0 ? `, ${c.votesLost} vote${c.votesLost === 1 ? "" : "s"} given up` : c.votesLost < 0 ? ", gains votes" : ", no votes given up"}
                  </span>
                </li>
              ))}
            </ul>
            {canEdit ? (
              <div className="flex flex-wrap gap-2">
                <button className="btn" disabled={busy} onClick={() => putChoices(fit.fit.selection)}>Apply these changes</button>
                <button className="btn-outline" disabled={busy} onClick={() => setFit(null)}>Dismiss</button>
              </div>
            ) : <p className="text-xs text-gray-600">Only the trip owner can apply these changes.</p>}
          </div>
        )}
        {fit && fit.over && !fit.fit.feasible && (
          <p role="alert" className="bg-amber-50 border border-amber-300 text-amber-900 rounded-lg p-3 text-sm">
            Even the cheapest choices cost {pkr(fit.fit.total)}, which is more than {pkr(cost.budget)}.
            Increase the balance to at least {pkr(Math.ceil(fit.fit.total / 1000) * 1000)} (Option 1).
          </p>
        )}
      </div>

      {/* Option 3 */}
      <div className="flex flex-col gap-3">
        <h3 className="font-semibold">Option 3: swap options yourself</h3>
        {!canEdit ? (
          <p className="text-sm text-gray-700">The trip owner can swap options here.</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              {["hotel", "restaurant", "transport"].map((type) => {
                const cur = optionOf(type);
                return (
                  <div key={type}>
                    <label htmlFor={`swap-${type}`} className="text-sm font-medium">{singular[type]}</label>
                    <select
                      id={`swap-${type}`} className="input" disabled={busy} value={current[type] ?? ""}
                      onChange={(e) => putChoices({ ...current, [type]: Number(e.target.value) })}
                    >
                      {!cur && <option value="">None</option>}
                      {options(type).map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} ({o.votes} vote{o.votes === 1 ? "" : "s"}, {o.id === current[type] ? "current" : effect(o.tripCost - (cur?.tripCost ?? 0))})
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium">Activities in the package</p>
              {current.activities.length === 0 && <p className="text-sm text-gray-500">No activities.</p>}
              <ul className="flex flex-col gap-2">
                {current.activities.map((id) => {
                  const o = options("activity").find((x) => x.id === id);
                  return (
                    <li key={id} className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 rounded-lg p-2 text-sm">
                      <span>{o.name} <span className="text-gray-500">({o.votes} vote{o.votes === 1 ? "" : "s"}, {effect(-o.tripCost)})</span></span>
                      <button className="btn-outline text-sm" disabled={busy}
                        onClick={() => putChoices({ ...current, activities: current.activities.filter((x) => x !== id) })}>Remove</button>
                    </li>
                  );
                })}
              </ul>
              {notInTrip.length > 0 && (
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label htmlFor="add-activity" className="text-sm font-medium">Add or swap in an activity</label>
                    <select id="add-activity" className="input" value={addId} onChange={(e) => setAddId(e.target.value)}>
                      <option value="">Choose...</option>
                      {notInTrip.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.setting}, costs {pkr(o.tripCost)})</option>)}
                    </select>
                  </div>
                  <button className="btn-outline" disabled={busy || !addId}
                    onClick={() => { putChoices({ ...current, activities: [...current.activities, Number(addId)] }); setAddId(""); }}>Add</button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
