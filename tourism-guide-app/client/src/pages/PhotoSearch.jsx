import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Recommendations from "../components/Recommendations.jsx";
import { api, upload } from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { usePreferences } from "../context/PreferencesContext.jsx";
import { prepareImage } from "../utils/resizeImage.js";

// Upload a photo -> see what it shows -> get similar destinations.
// The steps: 1) shrink the photo in the browser  2) the server asks a recognition service what is in it
//            3) the answer is turned into interests  4) the same matching as the interests bar finds places.
export default function PhotoSearch() {
  const { token } = useAuth();
  const { taxonomy, setAll } = usePreferences();
  const [status, setStatus] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);   // what the server understood
  const [chosen, setChosen] = useState([]);     // the interests used to find places (the visitor can change them)
  const [saved, setSaved] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    api("/discover/status", { token }).then(setStatus).catch(() => {});
  }, [token]);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const handleFile = async (file) => {
    if (!file) return;
    setError(""); setResult(null); setSaved(false); setBusy(true);
    try {
      const blob = await prepareImage(file);
      setPreviewUrl(URL.createObjectURL(blob));
      const data = await upload("/discover/analyze", blob, { token });
      setResult(data);
      setChosen(data.interests.map((i) => i.key));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = (key) => { setSaved(false); setChosen(chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key]); };
  const reset = () => { setResult(null); setChosen([]); setPreviewUrl(""); setError(""); setSaved(false); if (inputRef.current) inputRef.current.value = ""; };
  const detected = new Map((result?.interests ?? []).map((i) => [i.key, i]));

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <div>
        <h1 className="text-3xl font-bold">Search by photo</h1>
        <p className="text-gray-600 mt-1">Found a picture on social media or anywhere online? Upload it and we suggest similar places to visit.</p>
      </div>

      {status && (
        <p className={`text-sm rounded-lg p-3 border ${status.available && !status.demo ? "bg-green-50 border-green-300 text-green-900" : "bg-amber-50 border-amber-300 text-amber-900"}`}>
          {status.demo && "Demo mode: the result below is an example, not real recognition. "}
          {!status.available && "Photo recognition is not connected yet. After you upload a photo, tell us what you see in it and we will still find similar places. "}
          {status.available && !status.demo && "Photo recognition is on. "}
        </p>
      )}

      {/* upload */}
      <section
        className={`card flex flex-col items-center gap-3 text-center border-2 border-dashed ${dragging ? "border-brand bg-brand-light" : "border-gray-300"}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files?.[0]); }}
        aria-labelledby="upload-heading"
      >
        {previewUrl ? (
          <img src={previewUrl} alt="The photo you uploaded" className="max-h-72 rounded-lg" />
        ) : (
          <>
            <h2 id="upload-heading" className="text-lg font-semibold">Drop a photo here</h2>
            <p className="text-sm text-gray-600">JPEG, PNG or WebP. It is resized on your device first, which also removes the location stored in the file.</p>
          </>
        )}
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} aria-label="Choose a photo" />
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className="btn" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? "Looking at your photo..." : previewUrl ? "Choose another photo" : "Choose a photo"}
          </button>
          {previewUrl && !busy && <button type="button" className="btn-outline" onClick={reset}>Start over</button>}
        </div>
        <p className="text-xs text-gray-500">Your photo is looked at once and not saved.</p>
      </section>

      {error && <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{error}</p>}

      {result && (
        <>
          {result.note && <p className="bg-amber-50 border border-amber-300 text-amber-900 rounded-lg p-3 text-sm">{result.note}</p>}

          {/* a recognised landmark */}
          {result.landmark && (
            <section className="card flex flex-col gap-2" aria-labelledby="landmark-heading">
              <h2 id="landmark-heading" className="text-lg font-semibold">This looks like {result.landmark.name}</h2>
              {result.landmark.match ? (
                <p className="text-sm text-gray-700">
                  We have it: <strong>{result.landmark.match.name}</strong> in{" "}
                  <Link className="text-brand underline" to={`/destinations/${result.landmark.match.destination.slug}`}>{result.landmark.match.destination.name}</Link>.
                </p>
              ) : (
                <p className="text-sm text-gray-700">We do not list this place yet, so here are places with similar features.</p>
              )}
            </section>
          )}

          {/* what we see - the visitor can correct it */}
          <section className="card flex flex-col gap-3" aria-labelledby="see-heading">
            <h2 id="see-heading" className="text-lg font-semibold">
              {result.available ? "What we see in your photo" : "What do you see in your photo?"}
            </h2>
            <p className="text-sm text-gray-600">
              {result.available
                ? "These are used to find places. Add or remove any to change the results."
                : "Pick everything that matches the photo, for example lakes and mountains."}
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Interests in the photo">
              {taxonomy.map((i) => (
                <button
                  key={i.key} type="button" aria-pressed={chosen.includes(i.key)} onClick={() => toggle(i.key)}
                  className={`px-3 py-1.5 rounded-full text-sm ${chosen.includes(i.key) ? "bg-brand text-white" : "bg-brand-light text-brand-dark"}`}
                >
                  {i.label}
                  {detected.has(i.key) && <span className="opacity-80"> (seen {Math.round(detected.get(i.key).score * 100)}%)</span>}
                </button>
              ))}
            </div>
            {result.interests.length > 0 && (
              <ul className="text-xs text-gray-600 flex flex-col gap-0.5">
                {result.interests.map((i) => <li key={i.key}>{i.label}: because the photo contains &ldquo;{i.because}&rdquo;</li>)}
              </ul>
            )}
            {chosen.length > 0 && (
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn-outline text-sm" onClick={() => { setAll(chosen); setSaved(true); }}>Use these as my interests</button>
                {saved && <span className="text-sm text-green-900" role="status">Saved. Your recommendations on Home and Explore now use these.</span>}
              </div>
            )}
          </section>

          {/* similar destinations */}
          <section className="flex flex-col gap-3" aria-labelledby="similar-heading">
            <h2 id="similar-heading" className="text-2xl font-bold">Similar destinations</h2>
            <Recommendations interests={chosen} showMap />
          </section>
        </>
      )}
    </div>
  );
}
