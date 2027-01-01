import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";

import authRoutes from "./routes/auth.routes.js";
import managementRoutes from "./routes/management.routes.js";
import deviceRoutes from "./routes/device.routes.js";
import healthRoutes from "./routes/health.routes.js";
import gatewayRoutes from "./routes/gateway.routes.js";
import webhookRoutes from "./routes/webhook.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import notFound from "./middleware/notFound.js";
import errorHandler from "./middleware/errorHandler.js";
import sessionMiddleware from "./config/session.js";

const app = express();

function parsePositiveInteger(value, fallback) {
  const parsed = Number.parseInt(value || "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

app.disable("x-powered-by");
app.use(helmet());

// FRONTEND_URL accepts one or more comma-separated frontend origins.
// Example: http://localhost:5173,https://your-forwarded-5173.devtunnels.ms
const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((value) => value.trim().replace(/\/+$/, ""))
  .filter(Boolean);

if (allowedOrigins.length === 0) {
  throw new Error("FRONTEND_URL is not configured");
}

app.use(
  cors({
    origin(origin, callback) {
      // Requests without an Origin header (for example, local health checks)
      // are not browser cross-origin requests.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token"],
  })
);

app.use(express.json({
  limit: "10kb",
  verify(req, _res, buffer) {
    req.rawBody = buffer;
  },
}));
app.use(cookieParser());

// Session must be initialized before routes and CSRF token generation.
app.use(sessionMiddleware);

const apiLimiter = rateLimit({
  windowMs: parsePositiveInteger(process.env.API_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  limit: parsePositiveInteger(process.env.API_RATE_LIMIT_MAX, 1000),
  // Use the stable standard rate-limit headers. draft-8 computes a hashed\n  // partition key and can throw when a proxied request has no resolved IP.\n  standardHeaders: true,
  legacyHeaders: false,
  skip(req) {
    return ["/health", "/auth/login", "/auth/me", "/auth/csrf-token"].includes(req.path);
  },
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

app.use("/api", apiLimiter);
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/management", managementRoutes);
app.use("/api/devices", deviceRoutes);
app.use("/api/gateway", gatewayRoutes);
app.use("/api/webhooks", webhookRoutes);
app.use("/api/notifications", notificationRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
