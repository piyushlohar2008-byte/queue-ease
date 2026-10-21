import { Router } from "express";
import {
  getStaff,
  createStaff,
  getStaffQueue,
  serveToken,
  completeToken,
  acceptToken,
  rejectToken,
  getStaffHistory,
  updateStaffAssignment,
  updateStaffStatus,
  deleteStaffAccount,
  updateStaffAvailability,
} from "../controllers/staff.controller.js";
import { authenticateToken } from "../middleware/auth.middleware.js";

const router = Router();

// Organization Admin
router.get("/", authenticateToken, getStaff);
router.post("/", authenticateToken, createStaff);
router.patch("/:staffId/assignment", authenticateToken, updateStaffAssignment);
router.patch("/:staffId/status", authenticateToken, updateStaffStatus);
router.delete("/:staffId", authenticateToken, deleteStaffAccount);
router.patch("/availability", authenticateToken, updateStaffAvailability);

// Staff queue
router.get("/history", authenticateToken, getStaffHistory);
router.get("/queue", authenticateToken, getStaffQueue);
router.post(
  "/tokens/:tokenId/serve",
  authenticateToken,
  serveToken
);
router.post("/tokens/:tokenId/accept", authenticateToken, acceptToken);
router.post("/tokens/:tokenId/reject", authenticateToken, rejectToken);
router.post(
  "/tokens/:tokenId/complete",
  authenticateToken,
  completeToken
);

export default router;
