import { Router } from "express";
import rateLimit from "express-rate-limit";
import { sendMessage } from "../controllers/contactController.js";

// Stops spam: 10 messages per hour from one address
const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many messages. Please try again later." },
});

const router = Router();
router.post("/", contactLimiter, sendMessage); // POST /api/contact
export default router;
