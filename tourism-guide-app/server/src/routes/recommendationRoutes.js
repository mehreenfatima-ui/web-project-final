import { Router } from "express";
import { listInterests, getRecommendations, getVisualProfiles, getPreferences, setPreferences } from "../controllers/recommendationController.js";
import { protect } from "../middleware/auth.js";

const router = Router();
router.get("/interests", listInterests);                   // GET /api/interests               (public)
router.get("/recommendations", getRecommendations);        // GET /api/recommendations?interests=lakes,waterfalls&picks=swat-valley  (public)
router.get("/visual-profiles", getVisualProfiles);         // GET /api/visual-profiles         (public; what each destination looks like)
router.get("/me/preferences", protect, getPreferences);    // GET /api/me/preferences          (login)
router.put("/me/preferences", protect, setPreferences);    // PUT /api/me/preferences          (login)
export default router;
