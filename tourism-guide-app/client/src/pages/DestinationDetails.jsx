import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import SmartImage from "../components/SmartImage.jsx";
import PlaceCard from "../components/PlaceCard.jsx";
import PackageCard from "../components/PackageCard.jsx";
import NearbyPlaces from "../components/NearbyPlaces.jsx";
import { api } from "../services/api.js";
import { usePreferences } from "../context/PreferencesContext.jsx";

const tabs = [
  { key: "hotel", label: "Hotels" },
  { key: "restaurant", label: "Restaurants" },
  { key: "transport", label: "Transport" },
  { key: "activity", label: "Activities" },
];

export default function DestinationDetails() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("hotel");
  const { selected: interests } = usePreferences();

  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    api(`/destinations/${slug}`)
      .then((d) => active && setData(d))
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [slug]);

  if (error) {
    return (
      <div className="flex flex-col gap-3 items-start">
        <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{error}</p>
        <Link to="/explore" className="btn-outline">Back to Explore</Link>
      </div>
    );
  }
  if (!data) return <p className="text-gray-500">Loading...</p>;

  const { destination: d, places } = data;
  const list = places[tab];

  // Hotels, restaurants and activities have map positions (transport does not)
  const markers = [...places.hotel, ...places.restaurant, ...places.activity]
    .filter((p) => p.lat != null)
    .map((p) => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, kind: p.type, subtitle: p.location }));

  return (
    <div className="flex flex-col gap-6">
      <Link to="/explore" className="text-sm text-brand underline self-start">&larr; All destinations</Link>

      <section className="relative rounded-2xl overflow-hidden min-h-[280px] flex items-end">
        <SmartImage src={d.image} query={d.imageQuery || `${d.name} Pakistan`} alt={d.name} className="absolute inset-0 w-full h-full" fit="cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10" aria-hidden="true" />
        <div className="relative z-10 p-6 sm:p-10 text-white max-w-3xl">
          <h1 className="text-3xl sm:text-5xl font-bold">{d.name}</h1>
          <p className="mt-1">{d.region}</p>
          <p className="mt-3">{d.description}</p>
        </div>
      </section>

      {d.packages?.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">Travel packages</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {d.packages.map((p) => <PackageCard key={p.id} pkg={p} />)}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">Hotels, restaurants, transport and activities</h2>
        <div className="flex flex-wrap gap-2" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-full text-sm ${tab === t.key ? "bg-brand text-white" : "bg-brand-light text-brand-dark"}`}
            >
              {t.label} ({places[t.key].length})
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => <PlaceCard key={p.id} place={p} matched={p.interests?.some((k) => interests.includes(k)) ?? false} />)}
        </div>
        {!list.length && <p className="text-gray-500">Nothing listed here yet.</p>}
        <p className="text-xs text-gray-500">Prices are sample estimates and names are examples for development.</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Locations on the map</h2>
        <NearbyPlaces destination={d} markers={[{ id: "centre", kind: "center", name: d.name, subtitle: "City centre", lat: d.lat, lng: d.lng }, ...markers]} />
      </section>
    </div>
  );
}
