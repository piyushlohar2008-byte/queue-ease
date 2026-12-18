import "dotenv/config";
import app from "./app.js";
import prisma from "./config/prisma.js";
import { cleanupRateLimits } from "./middleware/rate-limit.middleware.js";
import { cleanupRealtimeMessages, startRealtimeBus } from "./services/realtime.service.js";
import { verifyEmailTransport } from "./config/email.js";
import { enforceScheduledStaffAvailability } from "./services/staff-presence.service.js";
import { startTokenTimeoutWorker } from "./services/token-timeout.service.js";
import { startOperationalAlertWorker } from "./services/operational-alert.service.js";

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || (process.env.NODE_ENV === "production" ? "::" : "127.0.0.1");

const startServer = async () => {
  try {
    await prisma.$connect();
    console.log("PostgreSQL connected successfully");

    await startRealtimeBus();
    startTokenTimeoutWorker();
    startOperationalAlertWorker();
    const refreshScheduledStaffPresence = () => {
      void enforceScheduledStaffAvailability().catch((error) => {
        console.error("Scheduled staff availability check failed:", error.message);
      });
    };
    refreshScheduledStaffPresence();
    setInterval(refreshScheduledStaffPresence, 60 * 1000).unref?.();
    void verifyEmailTransport().then((emailStatus) => {
      if (emailStatus !== "ready") console.warn(`Password recovery email status: ${emailStatus}`);
    });
    setInterval(() => void cleanupRateLimits(), 60 * 60 * 1000).unref?.();
    setInterval(() => void cleanupRealtimeMessages(), 60 * 1000).unref?.();

    app.listen(PORT, HOST, () => {
      console.log(`QueueEase API running at http://${HOST}:${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start backend:", error.message);
    process.exit(1);
  }
};

startServer();

const shutdown = async () => {
  await prisma.$disconnect();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
