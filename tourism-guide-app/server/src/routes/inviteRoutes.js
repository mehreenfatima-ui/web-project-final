import { Router } from "express";
import rateLimit from "express-rate-limit";
import { previewInvite, joinTrip } from "../controllers/inviteController.js";
import { protect } from "../middleware/auth.js";

// Slows down anyone trying to guess invite codes
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Please try again in a few minutes." },
});

const router = Router();
router.use(limiter, protect);
router.get("/:code", previewInvite);      // GET  /api/invites/:code
router.post("/:code/join", joinTrip);     // POST /api/invites/:code/join
export default router;
