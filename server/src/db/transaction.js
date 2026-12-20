import { db } from "./database.js";

// Runs fn inside a transaction: everything is saved together, or nothing is
export function transaction(fn) {
  db.exec("BEGIN");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
