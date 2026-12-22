// npm run seed          resets the sample destinations, places and packages
// npm run seed:force    same, even when saved trips exist (they are deleted)
import "dotenv/config";
import { db, DB_FILE } from "../db/database.js";
import { seedDatabase } from "./seedDatabase.js";

const count = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
const force = process.argv.includes("--force");

if (count("trips") > 0 && !force) {
  console.log(`Seeding resets the sample data and would DELETE ${count("trips")} saved trip(s).`);
  console.log("Nothing was changed. To continue anyway run:  npm run seed:force");
  process.exit(1);
}

seedDatabase({ reset: true });
console.log(`Database file: ${DB_FILE}`);
console.log(`Loaded ${count("destinations")} destinations, ${count("places")} places, ${count("packages")} packages.`);
