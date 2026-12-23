import { useEffect, useState } from "react";
import SearchBar from "../components/SearchBar.jsx";
import TagFilter from "../components/TagFilter.jsx";
import DestinationCard from "../components/DestinationCard.jsx";
import MapView from "../components/MapView.jsx";
import PreferenceBar from "../components/PreferenceBar.jsx";
import Recommendations from "../components/Recommendations.jsx";
import ErrorMessage from "../components/ErrorMessage.jsx";
import { api } from "../services/api.js";

export default function Explore() {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("All");
  const [items, setItems] = useState([]);
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0); // pressing "Try again" increases it, which asks the server again

  // Asks the backend whenever the search or filter changes (waits 250ms while typing)
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set("q", query.trim());
        if (tag !== "All") params.set("tag", tag);
        const data = await api(`/destinations?${params}`);
        if (!active) return;
        setItems(data.destinations);
        setError("");
        // Build the filter buttons from the full list (first load, no filters)
        if (!query.trim() && tag === "All") {
          setTags([...new Set(data.destinations.flatMap((d) => d.tags))].sort());
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [query, tag, attempt]);

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h1 className="text-3xl font-bold">Explore destinations</h1>
        <p className="text-gray-600 mt-1">Find a place, then see its hotels, restaurants, transport and activities.</p>
      </div>

      <section className="flex flex-col gap-4" aria-labelledby="for-you-heading">
        <h2 id="for-you-heading" className="text-2xl font-bold">Recommended for you</h2>
        <PreferenceBar />
        <Recommendations showMap />
      </section>

      <h2 className="text-2xl font-bold mt-4">All destinations</h2>
      <SearchBar value={query} onChange={setQuery} />
      <TagFilter tags={tags} active={tag} onChange={setTag} />

      {error && <ErrorMessage message={error} onRetry={() => setAttempt((a) => a + 1)} />}
      {loading && !items.length && <p className="text-gray-500">Loading destinations...</p>}
      {!loading && !error && !items.length && (
        <p className="text-gray-500">No destinations match your search. If this is your first run, seed the database (see README).</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((d) => <DestinationCard key={d.id} destination={d} />)}
      </div>

      {items.length > 0 && (
        <>
          <h2 className="text-xl font-semibold">On the map</h2>
          <MapView places={items.map((d) => ({ id: d.id, name: d.name, lat: d.lat, lng: d.lng, subtitle: d.region, link: `/destinations/${d.slug}`, linkText: "View destination" }))} />
        </>
      )}
    </section>
  );
}
