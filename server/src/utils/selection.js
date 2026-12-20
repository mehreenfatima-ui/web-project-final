// Reading and checking "which hotel / restaurant / transport / activities" input.

// A missing value means "none"; otherwise a whole number or a string of digits
export function parseId(v) {
  if (v === undefined || v === null || v === "") return { ok: true, value: null };
  if (Number.isInteger(v) && v > 0) return { ok: true, value: v };
  if (typeof v === "string" && /^\d+$/.test(v)) return { ok: true, value: Number(v) };
  return { ok: false };
}

// body: { hotel, restaurant, transport, activities: [] }; destPlaces: every place of the trip's destination.
// Every chosen place must belong to the destination and be the right kind.
export function readSelection(body, destPlaces) {
  const byId = new Map(destPlaces.map((p) => [p.id, p]));
  const ids = [];
  const selection = { hotel: null, restaurant: null, transport: null, activities: [] };

  for (const type of ["hotel", "restaurant", "transport"]) {
    const r = parseId(body[type]);
    if (!r.ok || (r.value !== null && byId.get(r.value)?.type !== type)) return { error: "Invalid selection." };
    selection[type] = r.value;
    if (r.value !== null) ids.push(r.value);
  }

  const acts = body.activities === undefined ? [] : body.activities;
  if (!Array.isArray(acts) || acts.length > 50) return { error: "Invalid selection." };
  for (const a of acts) {
    const r = parseId(a);
    if (!r.ok || r.value === null || byId.get(r.value)?.type !== "activity") return { error: "Invalid selection." };
    if (!ids.includes(r.value)) { ids.push(r.value); selection.activities.push(r.value); }
  }
  return { placeIds: ids, selection };
}
