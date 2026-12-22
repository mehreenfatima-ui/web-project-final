import { db } from "../db/database.js";
import { toPlace } from "../db/mappers.js";

export const destinationPlaces = (destinationId) =>
  db.prepare("SELECT * FROM places WHERE destination_id = ? ORDER BY price, id").all(destinationId).map(toPlace);

export const chosenPlaces = (tripId) =>
  db.prepare("SELECT p.* FROM trip_choices tc JOIN places p ON p.id = tc.place_id WHERE tc.trip_id = ? ORDER BY p.id")
    .all(tripId).map(toPlace);

export const selectionOf = (places) => ({
  hotel: places.find((p) => p.type === "hotel")?.id ?? null,
  restaurant: places.find((p) => p.type === "restaurant")?.id ?? null,
  transport: places.find((p) => p.type === "transport")?.id ?? null,
  activities: places.filter((p) => p.type === "activity").map((p) => p.id),
});

// Replaces the trip's chosen places and removes its itinerary (it is rebuilt from the new choices when opened)
export function writeChoices(tripId, placeIds) {
  db.prepare("DELETE FROM trip_choices WHERE trip_id = ?").run(tripId);
  const add = db.prepare("INSERT INTO trip_choices (trip_id, place_id) VALUES (?, ?)");
  placeIds.forEach((id) => add.run(tripId, id));
  db.prepare("DELETE FROM itinerary_items WHERE trip_id = ?").run(tripId);
  db.prepare("DELETE FROM itineraries WHERE trip_id = ?").run(tripId);
}
