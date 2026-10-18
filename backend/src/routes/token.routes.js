import express from "express";

import {
  createToken,
  getMyTokens,
  cancelToken,
} from "../controllers/token.controller.js";

import {
  authenticateToken,
} from "../middleware/auth.middleware.js";

const router = express.Router();


// ============================================================
// Visitor token routes
// ============================================================

// Generate a queue token
router.post(
  "/",
  authenticateToken,
  createToken
);


// Get authenticated visitor's tokens
router.get(
  "/my",
  authenticateToken,
  getMyTokens
);


// Cancel an active waiting token
router.delete(
  "/:tokenId",
  authenticateToken,
  cancelToken
);


export default router;