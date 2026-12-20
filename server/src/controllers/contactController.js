import { db } from "../db/database.js";

const addMessage = db.prepare("INSERT INTO messages (name, email, subject, message) VALUES (?, ?, ?, ?)");
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export function sendMessage(req, res, next) {
  try {
    const { name, email, subject, message } = req.body;

    // typeof checks stop non-text values being sent in place of text
    if (typeof name !== "string" || name.trim().length < 2) {
      return res.status(400).json({ message: "Please enter your name (at least 2 characters)." });
    }
    if (typeof email !== "string" || !emailOk(email.trim())) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }
    if (typeof message !== "string" || message.trim().length < 10) {
      return res.status(400).json({ message: "Please write a message of at least 10 characters." });
    }
    if (message.length > 2000) {
      return res.status(400).json({ message: "Message must be 2000 characters or fewer." });
    }

    addMessage.run(
      name.trim().slice(0, 60),
      email.trim().toLowerCase(),
      typeof subject === "string" && subject.trim() ? subject.trim().slice(0, 120) : "General question",
      message.trim()
    );
    res.status(201).json({ message: "Thank you! We received your message and will reply by email." });
  } catch (err) {
    next(err);
  }
}
