import jwt from "jsonwebtoken";
import { db } from "../db/database.js";

const findById = db.prepare("SELECT id, name, email FROM users WHERE id = ?");

// Put this before any route that needs a logged-in user
export function protect(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Please log in." });

  try {
    const { id } = jwt.verify(token, process.env.JWT_SECRET);
    const user = Number.isInteger(id) ? findById.get(id) : null;
    if (!user) return res.status(401).json({ message: "Account not found." });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: "Session expired. Please log in again." });
  }
}
