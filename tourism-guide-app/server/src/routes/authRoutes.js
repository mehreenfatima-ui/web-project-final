import { Router } from "express";
import { register, login, me } from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";

const router = Router();
router.post("/register", register); // POST /api/auth/register
router.post("/login", login);       // POST /api/auth/login
router.get("/me", protect, me);     // GET  /api/auth/me   (needs token)
export default router;
