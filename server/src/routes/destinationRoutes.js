import { Router } from "express";
import rateLimit from "express-rate-limit";
import { listDestinations, getDestination, getNearby } from "../controllers/destinationController.js";

// Nearby places come from a free public service, so each visitor may ask only so often (saved answers are free)
const nearbyLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { message: "Too many map searches. Please wait a minute." },
});

const router = Router();
router.get("/", listDestinations);                          // GET /api/destinations
router.get("/:slug/nearby", nearbyLimiter, getNearby);      // GET /api/destinations/hunza-valley/nearby?kind=hotel&radius=5000
router.get("/:slug", getDestination);                       // GET /api/destinations/hunza-valley
export default router;
