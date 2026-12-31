import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import User from "../models/User.js";
import Organisation from "../models/Organisation.js";
import Device from "../models/Device.js";
import DeviceCommand from "../models/DeviceCommand.js";
import { generateToken, csrfSynchronisedProtection } from "../config/csrf.js";

const router = Router();

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    code: "REGISTER_RATE_LIMITED",
    message: "Too many account creation attempts. Please wait a few minutes and try again.",
  },
});

const loginLimiter = rateLimit({
  windowMs: parsePositiveInteger(process.env.LOGIN_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  limit: parsePositiveInteger(process.env.LOGIN_RATE_LIMIT_MAX, 20),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  // Successful logins do not consume the failure budget. This avoids locking
  // out a customer who enters the correct credentials after earlier mistakes.
  skipSuccessfulRequests: true,
  message: {
    success: false,
    code: "LOGIN_RATE_LIMITED",
    message: "Too many unsuccessful login attempts. Please wait 15 minutes before trying again.",
  },
});

function parsePositiveInteger(value, fallback) {
  const parsed = Number.parseInt(value || "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

// GET /api/auth/csrf-token
router.get("/csrf-token", (req, res, next) => {
  try {
    const csrfToken = generateToken(req);
    req.session.save((error) => {
      if (error) return next(error);
      return res.status(200).json({ success: true, csrfToken });
    });
  } catch (error) { next(error); }
});


// Public self-registration is disabled. Admins create User accounts and Super Admins create Admin accounts.
router.post("/register", registerLimiter, csrfSynchronisedProtection, async (_req, res) => res.status(403).json({ success: false, code: "INVITE_REQUIRED", message: "Public registration is disabled. Ask your organisation Admin for an account." }));

// POST /api/auth/login
router.post("/login", loginLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const validation = credentialsSchema.safeParse({
      email: req.body?.email,
      password: req.body?.password,
    });

    if (!validation.success) {
      const emailIssue = validation.error.issues.find((issue) => issue.path[0] === "email");
      const passwordIssue = validation.error.issues.find((issue) => issue.path[0] === "password");

      if (emailIssue) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid email address.",
          code: "INVALID_EMAIL",
        });
      }

      if (passwordIssue) {
        return res.status(400).json({
          success: false,
          message: "Please enter your password.",
          code: "INVALID_PASSWORD",
        });
      }

      return res.status(400).json({
        success: false,
        message: "Please check your login details.",
        code: "INVALID_INPUT",
      });
    }

    const email = validation.data.email.toLowerCase();
    let user = await User.findOne({ email }).select("+passwordHash");
    const bootstrapEmail = (process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
    const bootstrapPassword = process.env.SUPER_ADMIN_PASSWORD || "";
    if (!user && bootstrapEmail && bootstrapPassword && email === bootstrapEmail && validation.data.password === bootstrapPassword) {
      user = await User.create({ name: process.env.SUPER_ADMIN_NAME || "Krammer Super Admin", email, passwordHash: await bcrypt.hash(bootstrapPassword, 12), role: "superadmin", accountStatus: "active" });
      user = await User.findById(user._id).select("+passwordHash");
    }
    if (user && !user.role) user.role = "admin";

    // Give detailed account feedback only in development. In production, use
    // one generic message to avoid revealing which email addresses are registered.
    if (!user || !user.passwordHash) {
      const message = process.env.NODE_ENV === "production"
        ? "Invalid email or password."
        : "No account was found with this email address.";
      return res.status(401).json({
        success: false,
        message,
        code: "INVALID_CREDENTIALS",
      });
    }

    const passwordMatches = await bcrypt.compare(validation.data.password, user.passwordHash);
    if (!passwordMatches) {
      const message = process.env.NODE_ENV === "production"
        ? "Invalid email or password."
        : "The password you entered is incorrect.";
      return res.status(401).json({
        success: false,
        message,
        code: "INVALID_CREDENTIALS",
      });
    }

    if (user.accountStatus !== "active") {
      let message = "This account is disabled.";
      if (user.organisationId) {
        const organisation = await Organisation.findById(user.organisationId).select("status").lean();
        if (organisation?.status === "suspended") message = "This organisation is suspended.";
      }
      return res.status(401).json({
        success: false,
        message,
        code: "INVALID_CREDENTIALS",
      });
    }

    if (bootstrapEmail && email === bootstrapEmail && user.role !== "superadmin") {
      user.role = "superadmin";
      await user.save();
    }

    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.userId = user._id.toString();
      req.session.sessionVersion = user.sessionVersion || 0;
      req.session.authenticatedAt = Date.now();
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        return res.status(200).json({
          success: true,
          message: "Login successful",
          authenticated: true,
          user: { id: user._id, name: user.name, email: user.email, role: user.role || "admin", organisationId: user.organisationId || null },
        });
      });
    });
  } catch (error) { next(error); }
});


// GET /api/auth/me
router.get("/me", async (req, res, next) => {
  try {
    if (!req.session?.userId) return res.status(401).json({ success: false, message: "Authentication required" });
    const user = await User.findById(req.session.userId);
    if (!user || user.accountStatus !== "active" ||
        (req.session.sessionVersion ?? 0) !== (user.sessionVersion || 0)) {
      return req.session.destroy((error) => {
        if (error) return next(error);
        res.clearCookie("krammer.sid", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
        return res.status(401).json({ success: false, message: "Session is no longer valid" });
      });
    }
    return res.status(200).json({
      success: true,
      authenticated: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role || "admin",
        organisationId: user.organisationId || null,
        activeOrganisationId: req.session.activeOrganisationId || null,
      },
    });
  } catch (error) { next(error); }
});

// POST /api/auth/logout
router.post("/logout", csrfSynchronisedProtection, (req, res, next) => {
  if (!req.session) return res.status(200).json({ success: true, message: "Logged out successfully" });
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("krammer.sid", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
    return res.status(200).json({ success: true, message: "Logged out successfully" });
  });
});

export default router;
