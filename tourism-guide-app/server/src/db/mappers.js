// Turns database rows (snake_case, JSON text) into the objects the website receives.
export const toDestination = (r) => ({
  id: r.id,
  name: r.name,
  slug: r.slug,
  region: r.region,
  description: r.description,
  tags: JSON.parse(r.tags),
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
  interests: r.interests ? JSON.parse(r.interests) : [],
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
  itinerary: JSON.parse(r.itinerary),
  mealsPerDay: r.meals_per_day,
});

export const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email });
