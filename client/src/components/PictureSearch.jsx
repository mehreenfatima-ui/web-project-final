import { useCallback, useEffect, useRef, useState } from "react";
import DestinationCard from "./DestinationCard.jsx";
import MatchSummary from "./MatchSummary.jsx";
import MapView from "./MapView.jsx";
import { usePreferences } from "../context/PreferencesContext.jsx";
import { api } from "../services/api.js";
import { readPicture } from "../utils/picture.js";
import { analyzePicture } from "../utils/pictureAnalysis.js";
import { analyzeWithClip } from "../utils/clipClient.js";
import { buildConcepts, MODEL_DOWNLOAD_MB } from "../utils/visualConcepts.js";
import { scoreImage } from "../utils/clipScoring.js";
import VisualMatches from "./VisualMatches.jsx";
import { visualSearchEnabled } from "../services/visualSearch.js";

const LEVEL_TEXT = { strong: "strong guess", likely: "likely", possible: "possible" };
const CONSENT_KEY = "pictureAiConsent";
const hasConsent = () => { try { return localStorage.getItem(CONSENT_KEY) === "yes"; } catch { return false; } };
const wasSkipped = () => { try { return sessionStorage.getItem("pictureAiSkip") === "1"; } catch { return false; } };

// Choose, drop or paste a picture. Two steps, both inside the browser (nothing is uploaded):
//  1. an instant quick guess from colours and shapes
//  2. a smarter result from a free AI vision model (downloaded once, with the visitor's permission), which also finds destinations
//     that LOOK like the photo. If the model cannot run, the quick guess stays.
// The existing recommendations then list the destinations. The visitor can correct the interests at any time.
export default function PictureSearch() {
  const { taxonomy, replace } = usePreferences();
  const [status, setStatus] = useState("idle"); // idle | analyzing | done | error
  const [url, setUrl] = useState(null);
  const [analysis, setAnalysis] = useState(null);   // { method: "quick" | "ai", ... }
  const [interests, setInterests] = useState([]);
  const [picks, setPicks] = useState([]);           // destinations that look like the photo: [{ slug, name, text }]
  const [results, setResults] = useState([]);
  const [refining, setRefining] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [photo, setPhoto] = useState(null);     // the picture (a small JPEG) for the optional gallery search server
  const [ai, setAi] = useState({ state: "idle" });  // idle | offer | skipped | working | done | failed
  const inputRef = useRef(null);
  const photoRef = useRef(0);   // which photo we are on (answers for an older photo are ignored)
  const rankRef = useRef(0);    // which ranking request is the latest
  const urlRef = useRef(null);
  const job = useRef(null);     // the current photo for the AI model: { id, blob }
  const profiles = useRef(null);
  const touched = useRef(false); // the visitor changed the interests by hand: the AI must not overwrite them
  const interestsNow = useRef([]); // always the interests on screen right now (a plain variable would be an old copy inside the AI step)
  interestsNow.current = interests;

  const setPreview = (next) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = next; setUrl(next);
  };
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const rank = useCallback(async (keys, pickSlugs) => {
    const id = ++rankRef.current;
    if (!keys.length && !pickSlugs.length) { setResults([]); return; }
    setRefining(true);
    try {
      const query = new URLSearchParams();
      if (keys.length) query.set("interests", keys.join(","));
      if (pickSlugs.length) query.set("picks", pickSlugs.join(","));
      const data = await api(`/recommendations?${query}`);
      if (id === rankRef.current) setResults(data.recommendations);
    } catch (err) {
      if (id === rankRef.current) setError(err.message);
    } finally {
      if (id === rankRef.current) setRefining(false);
    }
  }, []);

  // ----- step 2: the AI model -----
  const runAi = useCallback(async (photoId) => {
    const current = job.current;
    if (!current || current.id !== photoId) return;
    setAi({ state: "working", phase: "preparing" });
    try {
      profiles.current ??= (await api("/visual-profiles")).destinations;
      const concepts = buildConcepts(profiles.current);
      const out = await analyzeWithClip(current.blob, concepts.all, (s) => photoId === photoRef.current && setAi((a) => ({ ...a, state: "working", ...s })));
      if (photoId !== photoRef.current) return;
      const vectors = new Map(concepts.all.map((t, i) => [t, out.vectors[i]]));
      const score = scoreImage(out.image, concepts, (t) => vectors.get(t));
      const known = new Set(taxonomy.map((t) => t.key));
      const keys = score.chosen.filter((k) => !known.size || known.has(k));
      const found = score.picks.map((p) => ({ slug: p.slug, name: p.name, text: p.text }));
      setAnalysis({ method: "ai", score, traits: [], guesses: [] });
      setPicks(found);
      setAi({ state: "done" });
      if (touched.current) { await rank(interestsNow.current, found.map((p) => p.slug)); return; } // keep the visitor's own choices
      setInterests(keys);
      await rank(keys, found.map((p) => p.slug));
    } catch (err) {
      if (photoId === photoRef.current) setAi({ state: "failed", message: err.message });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taxonomy, rank]);

  // ----- step 1: the quick guess -----
  const handleFile = useCallback(async (file) => {
    const id = ++photoRef.current;
    touched.current = false;
    setError(""); setSaved(false); setAnalysis(null); setResults([]); setPicks([]); setAi({ state: "idle" }); setStatus("analyzing");
    try {
      const { pixels, url: shown, blob } = await readPicture(file);
      if (id !== photoRef.current) { URL.revokeObjectURL(shown); return; }
      setPreview(shown);
      job.current = { id, blob };
      setPhoto(blob);
      const found = analyzePicture(pixels);
      const known = new Set(taxonomy.map((t) => t.key));
      const keys = found.guesses.filter((g) => g.picked && (!known.size || known.has(g.key))).map((g) => g.key);
      setAnalysis({ method: "quick", ...found }); setInterests(keys); setStatus("done");
      await rank(keys, []);
      if (id !== photoRef.current) return;
      if (hasConsent()) runAi(id);
      else setAi({ state: wasSkipped() ? "skipped" : "offer" });
    } catch (err) {
      if (id !== photoRef.current) return;
      setError(err.message); setStatus("error");
    }
  }, [taxonomy, rank, runAi]);

  // Ctrl+V of a screenshot or a copied picture
  useEffect(() => {
    const onPaste = (e) => {
      const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
      if (file) { e.preventDefault(); handleFile(file); }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleFile]);

  const toggle = (key) => {
    const next = interests.includes(key) ? interests.filter((k) => k !== key) : [...interests, key];
    touched.current = true;
    setInterests(next); setSaved(false); setError("");
    rank(next, picks.map((p) => p.slug));
  };

  const agree = () => { try { localStorage.setItem(CONSENT_KEY, "yes"); } catch { /* not saved: asked again next time */ } runAi(photoRef.current); };
  const notNow = () => { try { sessionStorage.setItem("pictureAiSkip", "1"); } catch { /* ignore */ } setAi({ state: "skipped" }); };

  const reset = () => {
    photoRef.current++; rankRef.current++; job.current = null;
    setStatus("idle"); setPhoto(null); setPreview(null); setAnalysis(null); setResults([]); setInterests([]); setPicks([]); setError(""); setSaved(false); setAi({ state: "idle" });
    if (inputRef.current) inputRef.current.value = "";
  };

  const onPick = (e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; };
  const onDrop = (e) => {
    e.preventDefault(); setDragging(false);
    const f = [...e.dataTransfer.files].find((x) => x.type.startsWith("image/"));
    if (f) handleFile(f); else setError("Drop an image file.");
  };

  const labelOf = (key) => taxonomy.find((t) => t.key === key)?.label ?? key;
  const isAi = analysis?.method === "ai";
  const score = isAi ? analysis.score : null;
  const guesses = analysis?.guesses ?? [];
  const pickBySlug = new Map(picks.map((p, i) => [p.slug, { ...p, closest: i === 0 }]));
  const mapPlaces = results.filter((r) => r.destination.lat != null)
    .map((r) => ({ id: r.destination.id, name: r.destination.name, lat: r.destination.lat, lng: r.destination.lng, subtitle: r.destination.region, link: `/destinations/${r.destination.slug}`, linkText: "View destination" }));

  const aiBusy = ai.state === "working";
  const progress = ai.phase === "downloading" ? `Downloading the AI model (first time only): ${ai.mb} of about ${MODEL_DOWNLOAD_MB} MB`
    : ai.phase === "thinking" ? "Looking at your picture with the AI model..." : "Preparing the AI model...";

  return (
    <div className="flex flex-col gap-5">
      {(status === "idle" || status === "error") && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`card flex flex-col items-center gap-3 text-center py-10 border-2 border-dashed ${dragging ? "border-brand bg-brand-light" : "border-gray-300"}`}
        >
          <p className="text-lg font-semibold">Drop a picture here</p>
          <p className="text-sm text-gray-600 max-w-md">
            Saw a place on Instagram, TikTok or Pinterest? Save or screenshot it, then add it here. You can also paste an image (Ctrl+V).
          </p>
          <button type="button" className="btn" onClick={() => inputRef.current?.click()}>Choose a picture</button>
          <input ref={inputRef} type="file" accept="image/*" className="sr-only" onChange={onPick} aria-label="Choose a picture" tabIndex={-1} />
          <p className="text-xs text-gray-500 max-w-md">
            {visualSearchEnabled
              ? "Your picture is looked at inside your browser. It is only sent to our photo search server if you press \"Search our photo gallery\"."
              : "Your picture stays on your device: it is looked at inside your browser and is never uploaded."}
          </p>
        </div>
      )}

      {error && <p role="alert" className="bg-red-50 border border-red-300 text-red-800 rounded-lg p-3 text-sm">{error}</p>}

      {status === "analyzing" && <p className="text-gray-600" role="status">Looking at your picture...</p>}

      {status === "done" && analysis && (
        <section className="card flex flex-col sm:flex-row gap-4" aria-live="polite">
          {url && <img src={url} alt="The picture you added" className="w-full sm:w-64 h-48 sm:h-auto max-h-72 object-cover rounded-lg shrink-0" />}
          <div className="flex flex-col gap-3 flex-1">
            <div>
              <h2 className="font-semibold text-lg">{isAi ? "What the AI model sees" : "What we noticed"}</h2>

              {isAi ? (
                <div className="text-sm text-gray-700 flex flex-col gap-1">
                  {score.notAPlace && <p>This does not look like a place or a travel activity (a selfie, a screenshot, a product...). Try a photo of scenery, a landmark or a local dish.</p>}
                  {!score.notAPlace && (
                    <p><span className="font-medium">Interests found: </span>
                      {score.chosen.length ? score.interests.filter((i) => score.chosen.includes(i.key)).map((i, n) => (
                        <span key={i.key}>{n > 0 && ", "}{labelOf(i.key)} <span className="text-gray-500">({LEVEL_TEXT[i.level]})</span></span>
                      )) : "none clearly. Tap the interests below to search."}
                    </p>
                  )}
                  {picks.length > 0 && (
                    <p><span className="font-medium">Looks most like: </span>
                      {picks.map((p, n) => <span key={p.slug}>{n > 0 && ", "}{p.name}{n === 0 && <span className="text-gray-500"> (closest)</span>}</span>)}
                    </p>
                  )}
                  <details className="mt-1">
                    <summary className="cursor-pointer text-brand">Show how the AI scored this picture</summary>
                    <div className="mt-2 text-xs text-gray-600 flex flex-col gap-2">
                      <p>Share of the vote for each interest (they compete with "not a place" sentences, which hold {Math.round(score.negativeShare * 100)}%):</p>
                      <ul className="flex flex-wrap gap-1">
                        {score.interests.map((i) => <li key={i.key} className="bg-gray-100 rounded-full px-2 py-1">{labelOf(i.key)} {Math.round(i.share * 100)}% (match {i.sim.toFixed(2)})</li>)}
                      </ul>
                      <p>How close each destination's description is (higher is closer):</p>
                      <ul className="flex flex-col gap-0.5">
                        {score.destinations.slice(0, 5).map((d) => <li key={d.slug}>{d.name}: {d.sim.toFixed(2)}, closest to "{d.text}"</li>)}
                      </ul>
                    </div>
                  </details>
                  <p className="text-xs text-gray-500 mt-1">Found by an AI model that runs on your device. It can still be wrong: tap interests to correct it.</p>
                </div>
              ) : (
                <>
                  {analysis.traits.length > 0 ? (
                    <ul className="text-sm text-gray-700 list-disc ml-5">
                      {analysis.traits.map((t) => <li key={t}>{t}</li>)}
                    </ul>
                  ) : (
                    <p className="text-sm text-gray-700">Nothing clear. This picture does not show a typical mountain, lake, waterfall, old building, food or market.</p>
                  )}
                  {guesses.length > 0 && (
                    <p className="text-sm mt-2">
                      <span className="font-medium">Our guess: </span>
                      {guesses.map((g, i) => (
                        <span key={g.key}>{i > 0 && ", "}{labelOf(g.key)} <span className="text-gray-500">({LEVEL_TEXT[g.level]})</span></span>
                      ))}
                    </p>
                  )}
                  <p className="text-xs text-gray-500 mt-2">
                    This is a quick guess from colours and shapes, not artificial intelligence, so it can be wrong. It cannot see hiking, boating, chairlifts,
                    viewpoints or adventure: tap those yourself.
                  </p>
                </>
              )}
            </div>

            {aiBusy && <p className="text-sm text-brand" role="status">{progress}</p>}
            {ai.state === "failed" && (
              <div role="alert" className="bg-amber-50 border border-amber-300 text-amber-900 rounded-lg p-3 text-sm flex flex-wrap items-center justify-between gap-2">
                <p className="flex-1 min-w-[12rem]">The AI model could not be used: {ai.message} The quick guess is still shown.</p>
                <button type="button" className="btn-outline text-sm" onClick={() => runAi(photoRef.current)}>Try again</button>
              </div>
            )}

            <div>
              <p className="text-sm font-medium mb-1">Interests to search <span className="font-normal text-gray-500">(tap to add or remove)</span></p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Interests to search">
                {taxonomy.map((i) => (
                  <button
                    key={i.key} type="button" aria-pressed={interests.includes(i.key)} onClick={() => toggle(i.key)}
                    className={`px-3 py-1.5 rounded-full text-sm ${interests.includes(i.key) ? "bg-brand text-white" : "bg-brand-light text-brand-dark"}`}
                  >
                    {i.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 mt-auto">
              <button type="button" className="btn-outline text-sm" disabled={!interests.length || saved} onClick={() => { replace(interests); setSaved(true); }}>
                {saved ? "Saved to your interests" : "Use these as my interests"}
              </button>
              <button type="button" className="btn-outline text-sm" onClick={reset}>Try another picture</button>
              {ai.state === "skipped" && <button type="button" className="btn-outline text-sm" onClick={() => setAi({ state: "offer" })}>Use the AI model</button>}
            </div>
          </div>
        </section>
      )}

      {status === "done" && visualSearchEnabled && photo && <VisualMatches key={url} photo={photo} />}

      {status === "done" && ai.state === "offer" && (
        <section className="card flex flex-col gap-3" aria-labelledby="ai-offer-heading">
          <h2 id="ai-offer-heading" className="font-semibold text-lg">Want a smarter result?</h2>
          <p className="text-sm text-gray-700">
            The quick guess above only looks at colours and shapes. A free AI vision model can recognise lakes, forts, waterfalls, food, hiking and more,
            and find destinations that <em>look like</em> your picture. It runs on your device, so your picture is still never uploaded.
          </p>
          <p className="text-sm text-gray-700">
            The first time, your browser downloads the model once: about {MODEL_DOWNLOAD_MB} MB (use Wi-Fi if you can). It keeps it, so the next pictures are quick.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn text-sm" onClick={agree}>Download and use the AI model</button>
            <button type="button" className="btn-outline text-sm" onClick={notNow}>Not now</button>
          </div>
        </section>
      )}

      {status === "done" && !interests.length && !picks.length && !(isAi && score.notAPlace) && (
        <p className="text-sm text-gray-600">Tap one or more interests above to see destinations.</p>
      )}
      {status === "done" && (interests.length > 0 || picks.length > 0) && !results.length && !refining && !error && (
        <p className="text-sm text-gray-600">No destination matches these interests yet. Try removing one.</p>
      )}

      {status === "done" && results.length > 0 && (
        <section className="flex flex-col gap-4" aria-live="polite">
          <h2 className="text-2xl font-bold">Places that feel like this</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((r) => {
              const pick = pickBySlug.get(r.destination.slug);
              return (
                <DestinationCard key={r.destination.id} destination={r.destination}>
                  {pick && (
                    <p className="text-sm bg-brand-light text-brand-dark rounded-lg p-3">
                      <span className="font-semibold">Looks like your picture: </span>
                      {pick.closest ? "the closest match" : "also a close match"}, similar to "{pick.text}".
                    </p>
                  )}
                  <MatchSummary rec={r} />
                </DestinationCard>
              );
            })}
          </div>
          {mapPlaces.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-semibold">Where they are</h3>
              <MapView places={mapPlaces} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
