import express from "express";
import {
  register,
  login,
  getCurrentUser,
  logout,
  deleteAccount,
  changePassword,
  forgotPassword,
  resetPassword,
  createCaptchaChallenge,
} from "../controllers/auth.controller.js";

import { authenticateToken } from "../middleware/auth.middleware.js";
import { rateLimit } from "../middleware/rate-limit.middleware.js";

const router = express.Router();

router.get("/me", authenticateToken, getCurrentUser);

router.delete("/me", authenticateToken, deleteAccount);
router.post("/change-password", authenticateToken, changePassword);

router.post("/register", rateLimit({ name: "register", limit: 10, windowMs: 60 * 60 * 1000 }), register);
router.post("/login", rateLimit({ name: "login", limit: 10, windowMs: 15 * 60 * 1000 }), login);
router.post("/logout", authenticateToken, logout);
router.post("/forgot-password", rateLimit({ name: "forgot-password", limit: 5, windowMs: 60 * 60 * 1000 }), forgotPassword);
router.post("/reset-password", rateLimit({ name: "reset-password", limit: 10, windowMs: 15 * 60 * 1000 }), resetPassword);
router.post("/captcha-challenge", rateLimit({ name: "captcha-challenge", limit: 30, windowMs: 60 * 60 * 1000 }), createCaptchaChallenge);

export default router;
