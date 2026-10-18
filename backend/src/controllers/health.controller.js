import prisma from "../config/prisma.js";
import { getEmailTransportStatus } from "../config/email.js";

export const getHealth = async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      success: true,
      message: "QueueEase backend is running",
      database: "connected",
      passwordRecoveryEmail: getEmailTransportStatus(),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Health check failed:", error.message);

    res.status(503).json({
      success: false,
      message: "Backend is running, but database is unavailable",
      database: "disconnected",
    });
  }
};
