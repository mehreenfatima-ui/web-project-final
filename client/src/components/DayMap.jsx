import { useMemo } from "react";
import MapView, { KIND } from "./MapView.jsx";
import { buildStops } from "../utils/stops.js";

// One day on the map: the city, and every place of the day numbered in the order you visit it, joined by a dashed route line.
export default function DayMap({ day, destination, height = 300 }) {
  const itemsKey = day.items.map((i) => `${i.id}:${i.lat}:${i.lng}`).join("|");
  const stops = useMemo(() => buildStops(day.items), [itemsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const pins = useMemo(() => {
    const list = [];
    if (destination.lat != null) list.push({ id: "centre", kind: "center", name: destination.name, subtitle: "City centre", lat: destination.lat, lng: destination.lng });
    stops.markers.forEach((m) => list.push({
      id: m.key, label: m.label, kind: m.type, color: KIND[m.type]?.color,
      name: m.name, subtitle: KIND[m.type]?.label,
      lines: m.visits.map((v) => `${v.n}. ${v.start}\u2013${v.end} ${v.items.map((i) => i.title).join(", ")}`),
      lat: m.lat, lng: m.lng,
    }));
    return list;
  }, [stops, destination.lat, destination.lng, destination.name]);

  if (!pins.length) return null;

  return (
    <section className="card flex flex-col gap-3" aria-label={`Map of day ${day.day}`}>
      <MapView places={pins} route={stops.route} height={height} maxZoom={15} singleZoom={12} label={`Map of day ${day.day} in ${destination.name}`}
        legend={[{ color: KIND.center.color, text: "City centre" }, { color: KIND.hotel.color, text: "Hotel" }, { color: KIND.restaurant.color, text: "Restaurant" }, { color: KIND.activity.color, text: "Activity" }]} />
      {stops.visits.length > 0 ? (
        <ol className="flex flex-col gap-1.5 text-sm" aria-label="Route of the day">
          {stops.visits.map((v) => (
            <li key={v.n} className="flex items-start gap-2">
              <span aria-hidden="true" className="shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full text-white text-xs font-bold" style={{ background: KIND[v.type]?.color ?? "#2563eb" }}>{v.n}</span>
              <span><span className="text-gray-500">{v.start}</span> <strong>{v.name}</strong>
                <span className="text-gray-600"> · {v.items.map((i) => i.title).join(", ")}</span></span>
            </li>
          ))}
        </ol>
      ) : <p className="text-sm text-gray-600">No places are planned for this day yet.</p>}
      {stops.skipped > 0 && <p className="text-xs text-gray-500">{stops.skipped} free-time or travel slot{stops.skipped === 1 ? " has" : "s have"} no fixed place, so {stops.skipped === 1 ? "it is" : "they are"} not on the map.</p>}
    </section>
  );
}
