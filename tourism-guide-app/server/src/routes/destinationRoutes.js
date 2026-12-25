import { Router } from "express";
import { listDestinations, getDestination } from "../controllers/destinationController.js";

const router = Router();
router.get("/", listDestinations);    // GET /api/destinations
router.get("/:slug", getDestination); // GET /api/destinations/hunza-valley
export default router;
