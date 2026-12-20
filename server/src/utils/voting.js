// Turns votes into a package.  counts = Map(placeId -> number of votes)

// A 3-day trip has 5 activity slots (morning + afternoon on days 1 and 2, morning on the last day)
export const activitySlots = (days) => (days > 1 ? 2 * days - 1 : 2);

// Hotel, restaurant and transport: the option with the most votes wins (ties go to the cheaper one).
// Activities: those with votes, most votes first (ties: cheaper first), up to the number of slots.
// A category nobody voted in keeps what the trip already had.
export function tallyWinners({ places, counts, slots, current }) {
  const n = (id) => counts.get(id) ?? 0;
  const rank = (a, b) => n(b.id) - n(a.id) || a.price - b.price || a.id - b.id;
  const best = (type) => places.filter((p) => p.type === type && n(p.id) > 0).sort(rank)[0]?.id ?? null;
  const acts = places.filter((p) => p.type === "activity" && n(p.id) > 0).sort(rank).slice(0, slots).map((p) => p.id);
  return {
    hotel: best("hotel") ?? current.hotel ?? null,
    restaurant: best("restaurant") ?? current.restaurant ?? null,
    transport: best("transport") ?? current.transport ?? null,
    activities: acts.length ? acts : [...current.activities],
  };
}
