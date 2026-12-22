// What a traveller can say they like. Destinations are matched against these.
export const INTERESTS = [
  { key: "mountains", label: "Mountains" },
  { key: "lakes", label: "Lakes" },
  { key: "waterfalls", label: "Waterfalls" },
  { key: "hiking", label: "Hiking" },
  { key: "chairlifts", label: "Chairlifts" },
  { key: "boating", label: "Boating" },
  { key: "viewpoints", label: "Scenic viewpoints" },
  { key: "adventure", label: "Jeep adventures" },
  { key: "heritage", label: "Heritage and culture" },
  { key: "food", label: "Local food" },
  { key: "shopping", label: "Shopping and crafts" },
];
export const INTEREST_KEYS = INTERESTS.map((i) => i.key);
export const LABELS = Object.fromEntries(INTERESTS.map((i) => [i.key, i.label]));

// A destination's own tags also count as interests (even if no activity is tagged with them)
export const TAG_INTERESTS = { mountains: "mountains", lakes: "lakes", heritage: "heritage" };

// Reads "waterfalls,lakes" from a web address. Anything unknown is ignored; always returns a clean list.
export function parseInterestList(value) {
  if (typeof value !== "string") return [];
  return [...new Set(value.split(",").map((s) => s.trim()).filter((s) => INTEREST_KEYS.includes(s)))];
}
