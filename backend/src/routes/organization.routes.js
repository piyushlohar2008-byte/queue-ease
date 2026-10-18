import { Router } from "express";

import {
  getMainOrganizations,
  getSubOrganizations,
  getOrganizations,
  getOrganizationById,
  getOrganizationServices,
  createOrganization,
  createMainOrganization,
  getPlatformOrganizations,
  updateOrganizationStatus,
  updateMainOrganizationStatus,
  getPlatformMainOrganizations,
  updateOrganizationDetails,
} from "../controllers/organization.controller.js";

import {
  authenticateToken,
  authorizeRoles,
} from "../middleware/auth.middleware.js";

const router = Router();

/*
|--------------------------------------------------------------------------
| MAIN ORGANIZATION
|--------------------------------------------------------------------------
*/

router.get("/main-organizations", getMainOrganizations);
router.post("/main-organizations", authenticateToken, authorizeRoles("PLATFORM_ADMIN"), createMainOrganization);
router.get("/platform-main-organizations", authenticateToken, authorizeRoles("PLATFORM_ADMIN"), getPlatformMainOrganizations);
router.patch("/main-organizations/:id/status", authenticateToken, authorizeRoles("PLATFORM_ADMIN"), updateMainOrganizationStatus);
router.get("/platform-directory", authenticateToken, authorizeRoles("PLATFORM_ADMIN"), getPlatformOrganizations);
router.patch("/:id/status", authenticateToken, authorizeRoles("PLATFORM_ADMIN"), updateOrganizationStatus);
router.patch("/:id", authenticateToken, authorizeRoles("PLATFORM_ADMIN"), updateOrganizationDetails);

router.get(
  "/main-organizations/:mainOrganizationId/organizations",
  getSubOrganizations
);

/*
|--------------------------------------------------------------------------
| EXISTING ORGANIZATION ENDPOINTS
|--------------------------------------------------------------------------
*/

router.get("/", getOrganizations);

router.get("/:id/services", getOrganizationServices);

router.get("/:id", getOrganizationById);

/*
|--------------------------------------------------------------------------
| PLATFORM ADMIN
|--------------------------------------------------------------------------
*/

router.post(
  "/",
  authenticateToken,
  authorizeRoles("PLATFORM_ADMIN"),
  createOrganization
);

export default router;
