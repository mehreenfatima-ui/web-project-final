import { db } from "../db/database.js";
import { transaction } from "../db/transaction.js";
import { toDestination, toPlace } from "../db/mappers.js";
import { withPackages } from "./destinationController.js";
import { INTERESTS, INTEREST_KEYS, LABELS, TAG_INTERESTS, parseInterestList } from "../utils/interests.js";
import { VISUAL_PROFILES } from "../seed/visualProfiles.js";

// Every destination with its activities
export function loadCatalog() {
  const acts = db.prepare("SELECT * FROM places WHERE type = 'activity' ORDER BY id").all().map(toPlace);
  return db.prepare("SELECT * FROM destinations ORDER BY name").all().map(toDestination)
    .map((d) => ({ ...d, acts: acts.filter((a) => a.destinationId === d.id) }));
}

// Does this destination offer this interest? Through its activities, or through its own tags.
function coverage(dest, key) {
  const matching = dest.acts.filter((a) => a.interests.includes(key));
  const viaTag = dest.tags.some((t) => TAG_INTERESTS[t.toLowerCase()] === key);
  return { matching, viaTag, covered: matching.length > 0 || viaTag };
}

const slimActivity = (a) => ({ id: a.id, name: a.name, location: a.location, setting: a.setting, price: a.price, lat: a.lat, lng: a.lng });

// GET /api/interests  -> the choices, with how many destinations offer each
export function listInterests(req, res, next) {
  try {
    const catalog = loadCatalog();
    res.json({
      interests: INTERESTS.map((i) => ({ ...i, destinations: catalog.filter((d) => coverage(d, i.key).covered).length })),
    });
  } catch (err) { next(err); }
}

// Reads "swat-valley,hunza-valley" from a web address: up to 3 destination slugs, best first.
export function parsePickList(value) {
  if (typeof value !== "string") return [];
  return [...new Set(value.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean))].slice(0, 3);
}

// Ranks destinations for a list of interests. `picks` (optional) are destination slugs suggested by something else, best first
// (the picture search suggests destinations that LOOK like the photo). A pick counts a little less than one matched interest:
// it breaks ties and lifts a destination that fits the look, and it is included even when no interest matches, but it never
// beats a destination that really covers more of the chosen interests.
export function buildRecommendations(selected, picks = []) {
  if (!selected.length && !picks.length) return [];
  const boost = new Map(picks.map((slug, i) => [slug, [4, 3, 2][i] ?? 1]));

  const ranked = loadCatalog()
    .map((d) => {
      const per = selected.map((key) => ({ key, ...coverage(d, key) }));
      const ids = new Set(per.flatMap((p) => p.matching.map((a) => a.id)));
      const matched = per.filter((p) => p.covered).length;
      const bonus = boost.get(d.slug) ?? 0;
      return { d, per, matched, bonus, score: matched * 10 + bonus, activityCount: ids.size };
    })
    .filter((r) => r.matched > 0 || r.bonus > 0)
    // best score first, then the most matching activities, then A to Z
    .sort((a, b) => b.score - a.score || b.activityCount - a.activityCount || a.d.name.localeCompare(b.d.name));

  const withPrices = withPackages(ranked.map((r) => {
    const { acts, ...dest } = r.d;
    return dest;
  }));
  const byId = new Map(withPrices.map((d) => [d.id, d]));

  return ranked.map((r) => {
    const matchedPlaces = [...new Map(r.per.flatMap((p) => p.matching).map((a) => [a.id, a])).values()];
    return {
      destination: byId.get(r.d.id),
      fit: { matched: r.matched, total: selected.length },
      interests: r.per.map((p) => ({
        key: p.key,
        label: LABELS[p.key],
        covered: p.covered,
        viaTag: p.viaTag && p.matching.length === 0, // known for it, but no listed activity
        activities: p.matching.slice(0, 3).map(slimActivity),
      })),
      matchedPlaces: matchedPlaces.map(slimActivity),
    };
  });
}

// GET /api/recommendations?interests=waterfalls,lakes&picks=swat-valley
// Destinations that offer the most of what you picked, with the activities and places that match.
export function getRecommendations(req, res, next) {
  try {
    const selected = parseInterestList(req.query.interests);
    const picks = parsePickList(req.query.picks);
    res.json({ interests: selected, recommendations: buildRecommendations(selected, picks) });
  } catch (err) { next(err); }
}

// GET /api/visual-profiles -> what each destination looks like, for the picture search's AI model to compare a photo with
export function getVisualProfiles(req, res, next) {
  try {
    const clean = (t) => (typeof t === "string" ? t.replace(/\s+/g, " ").trim().slice(0, 200) : "");
    const destinations = loadCatalog().map((d) => {
      const written = (VISUAL_PROFILES[d.slug] ?? []).map(clean).filter(Boolean);
      const prompts = written.length ? written
        : [`${d.name}, ${d.region}, Pakistan`, ...(d.tags.length ? [`${d.tags.join(" and ").toLowerCase()} scenery in ${d.name}`] : []), clean(d.description).slice(0, 150)].filter(Boolean);
      return { slug: d.slug, name: d.name, prompts: prompts.slice(0, 8) };
    });
    res.set?.("Cache-Control", "public, max-age=3600");
    res.json({ destinations });
  } catch (err) { next(err); }
}

// GET /api/me/preferences
export function getPreferences(req, res, next) {
  try {
    const rows = db.prepare("SELECT interest FROM user_interests WHERE user_id = ?").all(req.user.id).map((r) => r.interest);
    res.json({ interests: INTEREST_KEYS.filter((k) => rows.includes(k)) });
  } catch (err) { next(err); }
}

// PUT /api/me/preferences   { interests: ["lakes", "waterfalls"] }  (replaces the saved list)
export function setPreferences(req, res, next) {
  try {
    const list = req.body.interests;
    if (!Array.isArray(list) || list.length > INTEREST_KEYS.length || !list.every((k) => typeof k === "string" && INTEREST_KEYS.includes(k))) {
      return res.status(400).json({ message: "Choose interests from the list." });
    }
    const unique = [...new Set(list)];
    transaction(() => {
      db.prepare("DELETE FROM user_interests WHERE user_id = ?").run(req.user.id);
      const add = db.prepare("INSERT INTO user_interests (user_id, interest) VALUES (?, ?)");
      unique.forEach((k) => add.run(req.user.id, k));
    });
    res.json({ interests: INTEREST_KEYS.filter((k) => unique.includes(k)) });
  } catch (err) { next(err); }
}
