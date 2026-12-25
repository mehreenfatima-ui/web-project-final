import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import authRoutes from "./routes/authRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";
import destinationRoutes from "./routes/destinationRoutes.js";
import packageRoutes from "./routes/packageRoutes.js";
import tripRoutes from "./routes/tripRoutes.js";
import inviteRoutes from "./routes/inviteRoutes.js";
import recommendationRoutes from "./routes/recommendationRoutes.js";
import discoverRoutes from "./routes/discoverRoutes.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
// Photo uploads read their own raw body (up to 5 MB), so this route goes before the 10 KB JSON parser
app.use("/api/discover", discoverRoutes);

app.use(express.json({ limit: "10kb" }));

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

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
