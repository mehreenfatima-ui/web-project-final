import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SmartImage from "../components/SmartImage.jsx";
import JoinByLink from "../components/JoinByLink.jsx";
import { api } from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { formatDate } from "../utils/dates.js";

const pkr = (n) => `PKR ${Math.round(n).toLocaleString()}`;

export default function MyTrips() {
  const { token } = useAuth();
  const [trips, setTrips] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api("/trips", { token })
      .then((d) => active && setTrips(d.trips))
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [token]);

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">My trips</h1>
          <p className="text-gray-600 mt-1">Trips you created or joined.</p>
        </div>
        <Link to="/explore" className="btn">Plan a new trip</Link>
      </div>

      <JoinByLink />

      {error && <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{error}</p>}
      {!trips && !error && <p className="text-gray-500">Loading...</p>}

      {trips && trips.length === 0 && (
        <div className="card flex flex-col gap-3 items-start">
          <p className="font-medium">You have no trips yet.</p>
          <p className="text-sm text-gray-600">Open a destination, customize a package and press Save trip.</p>
          <Link to="/explore" className="btn-outline">Explore destinations</Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {trips?.map((t) => (
          <div key={t.id} className="card flex flex-col gap-3">
            <SmartImage src={t.destination.image} query={t.destination.imageQuery || `${t.destination.name} Pakistan`} alt={t.destination.name} className="h-36 rounded-lg" />
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-semibold text-lg">{t.title}</h2>
              <span className="text-xs bg-brand-light text-brand-dark rounded-full px-2 py-1 whitespace-nowrap">{t.isOwner ? "Owner" : "Member"}</span>
            </div>
            <p className="text-sm text-gray-600">{t.destination.name} · {t.days} days</p>
            <p className="text-sm text-gray-600">{formatDate(t.startDate)} to {formatDate(t.endDate)}</p>
            <p className="text-sm text-gray-600">{t.members} member{t.members === 1 ? "" : "s"}</p>
            <div className="text-sm">
              <p>Cost {pkr(t.total)} of {pkr(t.budget)}</p>
              <p className={t.remaining < 0 ? "text-red-700 font-semibold" : "text-gray-600"}>
                {t.remaining < 0 ? `Over budget by ${pkr(-t.remaining)}` : `Remaining ${pkr(t.remaining)}`}
              </p>
            </div>
            <Link to={`/trips/${t.id}`} className="btn mt-auto">Open trip</Link>
          </div>
        ))}
      </div>
    </section>
  );
}
