// Turns one day's plan items into map stops, in the order the day happens.
// Items without a position (free time, transport) are skipped, never guessed.
// Items that directly follow each other at the SAME spot (check in, then breakfast at the hotel) become one stop.
export function buildStops(items) {
  const visits = [];
  let before = null; // the item just before this one in the day, placed or not
  for (const it of items) {
    const previous = before;
    before = it;
    if (it.lat == null || it.lng == null) continue;
    const last = visits.at(-1);
    // Only items that DIRECTLY follow each other at the same spot are one stop. A free-time slot in between (where we do not know
    // the position) breaks the stay: lunch, an afternoon out, then dinner at the same cafe are two visits, not one long one.
    const directlyAfter = previous && previous.lat === it.lat && previous.lng === it.lng;
    if (last && directlyAfter && last.lat === it.lat && last.lng === it.lng) { last.items.push(it); last.end = it.end; continue; }
    visits.push({ n: visits.length + 1, lat: it.lat, lng: it.lng, name: it.spot ?? it.title, type: it.spotType, start: it.start, end: it.end, items: [it] });
  }

  // One marker per place, numbered with every visit (the hotel is often visited several times a day)
  const byPlace = new Map();
  for (const v of visits) {
    const key = `${v.lat},${v.lng}`;
    const m = byPlace.get(key) ?? { key, lat: v.lat, lng: v.lng, name: v.name, type: v.type, numbers: [], visits: [] };
    m.numbers.push(v.n); m.visits.push(v);
    byPlace.set(key, m);
  }
  const markers = [...byPlace.values()].map((m) => ({
    ...m,
    label: m.numbers.length <= 3 ? m.numbers.join("/") : `${m.numbers[0]}\u2026${m.numbers.at(-1)}`,
  }));

  return {
    visits, markers,
    route: visits.map((v) => [v.lat, v.lng]),
    skipped: items.filter((it) => it.lat == null || it.lng == null).length,
  };
}
