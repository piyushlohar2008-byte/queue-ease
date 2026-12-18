import { Router } from "express";
import {
  createAdminService,
  createAdminCounter,
  getAdminDashboard,
  getAdminServices,
  getAdminTokenAudit,
  getAdminAuditLogs,
  updateAdminService,
  updateAdminCounter,
  deleteAdminService,
  deleteAdminCounter,
} from "../controllers/admin.controller.js";
import { authenticateToken, authorizeRoles } from "../middleware/auth.middleware.js";
import { getAdminSettings, updateAdminSettings, getAdminReports, recoverAdminToken, getAdminOperationalAlerts } from "../controllers/operations.controller.js";

const router = Router();
router.use(authenticateToken, authorizeRoles("ORGANIZATION_ADMIN"));
router.get("/dashboard", getAdminDashboard);
router.get("/services", getAdminServices);
router.post("/services", createAdminService);
router.patch("/services/:serviceId", updateAdminService);
router.delete("/services/:serviceId", deleteAdminService);
router.post("/counters", createAdminCounter);
router.patch("/counters/:counterId", updateAdminCounter);
router.delete("/counters/:counterId", deleteAdminCounter);
router.get("/tokens", getAdminTokenAudit);
router.get("/audit-log", getAdminAuditLogs);
router.get("/settings", getAdminSettings);
router.patch("/settings", updateAdminSettings);
router.get("/reports", getAdminReports);
router.post("/tokens/:tokenId/recover", recoverAdminToken);
router.get("/operational-alerts", getAdminOperationalAlerts);

export default router;
