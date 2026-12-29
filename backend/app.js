import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";

import authRoutes from "./routes/auth.routes.js";
import deviceRoutes from "./routes/device.routes.js";
import healthRoutes from "./routes/health.routes.js";
import twilioRoutes from "./routes/twilio.routes.js";
import twilioWebhookRoutes from "./routes/twilio.webhook.routes.js";
import notFound from "./middleware/notFound.js";
import errorHandler from "./middleware/errorHandler.js";
import sessionMiddleware from "./config/session.js";

const app = express();
// Trust the single reverse-proxy hop used by ngrok in local webhook testing.
app.set("trust proxy", 1);

app.disable("x-powered-by");
app.use(helmet());

const allowedOrigin = process.env.FRONTEND_URL;
if (!allowedOrigin) {
  throw new Error("FRONTEND_URL is not configured");
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || origin === allowedOrigin) return callback(null, true);
      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token"],
  })
);

app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false, limit: "10kb" }));
app.use(cookieParser());

// Session must be initialized before routes and CSRF token generation.
app.use(sessionMiddleware);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

app.use("/api", apiLimiter);
app.use("/api/health", healthRoutes);
app.use("/api/twilio/webhook", twilioWebhookRoutes);
app.use("/api/twilio", twilioRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/devices", deviceRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
