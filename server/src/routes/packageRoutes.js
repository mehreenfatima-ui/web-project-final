import { Router } from "express";
import { getPackage, quote } from "../controllers/packageController.js";

const router = Router();
router.get("/:id", getPackage);   // GET  /api/packages/:id
router.post("/:id/quote", quote); // POST /api/packages/:id/quote
export default router;
