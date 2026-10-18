import express from "express";

import {
  createToken,
  getMyTokens,
  cancelToken,
} from "../controllers/token.controller.js";

import {
  authenticateToken,
  authorizeRoles,
} from "../middleware/auth.middleware.js";

const router = express.Router();


// ============================================================
// Visitor token routes
// ============================================================

// Generate a queue token
router.post(
  "/",
  authenticateToken,
  authorizeRoles("VISITOR"),
  createToken
);


// Get authenticated visitor's tokens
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
