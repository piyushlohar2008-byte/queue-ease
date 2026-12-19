import prisma from "../config/prisma.js";
import { sendToUser } from "./realtime.service.js";
import { sendPushToUser } from "./firebase-admin.service.js";

const NOTIFICATION_RETENTION_MS = 24 * 60 * 60 * 1000;

export async function cleanupExpiredNotifications() {
  const expiryDate = new Date(
    Date.now() - NOTIFICATION_RETENTION_MS
  );

  try {
    await prisma.notification.deleteMany({
      where: {
        createdAt: {
          lt: expiryDate,
        },
      },
    });
  } catch (error) {
    console.error(
      "Notification cleanup error:",
      error
    );
  }
}

export async function createNotification({
  userId,
  tokenId = null,
  type,
  title,
  message,
}) {
  if (!userId) {
    return null;
  }

  await cleanupExpiredNotifications();

  const notification =
    await prisma.notification.create({
      data: {
        userId,
        tokenId,
        type,
        title,
        message,
      },
    });

  sendToUser(userId, "NOTIFICATION", {
    notification,
  });

  void sendPushToUser({ userId, notification }).catch((error) => {
    console.error("Push notification delivery error:", error);
  });

  return notification;
}

export async function notifyOrganizationAdmins({ organizationId, type, title, message }) {
  if (!organizationId) return [];

  const admins = await prisma.user.findMany({
    where: { organizationId, role: "ORGANIZATION_ADMIN", status: "ACTIVE" },
    select: { id: true },
  });

  return Promise.allSettled(admins.map(({ id }) => createNotification({
    userId: id,
    type,
    title,
    message,
  })));
}

setInterval(() => {
  void cleanupExpiredNotifications();
}, 60 * 60 * 1000);
