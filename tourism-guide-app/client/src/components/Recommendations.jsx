import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DestinationCard from "./DestinationCard.jsx";
import SettingBadge from "./SettingBadge.jsx";
import MapView from "./MapView.jsx";
import { usePreferences } from "../context/PreferencesContext.jsx";
import { api } from "../services/api.js";

// Destinations that match the chosen interests, best fit first, with the matching activities and places.
export default function Recommendations({ limit, showMap = false, seeAllTo, interests }) {
  const { selected: saved } = usePreferences();
  const selected = interests ?? saved; // a page can pass its own list (photo search)
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const key = selected.join(",");

  useEffect(() => {
    if (!key) { setItems([]); setError(""); return; }
    let active = true;
    setLoading(true);
    const timer = setTimeout(() => {
      api(`/recommendations?interests=${encodeURIComponent(key)}`)
        .then((d) => { if (active) { setItems(d.recommendations); setError(""); } })
        .catch((err) => { if (active) setError(err.message); })
        .finally(() => { if (active) setLoading(false); });
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [key]);

  if (!selected.length) {
    return (
      <p className="text-sm text-gray-600">
        {interests
          ? "Choose what you see in the photo above and similar places appear here."
          : "Choose what you love above, for example waterfalls, lakes or chairlifts, and the best places appear here."}
      </p>
    );
  }
  if (error) return <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{error}</p>;
  if (loading && !items.length) return <p className="text-gray-500">Finding places...</p>;
  if (!items.length) return <p className="text-sm text-gray-600">No destination matches these interests yet. Try removing one.</p>;

  const shown = limit ? items.slice(0, limit) : items;
  const mapPlaces = shown.flatMap((r) =>
    r.matchedPlaces.filter((p) => p.lat != null).map((p) => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, subtitle: r.destination.name }))
  );

  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      <p className="text-sm text-gray-600">
        {items.length} destination{items.length === 1 ? "" : "s"} match. Best fit first.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((r) => (
          <DestinationCard key={r.destination.id} destination={r.destination}>
            <div className="bg-gray-50 rounded-lg p-3 flex flex-col gap-2 text-sm">
              <p className="font-semibold">
                Matches {r.fit.matched} of your {r.fit.total} interest{r.fit.total === 1 ? "" : "s"}
              </p>
              <ul className="flex flex-col gap-2">
                {r.interests.map((i) => (
                  <li key={i.key}>
                    <span className={i.covered ? "font-medium" : "text-gray-500"}>{i.label}:</span>{" "}
                    {!i.covered && <span className="text-gray-500">not here</span>}
                    {i.covered && i.viaTag && <span>this destination is known for it</span>}
                    {i.activities.map((a) => (
                      <span key={a.id} className="block ml-3 mt-0.5">
                        {a.name} <SettingBadge setting={a.setting} />
                        <span className="block text-xs text-gray-500">{a.location}</span>
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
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
