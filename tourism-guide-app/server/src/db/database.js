// The whole database is ONE file inside the project: server/data/tourism.db
// It uses Node's built-in SQLite (node:sqlite), so there is nothing extra to install.
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// Optional: set DB_FILE in server/.env to store the file somewhere else
export const DB_FILE = process.env.DB_FILE
  ? path.resolve(process.env.DB_FILE)
  : path.resolve(here, "../../data/tourism.db");

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });

export const db = new DatabaseSync(DB_FILE);
db.exec("PRAGMA foreign_keys = ON;");

// Tables are created automatically the first time the server starts
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password   TEXT NOT NULL,              -- bcrypt HASH, never the real password
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  subject    TEXT NOT NULL DEFAULT 'General question',
  message    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS destinations (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  slug        TEXT NOT NULL UNIQUE,
  region      TEXT NOT NULL,
  description TEXT NOT NULL,
  tags        TEXT NOT NULL DEFAULT '[]', -- JSON list, e.g. ["Mountains","Lakes"]
  lat         REAL NOT NULL,
  lng         REAL NOT NULL,
  hotel_from  INTEGER,                    -- cheapest hotel per night (sample data)
  image       TEXT,                       -- optional own photo, overrides the Unsplash search
  image_query TEXT
);

-- hotel, restaurant, transport option or activity belonging to one destination
CREATE TABLE IF NOT EXISTS places (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  destination_id INTEGER NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  type           TEXT NOT NULL CHECK (type IN ('hotel', 'restaurant', 'transport', 'activity')),
  name           TEXT NOT NULL,
  location       TEXT,
  price          INTEGER NOT NULL CHECK (price >= 0),
  lat            REAL,
  lng            REAL,
  image          TEXT,
  image_query    TEXT,
  setting        TEXT CHECK (setting IN ('indoor', 'outdoor')),  -- activities only: suits rain (indoor) or fine weather (outdoor)
  interests      TEXT                                            -- activities only: JSON list such as ["lakes","boating"]
);
CREATE INDEX IF NOT EXISTS idx_places_destination ON places(destination_id);

CREATE TABLE IF NOT EXISTS packages (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  destination_id INTEGER NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  days           INTEGER NOT NULL CHECK (days >= 1),
  description    TEXT NOT NULL,
  itinerary      TEXT NOT NULL DEFAULT '[]', -- JSON list, one line per day
  meals_per_day  INTEGER NOT NULL DEFAULT 2
);
CREATE INDEX IF NOT EXISTS idx_packages_destination ON packages(destination_id);

