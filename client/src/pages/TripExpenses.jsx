import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { formatDate, todayISO } from "../utils/dates.js";

const pkr = (n) => `PKR ${Math.round(n).toLocaleString()}`;
const CATS = [["medical", "Medical"], ["food", "Food"], ["souvenirs", "Souvenirs"], ["transport", "Transport"], ["tickets", "Tickets"], ["other", "Other"]];
const catLabel = Object.fromEntries(CATS);

export default function TripExpenses() {
  const { tripId } = useParams();
  const { token, user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const [form, setForm] = useState({ subject: "", amount: "", category: "medical", paidBy: "", spentOn: todayISO() });
  const busyRef = useRef(false);

  // Load, then refresh every 8 seconds so friends' expenses show up
  useEffect(() => {
    let active = true;
    const load = (silent) =>
      api(`/trips/${tripId}/expenses`, { token })
        .then((d) => active && setData(d))
        .catch((err) => { if (active && !silent) setError(err.message); });
    load(false);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && !busyRef.current) load(true);
    }, 8000);
    return () => { active = false; clearInterval(timer); };
  }, [tripId, token]);

  const run = async (path, method, body) => {
    busyRef.current = true; setBusy(true); setActionError(""); setMessage("");
    try {
      const res = await api(`/trips/${tripId}${path}`, { method, body, token });
      setData(res);
      if (res.message) setMessage(res.message);
      return true;
    } catch (err) {
      setActionError(err.message);
      return false;
    } finally {
      busyRef.current = false; setBusy(false);
    }
  };

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const add = async (e) => {
    e.preventDefault();
    setMessage("");
    if (form.subject.trim().length < 2) { setActionError("Enter a subject, for example Medicine."); return; }
    const amount = Number(form.amount);
    if (!Number.isInteger(amount) || amount < 1) { setActionError("Enter the amount as a whole number of PKR."); return; }
    const ok = await run("/expenses", "POST", {
      subject: form.subject.trim(), amount, category: form.category,
      paidBy: Number(form.paidBy || user.id), spentOn: form.spentOn || todayISO(),
    });
    if (ok) setForm((f) => ({ ...f, subject: "", amount: "" }));
  };

  if (error) {
    return (
      <div className="flex flex-col gap-3 items-start">
        <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{error}</p>
        <Link to="/trips" className="btn-outline">Back to My Trips</Link>
      </div>
    );
  }
  if (!data) return <p className="text-gray-500">Loading...</p>;

  const { trip, members, expenses, summary: s } = data;
  const notJoined = s.travellers - s.joined;

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <Link to={`/trips/${trip.id}`} className="text-sm text-brand underline self-start">&larr; Back to trip</Link>

      <div>
        <h1 className="text-3xl font-bold">Shared expenses: {trip.title}</h1>
        <p className="text-gray-600 mt-1">
          Everything is divided equally between {s.travellers} traveller{s.travellers === 1 ? "" : "s"}: the package first, then any extra costs you add.
        </p>
      </div>

      <div aria-live="polite" className="flex flex-col gap-2">
        {message && <p className="bg-green-50 border border-green-300 text-green-900 rounded-lg p-3 text-sm">{message}</p>}
        {actionError && <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{actionError}</p>}
      </div>

      {notJoined > 0 && (
        <p className="text-sm bg-amber-50 border border-amber-300 text-amber-900 rounded-lg p-3">
          {notJoined} of {s.travellers} travellers have not joined yet. Their share is counted too.
          <Link to={`/trips/${trip.id}/voting`} className="underline ml-1">Invite them</Link>
        </p>
      )}

      {/* the three numbers */}
      <section className="grid gap-4 sm:grid-cols-3" aria-label="Cost summary">
        <div className="card flex flex-col gap-1">
          <h2 className="text-sm font-medium text-gray-600">Package (divided equally)</h2>
          <p className="text-2xl font-bold">{pkr(s.package.total)}</p>
          <p className="text-sm text-gray-600">About {pkr(s.package.perPerson)} each</p>
        </div>
        <div className="card flex flex-col gap-1">
          <h2 className="text-sm font-medium text-gray-600">Extra expenses ({s.extras.count})</h2>
          <p className="text-2xl font-bold">{pkr(s.extras.total)}</p>
          <p className="text-sm text-gray-600">About {pkr(s.extras.perPerson)} each</p>
        </div>
        <div className="card flex flex-col gap-1">
          <h2 className="text-sm font-medium text-gray-600">Total cost</h2>
          <p className="text-2xl font-bold">{pkr(s.grandTotal)}</p>
          <p className={`text-sm ${s.over ? "text-red-700 font-semibold" : "text-gray-600"}`}>
            {s.over ? `Over the balance by ${pkr(-s.remaining)}` : `${pkr(s.remaining)} left of ${pkr(s.budget)}`}
          </p>
        </div>
      </section>

      {/* add an expense */}
      <section className="card flex flex-col gap-4" aria-labelledby="add-heading">
        <h2 id="add-heading" className="text-lg font-semibold">Add an expense</h2>
        <form onSubmit={add} noValidate className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="subject" className="text-sm font-medium">Subject</label>
            <input id="subject" name="subject" className="input" maxLength={80} placeholder="For example: Medicine" value={form.subject} onChange={update} />
          </div>
          <div>
            <label htmlFor="amount" className="text-sm font-medium">Amount (PKR)</label>
            <input id="amount" name="amount" type="number" min="1" step="1" className="input" placeholder="1200" value={form.amount} onChange={update} />
          </div>
          <div>
            <label htmlFor="category" className="text-sm font-medium">Type</label>
            <select id="category" name="category" className="input" value={form.category} onChange={update}>
              {CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="paidBy" className="text-sm font-medium">Paid by</label>
            <select id="paidBy" name="paidBy" className="input" value={form.paidBy || user.id} onChange={update}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === user.id ? " (you)" : ""}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="spentOn" className="text-sm font-medium">Date</label>
            <input id="spentOn" name="spentOn" type="date" className="input" value={form.spentOn} onChange={update} />
          </div>
          <div className="flex items-end">
            <button className="btn w-full" type="submit" disabled={busy}>{busy ? "Adding..." : "Add expense"}</button>
          </div>
        </form>
        <p className="text-xs text-gray-500">
          The amount is added to the total and divided equally between all {s.travellers} travellers.
          Whoever pays up front gets their money back through "Who pays whom" below.
        </p>
      </section>

      {/* the list */}
      <section className="flex flex-col gap-3" aria-labelledby="list-heading">
        <h2 id="list-heading" className="text-lg font-semibold">Extra expenses</h2>
        {expenses.length === 0 && <p className="card text-sm text-gray-600">Nothing added yet. Add medicine, food, souvenirs or anything else the group shares.</p>}
        <ul className="flex flex-col gap-3">
          {expenses.map((e) => (
            <li key={e.id} className="card flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{e.subject}</h3>
                  <span className="text-xs bg-brand-light text-brand-dark rounded-full px-2 py-0.5">{catLabel[e.category]}</span>
                </div>
                <p className="text-sm text-gray-600">
                  {formatDate(e.spentOn)} · paid by {e.paidBy.name}
                  {e.addedBy.id !== e.paidBy.id && ` · added by ${e.addedBy.name}`}
                </p>
                <p className="text-sm text-gray-700">{e.exactSplit ? "" : "About "}{pkr(e.perPerson)} for each traveller</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <p className="text-lg font-bold">{pkr(e.amount)}</p>
                {e.canDelete && (confirmId === e.id ? (
                  <div className="flex gap-2" role="alert">
                    <button className="btn text-sm" disabled={busy} onClick={async () => { await run(`/expenses/${e.id}`, "DELETE"); setConfirmId(null); }}>Yes, delete</button>
                    <button className="btn-outline text-sm" onClick={() => setConfirmId(null)}>Cancel</button>
                  </div>
                ) : (
                  <button className="btn-outline text-sm" onClick={() => setConfirmId(e.id)} aria-label={`Delete ${e.subject}`}>Delete</button>
                ))}
              </div>
            </li>
          ))}
        </ul>
        {s.extras.count > 0 && (
          <p className="text-sm text-gray-600">
            By type: {CATS.filter(([v]) => s.extras.byCategory[v]).map(([v, l]) => `${l} ${pkr(s.extras.byCategory[v])}`).join(" · ")}
          </p>
        )}
      </section>

      {/* settle up */}
      <section className="card flex flex-col gap-3" aria-labelledby="settle-heading">
        <h2 id="settle-heading" className="text-lg font-semibold">Who pays whom</h2>
        <p className="text-sm text-gray-600">This settles the extra expenses between friends. The package is paid when you book.</p>
        {s.settlements.length === 0 ? (
          <p className="text-sm font-medium text-green-900">Everyone is even. Nobody owes anything.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {s.settlements.map((p, i) => (
              <li key={i} className="bg-gray-50 rounded-lg p-3 text-sm">
                <strong>{p.from}</strong> pays <strong>{p.to}</strong> <span className="font-semibold">{pkr(p.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* the final divided value */}
      <section className="card border-2 border-brand flex flex-col gap-4" aria-labelledby="final-heading">
        <h2 id="final-heading" className="text-xl font-semibold">Final share per person</h2>
        <p className="text-3xl font-bold text-brand-dark">
          {pkr(s.averagePerPerson)} <span className="text-base font-medium text-gray-600">each, about</span>
        </p>
        <p className="text-sm text-gray-600">
          Package {pkr(s.package.total)} + extras {pkr(s.extras.total)} = {pkr(s.grandTotal)}, divided equally between {s.travellers} traveller{s.travellers === 1 ? "" : "s"}.
          If it does not divide evenly, one or two people pay 1 rupee more so the total is exact.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <caption className="sr-only">What each person pays</caption>
            <thead>
              <tr className="border-b border-gray-200 text-gray-600">
                <th scope="col" className="py-2 pr-3">Person</th>
                <th scope="col" className="py-2 pr-3">Package share</th>
                <th scope="col" className="py-2 pr-3">Extras share</th>
                <th scope="col" className="py-2 pr-3">Total share</th>
                <th scope="col" className="py-2 pr-3">Paid for extras</th>
                <th scope="col" className="py-2">Balance (extras)</th>
              </tr>
            </thead>
            <tbody>
              {s.people.map((p) => (
                <tr key={p.name} className="border-b border-gray-100">
                  <th scope="row" className="py-2 pr-3 font-medium">{p.name}{p.id === user.id ? " (you)" : ""}</th>
                  <td className="py-2 pr-3 whitespace-nowrap">{pkr(p.packageShare)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">{pkr(p.extrasShare)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap font-bold">{pkr(p.total)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">{pkr(p.paid)}</td>
                  <td className="py-2 whitespace-nowrap">
                    {p.net > 0 ? <span className="text-green-800">gets back {pkr(p.net)}</span>
                      : p.net < 0 ? <span className="text-red-700">owes {pkr(-p.net)}</span> : "even"}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="py-2 pr-3">Everyone</th>
                <td className="py-2 pr-3 whitespace-nowrap">{pkr(s.package.total)}</td>
                <td className="py-2 pr-3 whitespace-nowrap">{pkr(s.extras.total)}</td>
                <td className="py-2 pr-3 whitespace-nowrap font-bold">{pkr(s.grandTotal)}</td>
                <td className="py-2 pr-3 whitespace-nowrap">{pkr(s.extras.total)}</td>
                <td className="py-2" />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
