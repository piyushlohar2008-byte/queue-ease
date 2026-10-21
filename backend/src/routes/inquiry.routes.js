import { Router } from "express";
import { submitOrganizationInquiry } from "../controllers/inquiry.controller.js";
import { rateLimit } from "../middleware/rate-limit.middleware.js";

const router = Router();

router.post(
  "/organization",
  rateLimit({ name: "organization-inquiry", limit: 3, windowMs: 60 * 60 * 1000, message: "Too many inquiries were submitted. Please try again later." }),
  submitOrganizationInquiry,
);

export default router;
