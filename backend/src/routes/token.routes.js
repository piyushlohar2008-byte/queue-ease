import express from "express";

import {
  createToken,
  getMyTokens,
  getMyTokenHistory,
  cancelToken,
} from "../controllers/token.controller.js";

import {
  authenticateToken,
  authorizeRoles,
} from "../middleware/auth.middleware.js";
import { rateLimit } from "../middleware/rate-limit.middleware.js";

const router = express.Router();


// ============================================================
// Visitor token routes
// ============================================================

// Generate a queue token
router.post(
  "/",
  authenticateToken,
  authorizeRoles("VISITOR"),
  rateLimit({
    name: "visitor-token-create",
    limit: 30,
    windowMs: 60 * 60 * 1000,
    key: (req) => req.user.id,
    message: "Too many token requests. Please wait before trying again.",
  }),
  createToken
);


// Get authenticated visitor's tokens
router.get(
  "/my/history",
  authenticateToken,
  authorizeRoles("VISITOR"),
  getMyTokenHistory
);

router.get(
  "/my",
  authenticateToken,
  authorizeRoles("VISITOR"),
  getMyTokens
);


// Cancel an active waiting token
router.delete(
  "/:tokenId",
  authenticateToken,
  authorizeRoles("VISITOR"),
  cancelToken
);


export default router;
