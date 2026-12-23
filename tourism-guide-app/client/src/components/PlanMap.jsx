import { useMemo, useState } from "react";
import MapView, { KIND } from "./MapView.jsx";

const LEGEND = [
  { color: KIND.center.color, text: "City centre" },
  { color: KIND.hotel.color, text: "Hotel" },
  { color: KIND.restaurant.color, text: "Restaurant" },
  { color: KIND.activity.color, text: "Activity" },
];

// The destination city, zoomed in, with the places of the plan marked on it.
// chosen  = the places in the plan (each has type, name, location, lat, lng)
// options = every place the visitor could still pick (optional): shown as small grey dots when "Show other options" is ticked
// The map re-zooms by itself whenever the chosen places change.
export default function PlanMap({ destination, chosen, options = [], height = 320 }) {
  const [showOthers, setShowOthers] = useState(false);
  const chosenKey = chosen.map((p) => p.id).join(",");

  const pins = useMemo(() => {
    const list = [];
    if (destination.lat != null && destination.lng != null) {
      list.push({ id: "centre", kind: "center", name: destination.name, subtitle: `City centre${destination.region ? `, ${destination.region}` : ""}`, lat: destination.lat, lng: destination.lng });
    }
    const picked = new Set(chosen.map((p) => p.id));
    chosen.filter((p) => p.lat != null && p.lng != null && KIND[p.type]).forEach((p) =>
      list.push({ id: `p${p.id}`, kind: p.type, name: p.name, subtitle: `${KIND[p.type].label}${p.location ? ` · ${p.location}` : ""}`, lat: p.lat, lng: p.lng }));
    if (showOthers) {
      options.filter((p) => !picked.has(p.id) && p.lat != null && p.lng != null && KIND[p.type]).forEach((p) =>
        list.push({ id: `o${p.id}`, muted: true, name: p.name, subtitle: `${KIND[p.type].label} (other option)${p.location ? ` · ${p.location}` : ""}`, lat: p.lat, lng: p.lng }));
    }
    return list;
  // the list is rebuilt only when the choice really changes, so typing elsewhere on the page does not move the map
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destination.id, destination.lat, destination.lng, chosenKey, showOthers, options.length]);

  if (!pins.length) return null;
  const placed = chosen.filter((p) => p.lat != null && p.lng != null).length;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-600">
          {destination.name}, zoomed in. {placed} of your {chosen.length} chosen place{chosen.length === 1 ? " is" : "s are"} marked.
        </p>
        {options.length > 0 && (
          <label className="text-sm flex items-center gap-2">
            <input type="checkbox" checked={showOthers} onChange={(e) => setShowOthers(e.target.checked)} />
            Show other options
          </label>
        )}
      </div>
      <MapView places={pins} height={height} maxZoom={15} singleZoom={12} label={`Map of ${destination.name} with your chosen places`}
        legend={showOthers ? [...LEGEND, { color: "#9ca3af", text: "Other options" }] : LEGEND} />
    </div>
  );
}
