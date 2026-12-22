import { useEffect, useMemo, useRef, useState } from "react";
import MapView, { KIND } from "./MapView.jsx";
import ErrorMessage from "./ErrorMessage.jsx";
import { api } from "../services/api.js";

const KINDS = [
  { key: "hotel", label: "Hotels", color: KIND.hotel.color },
  { key: "restaurant", label: "Restaurants", color: KIND.restaurant.color },
  { key: "sight", label: "Sights", color: KIND.activity.color },
];
const RADII = [[2000, "2 km"], [5000, "5 km"], [10000, "10 km"], [20000, "20 km"]];
const SHOWN = 8;

// The destination map: our own hand-picked places as pins, plus (on request) more places that OpenStreetMap lists nearby.
export default function NearbyPlaces({ destination, markers }) {
  const [active, setActive] = useState([]);        // kinds switched on
  const [radius, setRadius] = useState(5000);
  const [results, setResults] = useState({});      // "hotel:5000" -> server answer
  const [errors, setErrors] = useState({});        // "hotel:5000" -> message
  const [loading, setLoading] = useState({});      // "hotel:5000" -> true
  const [more, setMore] = useState({});            // kind -> show every place
  const [attempt, setAttempt] = useState(0);
  // The pins only change when the places really change, so switching list tabs on the page does not re-zoom the map
  const pinsKey = markers.map((m) => m.id).join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pins = useMemo(() => markers, [pinsKey]);

  // Results are kept even if the visitor switches other types on or off meanwhile; they are only dropped after leaving the page
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  // Fetch whatever is switched on and not loaded yet (also after the radius changes or "Try again")
  useEffect(() => {
    active.forEach((kind) => {
      const key = `${kind}:${radius}`;
      if (results[key] || loading[key] || errors[key]) return;
      setLoading((l) => ({ ...l, [key]: true }));
      api(`/destinations/${destination.slug}/nearby?kind=${kind}&radius=${radius}`)
        .then((d) => mounted.current && setResults((r) => ({ ...r, [key]: d })))
        .catch((err) => mounted.current && setErrors((e) => ({ ...e, [key]: err.message })))
        .finally(() => mounted.current && setLoading((l) => ({ ...l, [key]: false })));
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, radius, attempt, destination.slug]);

  const toggle = (kind) => setActive((a) => (a.includes(kind) ? a.filter((k) => k !== kind) : [...a, kind]));
  const retry = (key) => { setErrors((e) => { const n = { ...e }; delete n[key]; return n; }); setAttempt((a) => a + 1); };

  // New places only: ones we already list already have a pin
  const extra = useMemo(
    () => KINDS.filter((k) => active.includes(k.key)).flatMap((k) =>
      (results[`${k.key}:${radius}`]?.places ?? []).filter((p) => !p.known)
        .map((p) => ({ id: `osm-${p.id}`, name: p.name, lat: p.lat, lng: p.lng, color: k.color, subtitle: `${p.type} · ${p.distanceKm} km from the centre` }))),
    [active, results, radius]
  );
  const anyLoaded = active.some((k) => results[`${k}:${radius}`]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="text-sm text-gray-600">
          The pins are our hand-picked places. Want more choice? Switch on a type below to also see what OpenStreetMap lists around {destination.name}.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Types of places to show" className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <button key={k.key} type="button" aria-pressed={active.includes(k.key)} onClick={() => toggle(k.key)}
                className={`px-3 py-1.5 rounded-full text-sm flex items-center gap-2 ${active.includes(k.key) ? "bg-brand text-white" : "bg-brand-light text-brand-dark"}`}>
                <span aria-hidden="true" className="inline-block w-3 h-3 rounded-full border-2 border-white" style={{ background: k.color }} />
                {k.label}
              </button>
            ))}
          </div>
          <label className="text-sm flex items-center gap-2 ml-auto">
            Search within
            <select className="input w-auto" value={radius} onChange={(e) => setRadius(Number(e.target.value))}>
              {RADII.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
      </div>

      <MapView places={pins} extra={extra} maxZoom={15} singleZoom={12} label={`Map of ${destination.name}`}
        legend={[{ color: KIND.center.color, text: "City centre" }, { color: KIND.hotel.color, text: "Hotel" }, { color: KIND.restaurant.color, text: "Restaurant" }, { color: KIND.activity.color, text: "Activity or sight" }]} />
      <p className="text-xs text-gray-500 -mt-2">Lettered pins are our hand-picked places. Round dots are extra places from OpenStreetMap.</p>

      {active.map((kind) => {
        const k = KINDS.find((x) => x.key === kind);
        const key = `${kind}:${radius}`;
        const res = results[key];
        if (errors[key]) return <ErrorMessage key={key} message={`${k.label}: ${errors[key]}`} onRetry={() => retry(key)} />;
        if (loading[key] || !res) return <p key={key} className="text-sm text-gray-500" role="status">Looking for {k.label.toLowerCase()} on OpenStreetMap...</p>;
        const list = more[kind] ? res.places : res.places.slice(0, SHOWN);
        return (
          <section key={key} className="flex flex-col gap-2" aria-label={`${k.label} from OpenStreetMap`}>
            <h3 className="font-semibold flex items-center gap-2">
              <span aria-hidden="true" className="inline-block w-3 h-3 rounded-full" style={{ background: k.color }} />
              {k.label} within {radius / 1000} km <span className="font-normal text-gray-500">({res.count} found)</span>
            </h3>
            {res.stale && <p className="text-xs text-amber-800">The map data service could not be reached, so an older saved list is shown.</p>}
            {!res.count && <p className="text-sm text-gray-500">Nothing is listed here. Try a larger area.</p>}
            <ul className="grid gap-2 sm:grid-cols-2">
              {list.map((p) => (
                <li key={p.id} className="card text-sm flex flex-col gap-0.5">
                  <span className="font-medium">{p.name} {p.known && <span className="text-xs rounded-full px-2 py-0.5 bg-teal-100 text-teal-900 ml-1">In our packages</span>}</span>
                  <span className="text-gray-600">{p.type} · {p.distanceKm} km away{p.stars ? ` · ${p.stars} star${p.stars === 1 ? "" : "s"}` : ""}{p.cuisine ? ` · ${p.cuisine.replace(/;/g, ", ")}` : ""}</span>
                  {p.openingHours && <span className="text-xs text-gray-500">Hours: {p.openingHours}</span>}
                  {p.phone && <span className="text-xs text-gray-500">Phone: {p.phone}</span>}
                  {p.website && <a className="text-xs text-brand underline w-fit" href={p.website} target="_blank" rel="noopener noreferrer">Website</a>}
                </li>
              ))}
            </ul>
            {res.count > SHOWN && (
              <button type="button" className="btn-outline text-sm w-fit" onClick={() => setMore((m) => ({ ...m, [kind]: !m[kind] }))}>
                {more[kind] ? "Show fewer" : `Show all ${res.count}`}
              </button>
            )}
          </section>
        );
      })}

      {anyLoaded && (
        <p className="text-xs text-gray-500">
          Extra places: <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">&copy; OpenStreetMap contributors</a>.
          Volunteers keep this data, so it can be incomplete or out of date. Check prices and opening hours before you go.
        </p>
      )}
    </div>
  );
}
