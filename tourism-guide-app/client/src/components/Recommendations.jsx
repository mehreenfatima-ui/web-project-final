import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DestinationCard from "./DestinationCard.jsx";
import MatchSummary from "./MatchSummary.jsx";
import MapView from "./MapView.jsx";
import ErrorMessage from "./ErrorMessage.jsx";
import { usePreferences } from "../context/PreferencesContext.jsx";
import { api } from "../services/api.js";

// Destinations that match the chosen interests, best fit first, with the matching activities and places.
export default function Recommendations({ limit, showMap = false, seeAllTo }) {
  const { selected } = usePreferences();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0); // pressing "Try again" increases it, which asks the server again
  const key = selected.join(",");

  useEffect(() => {
    if (!key) { setItems([]); setError(""); return; }
    let active = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      api(`/recommendations?interests=${encodeURIComponent(key)}`)
        .then((d) => { if (active) { setItems(d.recommendations); setError(""); } })
        .catch((err) => { if (active) setError(err.message); })
        .finally(() => { if (active) setLoading(false); });
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [key, attempt]);

  if (!selected.length) {
    return <p className="text-sm text-gray-600">Choose what you love above, for example waterfalls, lakes or chairlifts, and the best places appear here.</p>;
  }
  if (error) return <ErrorMessage message={error} onRetry={() => setAttempt((a) => a + 1)} />;
  if (loading && !items.length) return <p className="text-gray-500">Finding places...</p>;
  if (!items.length) return <p className="text-sm text-gray-600">No destination matches these interests yet. Try removing one.</p>;

  const shown = limit ? items.slice(0, limit) : items;
  const mapPlaces = shown.flatMap((r) =>
    r.matchedPlaces.filter((p) => p.lat != null).map((p) => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, subtitle: r.destination.name, link: `/destinations/${r.destination.slug}`, linkText: "View destination" }))
  );

  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      <p className="text-sm text-gray-600">
        {items.length} destination{items.length === 1 ? "" : "s"} match. Best fit first.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((r) => (
          <DestinationCard key={r.destination.id} destination={r.destination}>
            <MatchSummary rec={r} />
          </DestinationCard>
        ))}
      </div>
      {limit && items.length > limit && seeAllTo && (
        <Link to={seeAllTo} className="btn-outline self-start">See all {items.length} matches</Link>
      )}
      {showMap && mapPlaces.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Where the matching places are</h3>
          <MapView places={mapPlaces} />
        </div>
      )}
    </div>
  );
}
