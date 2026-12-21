import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import VoteCard from "../components/VoteCard.jsx";
import InvitePanel from "../components/InvitePanel.jsx";
import BudgetFix from "../components/BudgetFix.jsx";
import { api } from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { formatDate, formatDateTime } from "../utils/dates.js";

const pkr = (n) => `PKR ${Math.round(n).toLocaleString()}`;

export default function TripVoting() {
  const { tripId } = useParams();
  const { token } = useAuth();
  const [v, setV] = useState(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [catKey, setCatKey] = useState("hotel");
  const busyRef = useRef(false);

  // Load, then refresh every 6 seconds so you see friends' votes arrive
  useEffect(() => {
    let active = true;
    const load = (silent) =>
      api(`/trips/${tripId}/voting`, { token })
        .then((d) => active && setV(d.voting))
        .catch((err) => { if (active && !silent) setError(err.message); });
    load(false);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && !busyRef.current) load(true);
    }, 6000);
    return () => { active = false; clearInterval(timer); };
  }, [tripId, token]);

  const run = async (path, method = "POST", body) => {
    busyRef.current = true; setBusy(true); setActionError(""); setMessage("");
    try {
      const res = await api(`/trips/${tripId}${path}`, { method, body, token });
      setV(res.voting);
      if (res.message) setMessage(res.message);
    } catch (err) {
      setActionError(err.message);
    } finally {
      busyRef.current = false; setBusy(false);
    }
  };

  const onBudgetUpdate = (voting, msg) => { setV(voting); setMessage(msg || ""); setActionError(""); };

  if (error) {
    return (
      <div className="flex flex-col gap-3 items-start">
        <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{error}</p>
        <Link to="/trips" className="btn-outline">Back to My Trips</Link>
      </div>
    );
  }
  if (!v) return <p className="text-gray-500">Loading...</p>;

  const cat = v.categories.find((c) => c.key === catKey);
  const isLeader = (c, id) => (c.key === "activity" ? v.leaders.activities.includes(id) : v.leaders[c.key] === id);
  const nameOf = (id) => v.categories.flatMap((c) => c.options).find((o) => o.id === id)?.name;
  const waiting = v.progress.total - v.progress.submitted;
  const locked = v.me.submitted;

  return (
    <div className="flex flex-col gap-6">
      <Link to={`/trips/${v.trip.id}`} className="text-sm text-brand underline self-start">&larr; Back to trip</Link>

      <div>
        <h1 className="text-3xl font-bold">Group voting: {v.trip.title}</h1>
        <p className="text-gray-600 mt-1">{v.destination.name} · {formatDate(v.trip.startDate)} to {formatDate(v.trip.endDate)} · {v.trip.members} travellers</p>
      </div>

      <div aria-live="polite" className="flex flex-col gap-2">
        {message && <p className="bg-green-50 border border-green-300 text-green-900 rounded-lg p-3 text-sm">{message}</p>}
        {actionError && <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{actionError}</p>}
      </div>

      {/* who has voted */}
      <section className="card flex flex-col gap-3" aria-labelledby="progress-heading">
        <h2 id="progress-heading" className="text-lg font-semibold">{v.progress.submitted} of {v.progress.total} members have submitted their votes</h2>
        <div className="h-2 rounded bg-gray-200" aria-hidden="true">
          <div className="h-2 rounded bg-brand" style={{ width: `${v.progress.total ? (v.progress.submitted / v.progress.total) * 100 : 0}%` }} />
        </div>
        <ul className="flex flex-wrap gap-2 text-sm">
          {v.members.map((m) => (
            <li key={m.id} className={`rounded-full px-3 py-1 ${m.submitted ? "bg-green-100 text-green-900" : "bg-gray-100 text-gray-700"}`}>
              {m.name}{m.id === v.me.id ? " (you)" : ""}: {m.submitted ? "submitted" : `voting, ${m.votedCategories} of 4 done`}
            </li>
          ))}
        </ul>
        {v.applied ? (
          <p className="text-sm text-green-900 bg-green-50 border border-green-300 rounded-lg p-2">
            The package was updated from the votes on {formatDateTime(v.applied.at)}
            {v.applied.by === "everyone" ? " (everyone had voted)." : " (applied early by the owner)."}
          </p>
        ) : (
          <p className="text-sm text-gray-600">When every member has submitted, the package updates automatically to the group's winners.</p>
        )}
      </section>

      {v.canEdit && <InvitePanel tripId={v.trip.id} token={token} capacity={v.capacity} />}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] items-start">
        {/* voting */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="What to vote on">
            {v.categories.map((c) => {
              const mine = c.options.filter((o) => o.mine).length;
              return (
                <button
                  key={c.key} role="tab" aria-selected={catKey === c.key} onClick={() => setCatKey(c.key)}
                  className={`px-3 py-1.5 rounded-full text-sm ${catKey === c.key ? "bg-brand text-white" : "bg-brand-light text-brand-dark"}`}
                >
                  {c.label} {mine > 0 ? `(${mine} voted)` : ""}
                </button>
              );
            })}
          </div>
          <p className="text-sm text-gray-600">{cat.help}</p>
          {locked && (
            <p className="text-sm bg-sky-50 border border-sky-300 text-sky-900 rounded-lg p-3">
              You submitted your votes. Press <strong>Edit my votes</strong> below if you want to change them.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {cat.options.map((o) => (
              <VoteCard
                key={o.id} option={o} memberCount={v.progress.total}
                leading={o.votes > 0 && isLeader(cat, o.id)} disabled={busy || locked}
                onVote={() => run("/votes", "POST", { placeId: o.id })}
              />
            ))}
          </div>

          {/* my ballot */}
          <section className="card flex flex-col gap-3" aria-labelledby="ballot-heading">
            <h2 id="ballot-heading" className="text-lg font-semibold">Your ballot</h2>
            {locked ? (
              <>
                <p className="text-sm text-gray-700">
                  {waiting > 0 ? `Waiting for ${waiting} more member${waiting === 1 ? "" : "s"}.` : "Everyone has voted."}
                </p>
                <button className="btn-outline self-start" disabled={busy} onClick={() => run("/votes/reopen")}>Edit my votes</button>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-700">
                  {v.me.missing.length === 0
                    ? "You have voted in every category. Submit when you are happy."
                    : `Still to vote in: ${v.me.missing.join(", ")}.`}
                </p>
                <button className="btn self-start" disabled={busy || v.me.missing.length > 0} onClick={() => run("/votes/submit")}>Submit my votes</button>
              </>
            )}
          </section>
        </div>

        {/* package and cost */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
          <div className="card flex flex-col gap-2">
            <h2 className="text-lg font-semibold">The package now</h2>
            <ul className="text-sm flex flex-col gap-1">
              <li><strong>Hotel:</strong> {nameOf(v.current.hotel) ?? "none"}</li>
              <li><strong>Restaurant:</strong> {nameOf(v.current.restaurant) ?? "none"}</li>
              <li><strong>Transport:</strong> {nameOf(v.current.transport) ?? "none"}</li>
              <li><strong>Activities:</strong> {v.current.activities.length ? v.current.activities.map(nameOf).join(", ") : "none"}</li>
            </ul>
            <hr className="border-gray-200" />
            <div className="flex justify-between text-sm"><span>Cost</span><strong>{pkr(v.cost.total)}</strong></div>
            <div className="flex justify-between text-sm"><span>Group balance</span><strong>{pkr(v.cost.budget)}</strong></div>
            {v.cost.over ? (
              <p role="alert" className="text-sm text-red-800 font-semibold">Over budget by {pkr(-v.cost.remaining)}</p>
            ) : (
              <div className="flex justify-between text-sm"><span>Remaining</span><strong>{pkr(v.cost.remaining)}</strong></div>
            )}
          </div>

          <div className="card flex flex-col gap-2">
            <h2 className="text-lg font-semibold">If voting ended now</h2>
            <ul className="text-sm flex flex-col gap-1">
              <li><strong>Hotel:</strong> {nameOf(v.leaders.hotel) ?? "none"}</li>
              <li><strong>Restaurant:</strong> {nameOf(v.leaders.restaurant) ?? "none"}</li>
              <li><strong>Transport:</strong> {nameOf(v.leaders.transport) ?? "none"}</li>
              <li><strong>Activities:</strong> {v.leaders.activities.length ? v.leaders.activities.map(nameOf).join(", ") : "none"}</li>
            </ul>
            <p className="text-sm">Would cost <strong>{pkr(v.leadersCost.total)}</strong></p>
            {v.leadersCost.over && (
              <p className="text-sm text-amber-900 bg-amber-50 border border-amber-300 rounded-lg p-2">
                That is {pkr(-v.leadersCost.remaining)} over the balance. You can fix this once the votes are applied.
              </p>
            )}
            <p className="text-xs text-gray-500">Most votes win; ties go to the cheaper option. Activities fill up to {v.slots} slots.</p>
            {v.canEdit && (
              <>
                <button className="btn-outline" disabled={busy} onClick={() => run("/votes/apply")}>Apply votes now</button>
                <p className="text-xs text-gray-500">Use this if someone is not going to vote.</p>
              </>
            )}
          </div>

          <div className="card flex flex-col gap-2">
            <Link to={`/trips/${v.trip.id}`} className="btn-outline">Trip details</Link>
            <Link to={`/trips/${v.trip.id}/itinerary`} className="btn-outline">Day-by-day itinerary</Link>
            <Link to={`/trips/${v.trip.id}/expenses`} className="btn-outline">Shared expenses</Link>
          </div>
        </aside>
      </div>

      {v.cost.over && <BudgetFix voting={v} tripId={v.trip.id} token={token} onUpdate={onBudgetUpdate} />}
    </div>
  );
}
