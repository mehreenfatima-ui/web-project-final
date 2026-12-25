import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import icon from "leaflet/dist/images/marker-icon.png";
import shadow from "leaflet/dist/images/marker-shadow.png";

// Fixes the missing marker icon problem when bundling with Vite
L.Marker.prototype.options.icon = L.icon({
  iconUrl: icon, shadowUrl: shadow, iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34],
});

// Zooms the map so every marker is visible
function FitBounds({ places }) {
  const map = useMap();
  useEffect(() => {
    if (places.length) map.fitBounds(places.map((p) => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 12 });
  }, [places, map]);
  return null;
}

// places = [{ id, name, lat, lng, subtitle? }]
export default function MapView({ places, height = 360 }) {
  if (!places.length) return <p className="text-gray-500">No locations to show on the map.</p>;
  return (
    <MapContainer
      center={[places[0].lat, places[0].lng]} zoom={7} scrollWheelZoom={false}
      style={{ height, borderRadius: 12 }} aria-label="Map of locations"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds places={places} />
      {places.map((p) => (
        <Marker key={p.id} position={[p.lat, p.lng]}>
          <Popup><strong>{p.name}</strong>{p.subtitle && <><br />{p.subtitle}</>}</Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
