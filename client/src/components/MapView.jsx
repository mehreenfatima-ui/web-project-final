import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, Polyline, useMap } from "react-leaflet";
import { Link } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import icon from "leaflet/dist/images/marker-icon.png";
import shadow from "leaflet/dist/images/marker-shadow.png";

// Fixes the missing marker icon problem when bundling with Vite
L.Marker.prototype.options.icon = L.icon({
  iconUrl: icon, shadowUrl: shadow, iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34],
});

// The same colours and letters are used on every map of the app
export const KIND = {
  hotel: { color: "#7c3aed", letter: "H", label: "Hotel" },
  restaurant: { color: "#ea580c", letter: "R", label: "Restaurant" },
  activity: { color: "#16a34a", letter: "A", label: "Activity" },
  center: { color: "#0f172a", letter: "\u2605", label: "City centre" },
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const badges = new Map();
// A round coloured badge with a letter or number, used instead of the plain blue pin
function badge(text, color) {
  const key = `${text}|${color}`;
  if (!badges.has(key)) {
    const width = Math.max(28, 9 * text.length + 12);
    badges.set(key, L.divIcon({
      className: "",
      html: `<div style="background:${esc(color)};color:#fff;border:2px solid #fff;border-radius:9999px;min-width:${width - 4}px;height:28px;padding:0 4px;display:flex;align-items:center;justify-content:center;font:700 12px system-ui,sans-serif;box-shadow:0 1px 5px rgba(0,0,0,.45);box-sizing:border-box">${esc(text)}</div>`,
      iconSize: [width, 28], iconAnchor: [width / 2, 14], popupAnchor: [0, -16],
    }));
  }
  return badges.get(key);
}

// Zooms the map to the places. One place (or places on the same spot) gets a close city-level zoom.
function FitBounds({ places, maxZoom, singleZoom }) {
  const map = useMap();
  useEffect(() => {
    if (!places.length) return;
    const points = places.map((p) => [p.lat, p.lng]);
    const same = points.every(([a, b]) => a === points[0][0] && b === points[0][1]);
    if (same) map.setView(points[0], singleZoom);
    else map.fitBounds(points, { padding: [40, 40], maxZoom });
  }, [places, map, maxZoom, singleZoom]);
  return null;
}

// A map hidden in a tab, a closed section or a resized window starts with no size: tell Leaflet when it gets one
function KeepSized() {
  const map = useMap();
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const watcher = new ResizeObserver(() => map.invalidateSize());
    watcher.observe(map.getContainer());
    return () => watcher.disconnect();
  }, [map]);
  return null;
}

function PopupBody({ p }) {
  return (
    <>
      <strong>{p.name}</strong>
      {p.subtitle && <><br />{p.subtitle}</>}
      {p.lines?.map((line) => <span key={line} className="block">{line}</span>)}
      {p.link && <><br /><Link to={p.link}>{p.linkText ?? "View details"}</Link></>}
    </>
  );
}

const NONE = [];

// places = [{ id, name, lat, lng, subtitle?, lines?, link?, kind?, label?, color?, muted? }]
//   kind "hotel" | "restaurant" | "activity" | "center" or a label (letter or number) gives a coloured badge; muted = small grey dot;
//   with neither it is the normal blue pin
// extra  = [{ id, name, lat, lng, subtitle?, color? }]  round dots for additional places (for example from OpenStreetMap)
// route  = [[lat, lng], ...]  a dashed line through these points, in order
// legend = [{ color, text }]  a key shown under the map
export default function MapView({ places, extra = NONE, route = NONE, legend, height = 360, maxZoom = 12, singleZoom = 13, label = "Map of locations" }) {
  const everything = useMemo(() => [...places, ...extra], [places, extra]);
  if (!places.length) return <p className="text-gray-500">No locations to show on the map.</p>;
  return (
    <div className="flex flex-col gap-2">
      <MapContainer center={[places[0].lat, places[0].lng]} zoom={singleZoom} scrollWheelZoom={false} style={{ height, borderRadius: 12 }} aria-label={label}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <KeepSized />
        <FitBounds places={everything} maxZoom={maxZoom} singleZoom={singleZoom} />
        {route.length > 1 && <Polyline positions={route} pathOptions={{ color: "#0f766e", weight: 3, opacity: 0.85, dashArray: "6 8" }} />}
        {places.map((p) => {
          if (p.muted) {
            return (
              <CircleMarker key={p.id} center={[p.lat, p.lng]} radius={5} pathOptions={{ color: "#ffffff", weight: 1, fillColor: "#9ca3af", fillOpacity: 0.95 }}>
                <Popup><PopupBody p={p} /></Popup>
              </CircleMarker>
            );
          }
          const k = KIND[p.kind];
          const text = p.label ?? k?.letter;
          return (
            <Marker key={p.id} position={[p.lat, p.lng]} {...(text ? { icon: badge(String(text), p.color ?? k?.color ?? "#2563eb") } : {})}>
              <Popup><PopupBody p={p} /></Popup>
            </Marker>
          );
        })}
        {extra.map((p) => (
          <CircleMarker key={p.id} center={[p.lat, p.lng]} radius={7} pathOptions={{ color: "#ffffff", weight: 2, fillColor: p.color ?? "#ea580c", fillOpacity: 0.95 }}>
            <Popup><PopupBody p={p} /></Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      {legend && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600" aria-label="Map key">
          {legend.map((l) => (
            <li key={l.text} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block w-3 h-3 rounded-full border border-white shadow" style={{ background: l.color }} />{l.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
