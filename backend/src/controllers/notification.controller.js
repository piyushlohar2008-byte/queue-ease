import prisma from "../config/prisma.js";

const NOTIFICATION_RETENTION_MS =
  24 * 60 * 60 * 1000;

const cleanupExpiredNotifications = async () => {
  const expiryDate = new Date(
    Date.now() - NOTIFICATION_RETENTION_MS
  );

  await prisma.notification.deleteMany({
    where: {
      createdAt: {
        lt: expiryDate,
      },
    },
  });
};

export const getNotifications = async (req, res) => {
  try {
    const userId = req.user.id;

    await cleanupExpiredNotifications();

    const notifications =
      await prisma.notification.findMany({
        where: {
          userId,
        },
        orderBy: {
          createdAt: "desc",
        },
        take: 50,
        include: {
          token: {
            select: {
              id: true,
              tokenNumber: true,
              status: true,
            },
          },
        },
      });

    const unreadCount =
      await prisma.notification.count({
        where: {
          userId,
          readAt: null,
        },
      });

    return res.status(200).json({
      notifications,
      unreadCount,
    });
  } catch (error) {
    console.error(
      "Get notifications error:",
      error
    );

    return res.status(500).json({
      message: "Unable to load notifications.",
    });
  }
};

export const markNotificationAsRead = async (
  req,
  res
) => {
  try {
    const userId = req.user.id;
    const { notificationId } = req.params;

    const notification =
      await prisma.notification.findFirst({
        where: {
          id: notificationId,
          userId,
        },
      });

    if (!notification) {
      return res.status(404).json({
        message: "Notification not found.",
      });
    }

    const updatedNotification =
      await prisma.notification.update({
        where: {
          id: notificationId,
        },
        data: {
          readAt: notification.readAt || new Date(),
        },
      });

    return res.status(200).json({
      message: "Notification marked as read.",
      notification: updatedNotification,
    });
  } catch (error) {
    console.error(
      "Mark notification as read error:",
      error
    );

    return res.status(500).json({
      message:
        "Unable to mark notification as read.",
    });
  }
};

export const markAllNotificationsAsRead = async (
  req,
  res
) => {
  try {
    const userId = req.user.id;

    await prisma.notification.updateMany({
      where: {
        userId,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });

    return res.status(200).json({
      message:
        "All notifications marked as read.",
    });
  } catch (error) {
    console.error(
      "Mark all notifications as read error:",
      error
    );

    return res.status(500).json({
      message:
        "Unable to mark all notifications as read.",
    });
  }
};