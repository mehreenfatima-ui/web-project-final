// Places near a destination from OpenStreetMap, using the free Overpass API (NO KEY).
// Rules of the public service we follow: identify ourselves with a User-Agent, never send more than about one request per second,
// cache the answers, and credit "OpenStreetMap contributors" (the data is under the ODbL licence).
// Only coordinates go out. No user data is sent.
export const ATTRIBUTION = "Place data from OpenStreetMap contributors (ODbL)";
export const ATTRIBUTION_URL = "https://www.openstreetmap.org/copyright";
export const RADIUS = { min: 1000, max: 20000, default: 5000 };

export class OverpassError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

// What to look for. Only places that have a name are returned.
export const KINDS = {
  hotel: { label: "Hotels and guesthouses", filters: ['["tourism"~"^(hotel|guest_house|hostel|motel|resort|chalet)$"]'] },
  restaurant: { label: "Restaurants and cafes", filters: ['["amenity"~"^(restaurant|cafe|fast_food)$"]'] },
  sight: {
    label: "Sights",
    filters: [
      '["tourism"~"^(attraction|viewpoint|museum|gallery)$"]',
      '["historic"~"^(fort|castle|monument|archaeological_site|ruins|memorial)$"]',
      '["waterway"="waterfall"]',
      '["natural"="hot_spring"]',
    ],
  },
};

// Overpass QL. Only numbers we computed are put into it (no text from visitors), so it cannot be tampered with.
export function buildQuery(kind, lat, lng, radius, limit = 200) {
  const filters = KINDS[kind].filters;
  const around = `(around:${Math.round(radius)},${lat.toFixed(5)},${lng.toFixed(5)})`;
  return `[out:json][timeout:25];\n(\n${filters.map((f) => `  nwr${f}["name"]${around};`).join("\n")}\n);\nout tags center qt ${limit};`;
}

const R = 6371;
const rad = (d) => (d * Math.PI) / 180;
export function distanceKm(aLat, aLng, bLat, bLng) {
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const pretty = (v) => (typeof v === "string" && v ? v.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : null);
const clean = (v, max = 120) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const safeUrl = (v) => (typeof v === "string" && /^https?:\/\/[^\s<>"']+$/i.test(v.trim()) ? v.trim().slice(0, 200) : null); // never javascript: etc.

// Turns the raw Overpass answer into a short, safe, sorted list: [{ id, name, type, lat, lng, distanceKm, ... }]
export function parseElements(json, center, limit = 40) {
  const elements = Array.isArray(json?.elements) ? json.elements : [];
  const found = [];
  for (const el of elements) {
    const t = el?.tags;
    const lat = Number(el?.lat ?? el?.center?.lat), lng = Number(el?.lon ?? el?.center?.lon);
    const name = clean(t?.["name:en"] || t?.name);
    if (!t || !name || !Number.isFinite(lat) || !Number.isFinite(lng) || !["node", "way", "relation"].includes(el.type)) continue;
    found.push({
      id: `${el.type}/${el.id}`,
      name,
      type: pretty(t.tourism || t.amenity || t.historic || (t.waterway === "waterfall" ? "waterfall" : null) || t.natural) ?? "Place",
      lat, lng,
      distanceKm: Math.round(distanceKm(center.lat, center.lng, lat, lng) * 10) / 10,
      cuisine: clean(t.cuisine, 60) || null,
      stars: /^[1-5]$/.test(t.stars ?? "") ? Number(t.stars) : null,
      phone: clean(t.phone || t["contact:phone"], 40) || null,
      website: safeUrl(t.website || t["contact:website"]),
      openingHours: clean(t.opening_hours, 100) || null,
    });
  }
  found.sort((a, b) => a.distanceKm - b.distanceKm || a.name.localeCompare(b.name));
  // OpenStreetMap often maps one place twice (a point and its building). Same name within 150 m = one place:
  // keep the nearer entry and fill in any detail (phone, opening hours...) that only the other entry has.
  const out = [];
  for (const p of found) {
    const twin = out.find((q) => q.name.toLowerCase() === p.name.toLowerCase() && distanceKm(q.lat, q.lng, p.lat, p.lng) < 0.15);
    if (!twin) { out.push(p); continue; }
    for (const key of ["cuisine", "stars", "phone", "website", "openingHours"]) if (twin[key] === null) twin[key] = p[key];
  }
  return out.slice(0, limit);
}

// ---------- polite requests: one at a time, with a gap, identical requests shared ----------
let queue = Promise.resolve();
let lastAt = 0;
const inflight = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function schedule(fn, gapMs = 1100) {
  const run = queue.then(async () => {
    const wait = lastAt + gapMs - Date.now();
    if (wait > 0) await sleep(wait);
    try { return await fn(); } finally { lastAt = Date.now(); }
  });
  queue = run.catch(() => {});
  return run;
}

export function shared(key, start) {
  if (inflight.has(key)) return inflight.get(key);
  const p = start().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export async function runQuery(query, { fetchImpl = fetch, env = process.env } = {}) {
  const url = env.OVERPASS_URL || "https://overpass-api.de/api/interpreter";
  const agent = `TourismGuideApp/1.0 (student project${env.CONTACT_EMAIL ? `; ${env.CONTACT_EMAIL}` : ""})`;
  const gap = Number(env.OVERPASS_GAP_MS) >= 0 && env.OVERPASS_GAP_MS !== undefined ? Number(env.OVERPASS_GAP_MS) : 1100;
  return schedule(async () => {
    let res;
    try {
      res = await fetchImpl(url, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": agent, accept: "application/json" },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(35_000),
      });
    } catch (err) {
      console.error("Nearby places: could not reach Overpass:", err.name, err.message);
      throw new OverpassError(502, "Could not reach the map data service. Check the server's internet connection.", "network");
    }
    if (res.status === 429 || res.status === 504) throw new OverpassError(503, "The map data service is busy. Please try again in a minute.", "busy");
    if (!res.ok) {
      console.error("Nearby places: Overpass answered", res.status, (await res.text().catch(() => "")).slice(0, 200));
      throw new OverpassError(502, "The map data service could not answer right now.", "upstream");
    }
    const json = await res.json().catch(() => null);
    if (!json || !Array.isArray(json.elements)) throw new OverpassError(502, "The map data service sent an answer we could not read.", "unreadable");
    return json;
  }, gap);
}