-- A saved trip: one customized package for one group
CREATE TABLE IF NOT EXISTS trips (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  package_id     INTEGER NOT NULL REFERENCES packages(id),
  destination_id INTEGER NOT NULL REFERENCES destinations(id),
  title          TEXT NOT NULL,
  start_date     TEXT NOT NULL,              -- YYYY-MM-DD; end date = start + days - 1
  members        INTEGER NOT NULL DEFAULT 2 CHECK (members BETWEEN 1 AND 20),  -- people travelling (used for prices)
  budget         INTEGER NOT NULL DEFAULT 40000 CHECK (budget >= 0),          -- total group balance in PKR
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_trips_owner ON trips(owner_id);

-- App users who belong to a trip (the owner now; invited friends in the next step)
CREATE TABLE IF NOT EXISTS trip_members (
  trip_id   INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (trip_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_trip_members_user ON trip_members(user_id);

-- The hotel, restaurant, transport and activities chosen for a trip
CREATE TABLE IF NOT EXISTS trip_choices (
  trip_id  INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  place_id INTEGER NOT NULL REFERENCES places(id),
  PRIMARY KEY (trip_id, place_id)
);

-- The day-by-day plan of a trip is generated once, then adjusted (weather, swaps)
CREATE TABLE IF NOT EXISTS itineraries (
  trip_id INTEGER PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE,
  pace    TEXT NOT NULL DEFAULT 'max' CHECK (pace IN ('relaxed', 'max'))
);

-- Weather for each day of a trip (set by the owner for now; a live forecast can fill it later)
CREATE TABLE IF NOT EXISTS itinerary_days (
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day     INTEGER NOT NULL,
  weather TEXT NOT NULL DEFAULT 'sunny' CHECK (weather IN ('sunny', 'cloudy', 'rain')),
  PRIMARY KEY (trip_id, day)
);

-- One row per planned item with exact times
CREATE TABLE IF NOT EXISTS itinerary_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id       INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day           INTEGER NOT NULL,
  position      INTEGER NOT NULL,
  start_time    TEXT NOT NULL,                  -- HH:MM
  end_time      TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('meal', 'activity', 'fun', 'free', 'stay')),
  ref           TEXT,                           -- e.g. meal:lunch, filler:night
  title         TEXT NOT NULL,
  location      TEXT,
  setting       TEXT CHECK (setting IN ('indoor', 'outdoor')),
  place_id      INTEGER REFERENCES places(id),  -- the chosen activity, when there is one
  bonus         INTEGER NOT NULL DEFAULT 0,     -- extra "max fun" slot, hidden in Relaxed pace
  -- the next five columns hold the ORIGINAL plan while an item is adjusted, so it can be restored
  orig_title    TEXT,
  orig_location TEXT,
  orig_setting  TEXT,
  orig_kind     TEXT,
  orig_place_id INTEGER
);
CREATE INDEX IF NOT EXISTS idx_items_trip_day ON itinerary_items(trip_id, day, position);

-- Invite links: a friend opens /join/<code> to become a member of the trip
CREATE TABLE IF NOT EXISTS trip_invites (
  code       TEXT PRIMARY KEY,
  trip_id    INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked    INTEGER NOT NULL DEFAULT 0      -- 1 once a newer link replaces it
);
CREATE INDEX IF NOT EXISTS idx_invites_trip ON trip_invites(trip_id);

-- One row per vote. Hotel, restaurant and transport allow one vote each per member; activities allow several.
CREATE TABLE IF NOT EXISTS votes (
  trip_id    INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_id   INTEGER NOT NULL REFERENCES places(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (trip_id, user_id, place_id)
);
CREATE INDEX IF NOT EXISTS idx_votes_trip ON votes(trip_id);

-- A member "submits" their ballot when they are done voting
CREATE TABLE IF NOT EXISTS ballots (
  trip_id      INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (trip_id, user_id)
);

-- When the votes were last turned into the trip's package
CREATE TABLE IF NOT EXISTS vote_results (
  trip_id    INTEGER PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE,
  applied_at TEXT NOT NULL DEFAULT (datetime('now')),
  applied_by TEXT NOT NULL                    -- 'everyone' (all members voted) or 'owner' (applied early)
);

-- Extra costs added during the trip (medicine, food, souvenirs...). The package itself is not stored here:
-- it is calculated from the trip's chosen options.
CREATE TABLE IF NOT EXISTS expenses (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id    INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  subject    TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT 'other' CHECK (category IN ('medical', 'food', 'souvenirs', 'transport', 'tickets', 'other')),
  amount     INTEGER NOT NULL CHECK (amount > 0),          -- whole PKR
  paid_by    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  added_by   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  spent_on   TEXT NOT NULL,                                -- YYYY-MM-DD
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_expenses_trip ON expenses(trip_id);

-- What each person says they like (waterfalls, lakes...). Used to recommend destinations.
CREATE TABLE IF NOT EXISTS user_interests (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  interest TEXT NOT NULL,
  PRIMARY KEY (user_id, interest)
);

-- Weather forecasts from the free Open-Meteo service. One row per destination per day, kept for a few hours so the
-- service is not asked again and again (it also lets the itinerary show the forecast without waiting for the internet).
CREATE TABLE IF NOT EXISTS weather_cache (
  destination_id INTEGER NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  date           TEXT NOT NULL,            -- YYYY-MM-DD at the destination
  code           INTEGER,                  -- WMO weather code (0 clear ... 95 thunderstorm)
  temp_max       REAL,
  temp_min       REAL,
  rain_chance    INTEGER,                  -- highest chance of rain that day, in percent
  rain_mm        REAL,
  fetched_at     TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (destination_id, date)
);

-- Places found near a destination on OpenStreetMap (hotels, restaurants, sights), kept for days because they change slowly.
CREATE TABLE IF NOT EXISTS nearby_cache (
  destination_id INTEGER NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL,            -- hotel | restaurant | sight
  radius         INTEGER NOT NULL,         -- metres
  data           TEXT NOT NULL,            -- JSON list of places
  fetched_at     TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (destination_id, kind, radius)
);
`);

// Upgrade databases created before indoor/outdoor existed (keeps all existing data)
if (!db.prepare("PRAGMA table_info(places)").all().some((c) => c.name === "setting")) {
  db.exec("ALTER TABLE places ADD COLUMN setting TEXT CHECK (setting IN ('indoor', 'outdoor'))");
}
if (!db.prepare("PRAGMA table_info(places)").all().some((c) => c.name === "interests")) {
  db.exec("ALTER TABLE places ADD COLUMN interests TEXT");
}
