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
import inquiryRoutes from "./routes/inquiry.routes.js";
import appUpdateRoutes from "./routes/app-update.routes.js";

const app = express();

const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader("X-XSS-Protection", "0");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Origin-Agent-Cluster", "?1");
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  if (process.env.NODE_ENV === "production" && req.secure) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

if (process.env.TRUST_PROXY) {
  const trustProxy = /^\d+$/.test(process.env.TRUST_PROXY)
    ? Number(process.env.TRUST_PROXY)
    : process.env.TRUST_PROXY;
  app.set("trust proxy", trustProxy);
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, false);
      return callback(null, allowedOrigins.has(origin) ? origin : false);
    },
    credentials: true,
  })
);

// Credentialed cross-origin cookies require SameSite=None. Check browser
// origins on unsafe methods as a CSRF guard; native HTTP clients may omit Origin.
app.use((req, res, next) => {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) return next();
  const origin = req.get("Origin");
  if (origin && !allowedOrigins.has(origin)) {
    return res.status(403).json({ success: false, message: "Request origin is not allowed." });
  }
  return next();
});

app.use(express.json({ limit: "100kb" }));
app.use((req, res, next) => {
  if (req.body === undefined) req.body = {};
  if (req.body === null || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, message: "Request body must be a JSON object." });
  }
  return next();
});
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
app.use("/api/inquiries", inquiryRoutes);
app.use("/api/app-updates", appUpdateRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "The requested endpoint was not found.",
  });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : Number.isInteger(error.status)
      ? error.status
      : 500;
  const message = statusCode < 500
    ? error.message || "The request could not be processed."
    : "An unexpected server error occurred.";

  if (statusCode >= 500) {
    console.error("Unhandled request error:", error);
  }

  return res.status(statusCode).json({ success: false, message });
});

export default app;
