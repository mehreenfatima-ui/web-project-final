import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { db } from "../db/database.js";
import { publicUser } from "../db/mappers.js";

const findByEmail = db.prepare("SELECT * FROM users WHERE email = ?");
const addUser = db.prepare("INSERT INTO users (name, email, password) VALUES (?, ?, ?)");

const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const signToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });

// typeof checks also stop non-text values being sent in place of text
function validateRegister({ name, email, password }) {
  if (typeof name !== "string" || name.trim().length < 2) return "Please enter your full name (at least 2 characters).";
  if (typeof email !== "string" || !emailOk(email.trim())) return "Please enter a valid email address.";
  if (typeof password !== "string" || password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 72) return "Password must be 72 characters or fewer.";
  return null;
}

export async function register(req, res, next) {
  try {
    const problem = validateRegister(req.body);
    if (problem) return res.status(400).json({ message: problem });

    const email = req.body.email.trim().toLowerCase();
    if (findByEmail.get(email)) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    const hash = await bcrypt.hash(req.body.password, 12);
    const name = req.body.name.trim().slice(0, 60);
    const id = Number(addUser.run(name, email, hash).lastInsertRowid);
    res.status(201).json({ token: signToken(id), user: publicUser({ id, name, email }) });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({ message: "Please enter your email and password." });
    }

    const user = findByEmail.get(email.trim().toLowerCase());
    const ok = user && (await bcrypt.compare(password, user.password));
    // Same message for "no such email" and "wrong password" so attackers learn nothing
    if (!ok) return res.status(401).json({ message: "Invalid email or password." });

    res.json({ token: signToken(user.id), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
}

// Returns the logged-in user (the website uses this to restore the session on reload)
export function me(req, res) {
  res.json({ user: publicUser(req.user) });
}
