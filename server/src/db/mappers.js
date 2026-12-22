// Turns database rows (snake_case, JSON text) into the objects the website receives.

// Reads a JSON list stored as text. If the text is damaged it returns an empty list (and says so once in the terminal)
// instead of crashing every request that touches that row.
const warned = new Set();
function parseList(text, what) {
  try {
    const value = JSON.parse(text);
    if (Array.isArray(value)) return value;
  } catch { /* fall through */ }
  if (text !== null && text !== undefined && !warned.has(what)) {
    warned.add(what);
    console.warn(`Data problem: "${what}" holds damaged text in the database, so it is treated as empty. Re-seed with: npm run seed`);
  }
  return [];
}
export const toDestination = (r) => ({
  id: r.id,
  name: r.name,
  slug: r.slug,
  region: r.region,
  description: r.description,
  tags: parseList(r.tags, "destinations.tags"),
  lat: r.lat,
  lng: r.lng,
  hotelFrom: r.hotel_from,
  image: r.image,
  imageQuery: r.image_query,
});

export const toPlace = (r) => ({
  id: r.id,
  destinationId: r.destination_id,
  type: r.type,
  name: r.name,
  location: r.location,
  price: r.price,
  setting: r.setting,
  interests: r.interests ? parseList(r.interests, "places.interests") : [],
  lat: r.lat,
  lng: r.lng,
  image: r.image,
  imageQuery: r.image_query,
});

export const toPackage = (r) => ({
  id: r.id,
  destinationId: r.destination_id,
  title: r.title,
  days: r.days,
  description: r.description,
  itinerary: parseList(r.itinerary, "packages.itinerary"),
  mealsPerDay: r.meals_per_day,
});

export const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email });
