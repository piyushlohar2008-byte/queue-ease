import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

import healthRoutes from "./routes/health.routes.js";
import organizationRoutes from "./routes/organization.routes.js";
import tokenRoutes from "./routes/token.routes.js";
import authRoutes from "./routes/auth.routes.js";
import staffRoutes from "./routes/staff.routes.js";
import realtimeRoutes from "./routes/realtime.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import platformAdminRoutes from "./routes/platform-admin.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import platformAccessRoutes from "./routes/platform-access.routes.js";

const app = express();

if (process.env.TRUST_PROXY) {
  const trustProxy = /^\d+$/.test(process.env.TRUST_PROXY)
    ? Number(process.env.TRUST_PROXY)
    : process.env.TRUST_PROXY;
  app.set("trust proxy", trustProxy);
}

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json());
app.use(cookieParser());

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to the QueueEase API",
  });
});

app.use("/api/health", healthRoutes);
app.use("/api/organizations", organizationRoutes);
app.use("/api/tokens", tokenRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/realtime", realtimeRoutes);
app.use(
  "/api/notifications",
  notificationRoutes
);
app.use("/api/platform-admin", platformAdminRoutes);
app.use("/api/platform-access", platformAccessRoutes);
app.use("/api/admin", adminRoutes);

export default app;
