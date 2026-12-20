import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import PlanMap from "../components/PlanMap.jsx";
import SmartImage from "../components/SmartImage.jsx";
import PlaceCard from "../components/PlaceCard.jsx";
import { api } from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { formatDate } from "../utils/dates.js";

const pkr = (n) => `PKR ${Math.round(n).toLocaleString()}`;

export default function TripDetails() {
  const { tripId } = useParams();
  const { token } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setData(null); setError("");
    api(`/trips/${tripId}`, { token })
      .then((d) => active && setData(d))
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [tripId, token]);

  const remove = async () => {
    setBusy(true);
    try {
      await api(`/trips/${tripId}`, { method: "DELETE", token });
      navigate("/trips");
    } catch (err) {
      setError(err.message);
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
  if (!data) return <p className="text-gray-500">Loading...</p>;

  const { trip, package: pkg, choices, quote, teamMembers } = data;
  const d = trip.destination;
  const over = trip.remaining < 0;

  return (
    <div className="flex flex-col gap-6">
      <Link to="/trips" className="text-sm text-brand underline self-start">&larr; My trips</Link>

      <section className="relative rounded-2xl overflow-hidden min-h-[240px] flex items-end">
        <SmartImage src={d.image} query={d.imageQuery || `${d.name} Pakistan`} alt={d.name} className="absolute inset-0 w-full h-full" fit="cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10" aria-hidden="true" />
        <div className="relative z-10 p-6 sm:p-10 text-white">
          <h1 className="text-3xl sm:text-4xl font-bold">{trip.title}</h1>
          <p className="mt-1">{d.name}, {d.region}</p>
          <p className="mt-1">{formatDate(trip.startDate)} to {formatDate(trip.endDate)} · {trip.days} days · {trip.members} member{trip.members === 1 ? "" : "s"}</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px] items-start">
        <div className="flex flex-col gap-8">
          <section className="card flex flex-col gap-2">
            <h2 className="text-lg font-semibold">{pkg.title}: day by day</h2>
            <ol className="text-sm text-gray-700 flex flex-col gap-1">
              {pkg.itinerary.map((line, i) => <li key={i}><strong>Day {i + 1}:</strong> {line}</li>)}
            </ol>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Your choices</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {[["Hotel", choices.hotel], ["Restaurant", choices.restaurant], ["Transport", choices.transport]].map(([label, place]) => (
                <div key={label} className="flex flex-col gap-1">
                  <h3 className="text-sm font-medium text-gray-600">{label}</h3>
                  {place ? <PlaceCard place={place} /> : <p className="card text-sm text-gray-500">Not selected</p>}
                </div>
              ))}
            </div>
            <h3 className="text-sm font-medium text-gray-600 mt-2">Activities</h3>
            {choices.activities.length ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {choices.activities.map((a) => <PlaceCard key={a.id} place={a} />)}
              </div>
            ) : <p className="card text-sm text-gray-500">None selected</p>}
          </section>

          <section className="card flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Map of your trip</h2>
            <PlanMap destination={d} chosen={[choices.hotel, choices.restaurant, ...choices.activities].filter(Boolean)} height={340} />
            <p className="text-xs text-gray-500">The itinerary page shows each day's route on the map.</p>
          </section>

          <section className="card flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Day-by-day itinerary</h2>
            <p className="text-sm text-gray-700">
              See every plan for Day 1, Day 2, Day 3 and more, with exact times. Mark a rainy day and switch the outdoor plans to indoor ones.
            </p>
            <Link to={`/trips/${trip.id}/itinerary`} className="btn self-start">Open itinerary</Link>
          </section>

          <section className="card flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Group voting</h2>
            <p className="text-sm text-gray-700">
              Invite your friends, then everyone votes on the hotel, restaurant, transport and activities.
              When all members have voted, the package updates to the group's choices. If it goes over budget, you can raise the balance, let the system fit it, or swap options.
            </p>
            <Link to={`/trips/${trip.id}/voting`} className="btn self-start">{trip.isOwner ? "Invite friends and vote" : "Vote with your group"}</Link>
          </section>

          <section className="card flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Shared expenses</h2>
            <p className="text-sm text-gray-700">
              The package cost is divided equally between all travellers. Add extra costs such as medicine, food or souvenirs,
              and see exactly what each person pays at the end.
            </p>
            <Link to={`/trips/${trip.id}/expenses`} className="btn self-start">Open expense manager</Link>
          </section>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
          <div className="card flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Trip cost</h2>
            {quote.lines.map((l) => (
              <div key={l.label} className="flex justify-between gap-3 text-sm">
                <div><p className="font-medium">{l.label}</p><p className="text-gray-500">{l.detail}</p></div>
                <span className="font-medium whitespace-nowrap">{pkr(l.amount)}</span>
              </div>
            ))}
            <hr className="border-gray-200" />
            <div className="flex justify-between"><span>Total</span><strong>{pkr(quote.total)}</strong></div>
            <p className="text-sm text-gray-600">About {pkr(quote.perPerson)} per person</p>
            <div className="flex justify-between"><span>Group balance</span><strong>{pkr(trip.budget)}</strong></div>
            {over ? (
              <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-2 text-sm">Over budget by {pkr(-trip.remaining)}.</p>
            ) : (
              <div className="flex justify-between"><span>Remaining</span><strong>{pkr(trip.remaining)}</strong></div>
            )}
          </div>

          <div className="card flex flex-col gap-2">
            <h2 className="text-lg font-semibold">People on this trip</h2>
            <ul className="text-sm flex flex-col gap-1">
              {teamMembers.map((m) => (
                <li key={m.id} className="flex justify-between"><span>{m.name}</span><span className="text-gray-500">{m.role === "owner" ? "Owner" : "Member"}</span></li>
              ))}
            </ul>
            <p className="text-xs text-gray-500">The trip is planned for {trip.members} traveller{trip.members === 1 ? "" : "s"}. {teamMembers.length} of them {teamMembers.length === 1 ? "has" : "have"} joined.</p>
          </div>

          {trip.isOwner && (
            <div className="card flex flex-col gap-3">
              <Link to={`/trips/${trip.id}/edit`} className="btn">Edit trip</Link>
              {!confirming ? (
                <button className="btn-outline" onClick={() => setConfirming(true)}>Delete trip</button>
              ) : (
                <div className="flex flex-col gap-2" role="alert">
                  <p className="text-sm font-medium">Delete this trip for everyone? This cannot be undone.</p>
                  <div className="flex gap-2">
                    <button className="btn" onClick={remove} disabled={busy}>{busy ? "Deleting..." : "Yes, delete"}</button>
                    <button className="btn-outline" onClick={() => setConfirming(false)} disabled={busy}>Cancel</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
