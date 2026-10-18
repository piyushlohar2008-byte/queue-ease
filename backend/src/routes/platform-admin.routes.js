import { Router } from "express";
import {
  assignOrganizationAdmin,
  getPlatformAdminOverview,
  getPlatformAdminProfile,
  listAssignedAdmins,
  listAdminAssignmentHistory,
  deleteMainOrganization,
  deleteSubOrganization,
} from "../controllers/platform-admin.controller.js";
import { authenticateToken, authorizeRoles } from "../middleware/auth.middleware.js";

const router = Router();
router.use(authenticateToken, authorizeRoles("PLATFORM_ADMIN"));
router.get("/overview", getPlatformAdminOverview);
router.get("/profile", getPlatformAdminProfile);
router.get("/assigned-admins", listAssignedAdmins);
router.get("/assignment-history", listAdminAssignmentHistory);
router.post("/assign-admin", assignOrganizationAdmin);
router.delete("/main-organizations/:id", deleteMainOrganization);
router.delete("/organizations/:id", deleteSubOrganization);

export default router;
