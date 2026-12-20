// Fetches one landscape photo per search text and caches it in localStorage,
// so each query is only requested once (demo mode allows 50 requests per hour).
const KEY = import.meta.env.VITE_UNSPLASH_ACCESS_KEY;
const UTM = "?utm_source=tourism_guide&utm_medium=referral";

export async function getPhoto(query) {
  if (!KEY || !query) return null;

  const cacheKey = "unsplash:" + query.toLowerCase();
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch {}

  try {
    const url =
      "https://api.unsplash.com/search/photos?per_page=1&orientation=landscape&query=" + encodeURIComponent(query);
    const res = await fetch(url, { headers: { Authorization: `Client-ID ${KEY}`, "Accept-Version": "v1" } });
    if (!res.ok) return null;
    const first = (await res.json()).results?.[0];
    if (!first) return null;

    // Unsplash requires crediting the photographer and Unsplash with links
    const photo = {
      url: first.urls.regular,
      credit: { name: first.user.name, profile: first.user.links.html + UTM, link: first.links.html + UTM },
    };
    try { localStorage.setItem(cacheKey, JSON.stringify(photo)); } catch {}
    return photo;
  } catch {
    return null;
  }
}
