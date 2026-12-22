import { db } from "../db/database.js";
import { destinations } from "./seedData.js";
import { itineraries } from "./packageData.js";
import { activityInterests } from "./interestData.js";

const interestsJson = (name) => JSON.stringify(activityInterests[name] ?? []);

// Spreads sample markers around the destination (approximate positions)
const coords = (d, i) => [
  +(d.lat + (i - 1) * 0.008).toFixed(4),
  +(d.lng + (i % 2 ? 0.01 : -0.01)).toFixed(4),
];

// reset = true wipes destinations, places, packages AND saved trips first (users and messages are kept)
export function seedDatabase({ reset = false } = {}) {
  const addDestination = db.prepare(
    `INSERT INTO destinations (name, slug, region, description, tags, lat, lng, hotel_from, image_query)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const addPlace = db.prepare(
    `INSERT INTO places (destination_id, type, name, location, price, lat, lng, image_query, setting, interests)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const addPackage = db.prepare(
    `INSERT INTO packages (destination_id, title, days, description, itinerary, meals_per_day)
     VALUES (?, ?, ?, ?, ?, 2)`
  );

  db.exec("BEGIN");
  try {
    if (reset) {
      db.exec(`DELETE FROM trips; DELETE FROM packages; DELETE FROM places; DELETE FROM destinations;
               DELETE FROM sqlite_sequence WHERE name IN ('packages', 'places', 'destinations');`);
    }

    for (const d of destinations) {
      const destId = Number(
        addDestination.run(
          d.name, d.slug, d.region, d.description, JSON.stringify(d.tags), d.lat, d.lng,
          Math.min(...d.hotels.map((h) => h[1])), d.imageQuery
        ).lastInsertRowid
      );

      const rows = [
        ...d.hotels.map((r, i) => ["hotel", r, i, true]),
        ...d.restaurants.map((r, i) => ["restaurant", r, i, true]),
        ...d.transport.map((r, i) => ["transport", r, i, false]), // transport has no map position
        ...d.activities.map((r, i) => ["activity", r, i, true]),
      ];
      for (const [type, [name, price, imageQuery, location, setting], i, withCoords] of rows) {
        const [lat, lng] = withCoords ? coords(d, i) : [null, null];
        addPlace.run(destId, type, name, location, price, lat, lng, imageQuery, setting ?? null, type === "activity" ? interestsJson(name) : null);
      }

      const [three, five] = itineraries[d.slug];
      addPackage.run(destId, `${d.name} 3-Day Getaway`, 3,
        `A short ${d.name} trip that covers the main highlights.`, JSON.stringify(three));
      addPackage.run(destId, `${d.name} 5-Day Explorer`, 5,
        `A relaxed ${d.name} trip with extra time for viewpoints, local food and free exploring.`, JSON.stringify(five));
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

// For databases that already exist: adds any missing sample activities and fills in indoor/outdoor and interests.
// Never deletes anything, so saved trips are safe. Runs every time the server starts.
export function syncActivities() {
  const findDest = db.prepare("SELECT id FROM destinations WHERE slug = ?");
  const findPlace = db.prepare("SELECT id, setting, interests FROM places WHERE destination_id = ? AND type = 'activity' AND name = ?");
  const setInterests = db.prepare("UPDATE places SET interests = ? WHERE id = ?");
  const setSetting = db.prepare("UPDATE places SET setting = ? WHERE id = ?");
  const addPlace = db.prepare(
    `INSERT INTO places (destination_id, type, name, location, price, lat, lng, image_query, setting, interests)
     VALUES (?, 'activity', ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  let changed = 0;
  db.exec("BEGIN");
  try {
    for (const d of destinations) {
      const dest = findDest.get(d.slug);
      if (!dest) continue;
      d.activities.forEach(([name, price, imageQuery, location, setting], i) => {
        const row = findPlace.get(dest.id, name);
        if (!row) {
          const [lat, lng] = coords(d, i);
          addPlace.run(dest.id, name, location, price, lat, lng, imageQuery, setting, interestsJson(name));
          changed++;
        } else {
          if (!row.setting) { setSetting.run(setting, row.id); changed++; }
          if (row.interests === null) { setInterests.run(interestsJson(name), row.id); changed++; }
        }
      });
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return changed;
}
