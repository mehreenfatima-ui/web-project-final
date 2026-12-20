// Builds the picture path for a destination or a place.
// Pictures live in server/images/destinations/<slug>.jpg and server/images/places/<name-with-dashes>.jpg
// If the database row has its own `image`, that wins. A missing file falls back to Unsplash / gradient (see SmartImage).
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export const destinationImage = (d) => d.image || `/images/destinations/${d.slug}.jpg`;
export const placeImage = (p) => p.image || `/images/places/${slugify(p.name)}.jpg`;
