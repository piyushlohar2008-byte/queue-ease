import { Router } from "express";
import { rateLimit } from "../middleware/rate-limit.middleware.js";
import {
  loginPlatformAdmin,
  setupPlatformAdminProfile,
  verifySystemCredentials,
} from "../controllers/platform-access.controller.js";

const router = Router();
router.post("/verify-system", rateLimit({ name: "platform-verify", limit: 5, windowMs: 15 * 60 * 1000 }), verifySystemCredentials);
router.post("/setup", rateLimit({ name: "platform-setup", limit: 8, windowMs: 15 * 60 * 1000 }), setupPlatformAdminProfile);
router.post("/login", rateLimit({ name: "platform-login", limit: 8, windowMs: 15 * 60 * 1000 }), loginPlatformAdmin);

export default router;
