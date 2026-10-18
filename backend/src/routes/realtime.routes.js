import express from "express";
import { streamQueueUpdates } from "../controllers/realtime.controller.js";
import { authenticateToken } from "../middleware/auth.middleware.js";

const router = express.Router();

/**
 * Visitor real-time queue stream.
 */
router.get(
  "/queue",
  authenticateToken,
  streamQueueUpdates
);

export default router;