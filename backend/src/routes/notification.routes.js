import express from "express";

import {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../controllers/notification.controller.js";

import {
  authenticateToken,
} from "../middleware/auth.middleware.js";

const router = express.Router();

router.get(
  "/",
  authenticateToken,
  getNotifications
);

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