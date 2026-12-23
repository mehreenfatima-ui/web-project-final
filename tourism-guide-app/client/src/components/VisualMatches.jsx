import { useState } from "react";
import { Link } from "react-router-dom";
import { searchByImage, galleryImageUrl } from "../services/visualSearch.js";

// "Search our photo gallery": sends the picture to the Python visual search server and shows look-alike photos,
// the destinations they belong to and the packages to book. Only runs when the visitor presses the button.
export default function VisualMatches({ photo }) {
  const [state, setState] = useState("idle"); // idle | loading | done | error
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const run = async () => {
    setState("loading"); setError("");
    try { setData(await searchByImage(photo)); setState("done"); }
    catch (err) { setError(err.message); setState("error"); }
  };

  const slugByName = new Map((data?.visual_matches ?? []).map((m) => [m.destination, m.destination_slug]));

  return (
    <section className="card flex flex-col gap-3" aria-labelledby="gallery-heading">
      <h2 id="gallery-heading" className="font-semibold text-lg">Photos from our gallery that look like yours</h2>

      {state !== "done" && (
        <>
          <p className="text-sm text-gray-700">
            Compare your picture with our own photo gallery. This sends your picture to our photo search server (it is not stored).
          </p>
          <div>
            <button type="button" className="btn text-sm" onClick={run} disabled={state === "loading"}>
              {state === "loading" ? "Searching..." : state === "error" ? "Try again" : "Search our photo gallery"}
            </button>
          </div>
        </>
      )}

      {state === "error" && <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{error}</p>}

      {state === "done" && data && (
        <div className="flex flex-col gap-4" aria-live="polite">
          {data.visual_matches.length === 0 ? (
            <p className="text-sm text-gray-600">The gallery has no photos yet.</p>
          ) : (
            <>
              <ul className="grid gap-3 grid-cols-2 sm:grid-cols-3">
                {data.visual_matches.map((m, i) => (
                  <li key={`${m.image_url}-${i}`} className="rounded-lg overflow-hidden border border-gray-200 bg-white">
                    <img src={galleryImageUrl(m.image_url)} alt={m.title} loading="lazy" className="w-full h-32 object-cover" />
                    <div className="p-2 text-sm">
                      <p className="font-medium leading-tight">{m.title}</p>
                      <p className="text-xs text-gray-600">{m.destination} · {m.category}</p>
                      <p className="text-xs text-gray-500">{Math.round(m.score * 100)}% similar</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div>
                <h3 className="font-medium mb-1">Related destinations</h3>
                <div className="flex flex-wrap gap-2">
                  {data.related_destinations.map((name) => {
                    const slug = slugByName.get(name);
                    return slug
                      ? <Link key={name} to={`/destinations/${slug}`} className="px-3 py-1.5 rounded-full text-sm bg-brand-light text-brand-dark">{name}</Link>
                      : <span key={name} className="px-3 py-1.5 rounded-full text-sm bg-brand-light text-brand-dark">{name}</span>;
                  })}
                </div>
              </div>

              {data.recommended_packages.length > 0 && (
                <div>
                  <h3 className="font-medium mb-1">Recommended packages</h3>
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {data.recommended_packages.map((p) => (
                      <li key={p.package_id} className="rounded-lg border border-gray-200 bg-white p-3 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-medium text-sm">{p.title}</p>
                          <p className="text-xs text-gray-600">{p.days} days · {p.destination}</p>
                        </div>
                        <Link to={`/packages/${p.package_id}`} className="btn text-sm">View</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
          <div><button type="button" className="btn-outline text-sm" onClick={run}>Search again</button></div>
        </div>
      )}
    </section>
  );
}
