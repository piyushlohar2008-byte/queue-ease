import { Router } from "express";
import { notifyVisitorsAboutRelease } from "../controllers/app-update.controller.js";

const router = Router();
router.post("/github-release", notifyVisitorsAboutRelease);

export default router;
