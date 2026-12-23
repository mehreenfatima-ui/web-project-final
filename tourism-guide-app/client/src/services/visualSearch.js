// Talks to the Python visual search server (visual_search_api/). Optional: set VITE_VISUAL_SEARCH_URL in client/.env to turn it on.
export const VISUAL_API = (import.meta.env.VITE_VISUAL_SEARCH_URL || "").replace(/\/+$/, "");
export const visualSearchEnabled = Boolean(VISUAL_API);

// Gallery pictures are served by the Python server, so their relative URLs need its address in front
export const galleryImageUrl = (path) => (/^https?:\/\//.test(path) ? path : `${VISUAL_API}${path}`);

// file: a picture (File or Blob). Returns { related_destinations, recommended_packages, visual_matches }.
export async function searchByImage(file, topK = 6) {
  const form = new FormData();
  form.append("file", file, "picture.jpg");
  let res;
  try {
    res = await fetch(`${VISUAL_API}/search-by-image?top_k=${topK}`, { method: "POST", body: form });
  } catch {
    throw new Error("Cannot reach the photo search server. Start it with: uvicorn main:app --port 8000 (inside visual_search_api).");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(typeof data?.detail === "string" ? data.detail : `The photo search failed (error ${res.status}).`);
  return data;
}
