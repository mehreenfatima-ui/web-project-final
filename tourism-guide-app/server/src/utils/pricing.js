// All price rules for a package live here (the website only displays the result).
//   hotel      = price x rooms x nights      (2 people share a room)
//   food       = price x members x days x mealsPerDay
//   transport  = price x days                (one vehicle for the whole group)
//   activities = price x members             (one time)

// Cheapest hotel, restaurant and transport, plus the first 3 listed activities
export function defaultSelection(places) {
  const cheapest = (type) =>
    [...places.filter((p) => p.type === type)].sort((a, b) => a.price - b.price)[0]?.id;
  return {
    hotel: cheapest("hotel"),
    restaurant: cheapest("restaurant"),
    transport: cheapest("transport"),
    activities: places
      .filter((p) => p.type === "activity")
      .sort((a, b) => a.id - b.id)
      .slice(0, 3)
      .map((p) => p.id),
  };
}

export function calcQuote(pkg, places, sel, members) {
  const byId = new Map(places.map((p) => [String(p.id), p]));
  const pick = (id, type) => {
    const p = byId.get(String(id));
    return p && p.type === type ? p : null; // ignore ids that are not the right kind of place
  };

  const nights = Math.max(pkg.days - 1, 0);
  const rooms = Math.ceil(members / 2);
  const hotel = pick(sel.hotel, "hotel");
  const restaurant = pick(sel.restaurant, "restaurant");
  const transport = pick(sel.transport, "transport");
  const activities = (sel.activities || []).map((id) => pick(id, "activity")).filter(Boolean);

  const lines = [
    {
      label: "Accommodation",
      detail: hotel ? `${hotel.name}: ${rooms} room(s) x ${nights} night(s)` : "Not selected",
      amount: hotel ? hotel.price * rooms * nights : 0,
    },
    {
      label: "Food",
      detail: restaurant ? `${restaurant.name}: ${pkg.mealsPerDay} meals/day x ${members} people x ${pkg.days} days` : "Not selected",
      amount: restaurant ? restaurant.price * members * pkg.days * pkg.mealsPerDay : 0,
    },
    {
      label: "Transport",
      detail: transport ? `${transport.name} x ${pkg.days} days` : "Not selected",
      amount: transport ? transport.price * pkg.days : 0,
    },
    {
      label: "Activities",
      detail: activities.length ? `${activities.length} activity(ies) x ${members} people` : "None selected",
      amount: activities.reduce((s, a) => s + a.price, 0) * members,
    },
  ];

  const total = lines.reduce((s, l) => s + l.amount, 0);
  return { lines, total, perPerson: Math.round(total / members), members };
}

// Price shown on cards: default selection for 2 people
export const startingPrice = (pkg, places) => calcQuote(pkg, places, defaultSelection(places), 2).total;

// What ONE chosen place adds to the trip total (the same rules as calcQuote)
export function itemCost(pkg, members, place) {
  const nights = Math.max(pkg.days - 1, 0);
  const rooms = Math.ceil(members / 2);
  switch (place.type) {
    case "hotel": return place.price * rooms * nights;
    case "restaurant": return place.price * members * pkg.days * pkg.mealsPerDay;
    case "transport": return place.price * pkg.days;
    default: return place.price * members; // activity
  }
}
