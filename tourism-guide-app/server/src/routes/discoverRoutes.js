import express, { Router } from "express";
import rateLimit from "express-rate-limit";
import { analyze, status } from "../controllers/discoverController.js";
import { protect } from "../middleware/auth.js";

// Photos cost money to analyse, so: logged-in users only, and a limit per address
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many photo searches. Please try again in a few minutes." },
});

const router = Router();
router.use(protect, limiter);   // checked BEFORE the photo is read
router.get("/status", status);  // GET  /api/discover/status
router.post(                    // POST /api/discover/analyze  (the request body is the raw image, up to 5 MB)
  "/analyze",
  express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "5mb" }),
  analyze
);
export default router;
