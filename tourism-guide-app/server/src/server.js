import "./config/bootstrap.js"; // 1. checks Node.js, and creates server/.env with a JWT_SECRET if it is missing
import "dotenv/config";         // 2. loads server/.env (must come before anything reads process.env)
import app from "./app.js";
import { db, DB_FILE } from "./db/database.js";
import { seedDatabase, syncActivities } from "./seed/seedDatabase.js";

const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET) {
  console.error("Missing JWT_SECRET. Set it in the environment of your hosting service (see server/.env.example).");
  process.exit(1);
}

// First run: fill an empty database with the sample destinations
if (Number(db.prepare("SELECT COUNT(*) AS n FROM destinations").get().n) === 0) {
  seedDatabase();
  console.log("Sample destinations loaded.");
}

// Existing database from an earlier step: add the indoor/outdoor activities without touching anything else
const added = syncActivities();
if (added) console.log(`Updated ${added} sample activities (indoor and outdoor).`);

console.log(`Database file: ${DB_FILE}`);

const server = app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}  (check: http://localhost:${PORT}/api/health)`));
server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`\nPort ${PORT} is already in use. Probably another copy of this server is still running.\n` +
      `Close the other terminal (or press Ctrl+C in it), or change PORT in server/.env (and the proxy in client/vite.config.js).\n`);
    process.exit(1);
  }
  throw err;
});
process.on("unhandledRejection", (reason) => console.error("Unhandled problem:", reason));
