import express from "express";

import {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../controllers/notification.controller.js";
import {
  registerPushDevice,
  unregisterPushDevice,
} from "../controllers/push-device.controller.js";

import { authenticateToken, authorizeRoles } from "../middleware/auth.middleware.js";

const router = express.Router();

router.get(
  "/",
  authenticateToken,
  getNotifications
);

router.post("/devices", authenticateToken, authorizeRoles("VISITOR", "STAFF", "ORGANIZATION_ADMIN", "PLATFORM_ADMIN"), registerPushDevice);
router.delete("/devices", authenticateToken, authorizeRoles("VISITOR", "STAFF", "ORGANIZATION_ADMIN", "PLATFORM_ADMIN"), unregisterPushDevice);

router.patch(
  "/read-all",
  authenticateToken,
  markAllNotificationsAsRead
);

router.patch(
  "/:notificationId/read",
  authenticateToken,
  markNotificationAsRead
);

export default router;
