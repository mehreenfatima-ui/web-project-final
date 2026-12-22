import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ItineraryDay from "../components/ItineraryDay.jsx";
import ForecastPanel from "../components/ForecastPanel.jsx";
import { api } from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { formatDate, formatDay } from "../utils/dates.js";

const pkr = (n) => `PKR ${Math.round(n).toLocaleString()}`;

export default function TripItinerary() {
  const { tripId } = useParams();
  const { token } = useAuth();
  const [it, setIt] = useState(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [dayNo, setDayNo] = useState(1);
  const [viewAll, setViewAll] = useState(false);

  useEffect(() => {
    let active = true;
    setIt(null); setError("");
    api(`/trips/${tripId}/itinerary`, { token })
      .then((d) => active && setIt(d.itinerary))
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [tripId, token]);

  // Every change (weather, swap, restore...) goes to the server, which sends back the updated plan
  const run = async (path, method, body) => {
    setBusy(true); setActionError(""); setMessage("");
    try {
      const res = await api(`/trips/${tripId}/itinerary${path}`, { method, body, token });
      setIt(res.itinerary);
      if (res.message) setMessage(res.message);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <div className="flex flex-col gap-3 items-start">
        <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{error}</p>
        <Link to="/trips" className="btn-outline">Back to My Trips</Link>
      </div>
    );
  }
  if (!it) return <p className="text-gray-500">Loading itinerary...</p>;

  const { trip, destination, days, cost, canEdit } = it;
  const current = days.find((d) => d.day === dayNo) ?? days[0];
  const alternatives = it.activities.filter((a) => !a.inTrip);
  const over = cost.remaining < 0;

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <Link to={`/trips/${trip.id}`} className="text-sm text-brand underline self-start">&larr; Back to trip</Link>

      <div>
        <h1 className="text-3xl font-bold">{trip.title}: itinerary</h1>
        <p className="text-gray-600 mt-1">
          {destination.name} · {formatDate(trip.startDate)} to {formatDate(trip.endDate)} · {trip.days} days
        </p>
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          <p>Trip cost: <strong>{pkr(cost.total)}</strong> of {pkr(cost.budget)}</p>
          <p className={over ? "text-red-700 font-semibold" : "text-gray-600"}>
            {over ? `Over budget by ${pkr(-cost.remaining)}` : `Remaining balance: ${pkr(cost.remaining)}`}
          </p>
          <p className="text-xs text-gray-500 mt-1">Swapping an activity updates this cost.</p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Trip pace">
          {canEdit ? (
            <>
              <button aria-pressed={it.pace === "relaxed"} disabled={busy} onClick={() => run("/pace", "PUT", { pace: "relaxed" })}
                className={it.pace === "relaxed" ? "btn text-sm" : "btn-outline text-sm"}>Relaxed</button>
              <button aria-pressed={it.pace === "max"} disabled={busy} onClick={() => run("/pace", "PUT", { pace: "max" })}
                className={it.pace === "max" ? "btn text-sm" : "btn-outline text-sm"}>Max fun</button>
            </>
          ) : (
            <span className="text-sm bg-gray-100 rounded-full px-3 py-1">{it.pace === "max" ? "Max fun" : "Relaxed"} pace</span>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {message && <p className="bg-green-50 border border-green-300 text-green-900 rounded-lg p-3 text-sm">{message}</p>}
        {actionError && <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{actionError}</p>}
      </div>

      {!canEdit && (
        <p className="text-sm text-gray-600 bg-gray-100 rounded-lg p-3">You can view this itinerary. Only the trip owner can change the weather or swap plans.</p>
      )}

      <ForecastPanel tripId={tripId} token={token} canEdit={canEdit} busy={busy} run={run} refreshKey={days.map((d) => d.weather).join(",")} />

      {it.unscheduled.length > 0 && (
        <p className="text-sm bg-sky-50 border border-sky-300 text-sky-900 rounded-lg p-3">
          Chosen but not scheduled (there are only {trip.days * 2 - 1} activity slots): {it.unscheduled.map((a) => a.name).join(", ")}.
          Swap one of the planned activities, or edit the trip to remove some.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {!viewAll ? (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Days">
            {days.map((d) => (
              <button
                key={d.day} role="tab" aria-selected={current.day === d.day} onClick={() => setDayNo(d.day)}
                className={`px-3 py-1.5 rounded-full text-sm ${current.day === d.day ? "bg-brand text-white" : "bg-brand-light text-brand-dark"}`}
              >
                Day {d.day} <span className="opacity-80">· {formatDay(d.date)}</span>
                {d.weather === "rain" && <span> · Rain</span>}
              </button>
            ))}
          </div>
        ) : <p className="text-sm text-gray-600">Showing all {days.length} days</p>}
        <button className="btn-outline text-sm" onClick={() => setViewAll(!viewAll)}>{viewAll ? "Show one day at a time" : "Show all days"}</button>
      </div>

      {!viewAll ? (
        <ItineraryDay day={current} canEdit={canEdit} alternatives={alternatives} busy={busy} run={run} destination={it.destination} />
      ) : (
        <div className="flex flex-col gap-10">
          {days.map((d) => <ItineraryDay key={d.day} day={d} canEdit={canEdit} alternatives={alternatives} busy={busy} run={run} destination={it.destination} mapOpen={false} />)}
        </div>
      )}

      <p className="text-xs text-gray-500">
        Timings are suggestions: check road conditions and opening hours locally. Weather can be filled in from the live forecast above or set by hand for each day.
      </p>
    </div>
  );
}
