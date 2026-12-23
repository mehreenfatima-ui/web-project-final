import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import rateLimit from "express-rate-limit";
import authRoutes from "./routes/authRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";
import destinationRoutes from "./routes/destinationRoutes.js";
import packageRoutes from "./routes/packageRoutes.js";
import tripRoutes from "./routes/tripRoutes.js";
import inviteRoutes from "./routes/inviteRoutes.js";
import recommendationRoutes from "./routes/recommendationRoutes.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";
import { db } from "./db/database.js";

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json({ limit: "10kb" }));

// Pictures: every file in server/images is served at /pics (server/images/hunza-valley.jpg -> /pics/hunza-valley.jpg)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use("/pics", express.static(path.join(__dirname, "../images"), { maxAge: "7d" }));

// Open /api/health in the browser to check that the server AND the database are working
app.get("/api/health", (req, res) => {
  try {
    const destinations = Number(db.prepare("SELECT COUNT(*) AS n FROM destinations").get().n);
    res.json({ status: "ok", destinations });
  } catch (err) {
    console.error("Health check failed:", err);
    res.status(500).json({ status: "error", message: "The database could not be read." });
  }
});

// Limit login/register attempts to slow down password guessing
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Please try again in a few minutes." },
});
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/destinations", destinationRoutes);
app.use("/api/packages", packageRoutes);
app.use("/api/trips", tripRoutes);
app.use("/api/invites", inviteRoutes);
app.use("/api", recommendationRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
