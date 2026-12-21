import { db } from "../db/database.js";
import { toDestination } from "../db/mappers.js";

// Words that say what you do there, not where it is ("Baltit Fort visit" -> "baltit fort")
const GENERIC = new Set(["visit", "tour", "trip", "walk", "hike", "day", "session", "class", "jeep", "boating", "chairlift", "cable", "car",
  "and", "the", "of", "viewpoint", "view", "village", "shopping", "tasting", "evening", "hotel", "games", "food", "market", "bazaar", "river"]);

// Plain words for kinds of places: on their own they never identify a specific place ("Mosque" is not "Badshahi Mosque")
const PLACE_NOUNS = new Set(["fort", "lake", "mosque", "temple", "valley", "mountain", "mountains", "waterfall", "museum", "palace", "garden",
  "gardens", "bridge", "river", "shrine", "tomb", "castle", "plateau", "meadow", "peak", "park", "forest", "glacier", "beach", "hill", "hills",
  "monument", "market", "pass", "village", "city", "town", "tower", "church", "falls"]);

// Parts of each destination that people may name instead (a village, a pass, a lake...)
const AREAS = {
  "hunza-valley": ["hunza", "karimabad", "altit", "gulmit", "passu", "ganish", "duikar", "rakaposhi"],
  "swat-valley": ["swat", "mingora", "kalam", "fizagat", "matta", "jarogo", "malam", "jabba", "saidu", "mahodand", "ushu"],
  "naran-kaghan": ["naran", "kaghan", "shogran", "kiwai", "babusar", "lalazar", "batakundi", "lulusar", "balakot"],
  "lahore-fort-area": ["lahore", "badshahi", "shalimar", "anarkali", "minar"],
  skardu: ["skardu", "kachura", "shigar", "deosai", "satpara", "kharmang", "manthokha", "shangrila"],
  murree: ["murree", "patriata", "nathia", "galyat"],
  "neelum-valley": ["neelum", "keran", "sharda", "arang", "kutton", "kel", "muzaffarabad"],
  chitral: ["chitral", "kalash", "bumburet", "tirich", "rumbur", "birir"],
};

// Spelling variants of one famous lake
const normalize = (s) => s.toLowerCase()
  .replace(/\bsaif[\s-]*ul[\s-]*(malook|muluk|maluk|mulook)\b/g, "saiful malook")
  .replace(/\bsaiful[\s-]*(muluk|maluk|mulook)\b/g, "saiful malook");
const tokens = (s) => normalize(s).split(/[^a-z0-9]+/).filter(Boolean);
const core = (s) => tokens(s).filter((t) => !GENERIC.has(t));

// Is the shorter set of words completely inside the longer one? Needs 2+ words, or one long distinctive word (never a plain word like "mosque").
function overlap(a, b) {
  const [small, big] = a.length <= b.length ? [a, b] : [b, a];
  if (!small.length) return 0;
  if (small.length === 1 && (small[0].length < 6 || PLACE_NOUNS.has(small[0]))) return 0;
  return small.every((t) => big.includes(t)) ? small.length : 0;
}

// name = what the recognition service says it is, e.g. "Baltit Fort". Returns the app's matching activity or destination, or null.
export function matchLandmark(name) {
  if (typeof name !== "string" || name.trim().length < 3) return null;
  const q = core(name);
  if (!q.length) return null;

  const dests = db.prepare("SELECT * FROM destinations").all().map(toDestination);
  const destOf = (id) => { const d = dests.find((x) => x.id === id); return { id: d.id, name: d.name, slug: d.slug }; };

  // 1. an activity with the same name
  let best = null;
  for (const a of db.prepare("SELECT id, name, destination_id FROM places WHERE type = 'activity'").all()) {
    const size = overlap(q, core(a.name));
    if (size && (!best || size > best.size)) best = { size, a };
  }
  if (best) return { type: "activity", name: best.a.name, activityId: best.a.id, destination: destOf(best.a.destination_id) };

  // 2. a place or area inside a destination
  const words = tokens(name);
  for (const d of dests) {
    if ((AREAS[d.slug] ?? []).some((w) => words.includes(w))) return { type: "destination", name: d.name, destination: destOf(d.id) };
  }
  return null;
}
