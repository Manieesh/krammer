import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import User from "../models/User.js";
import requireAuth from "../middleware/requireAuth.js";
import { generateToken, csrfSynchronisedProtection } from "../config/csrf.js";

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

const adminPinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    code: "ADMIN_PIN_RATE_LIMITED",
    message: "Too many administrator PIN attempts. Please try again later.",
  },
});

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

// CAPTCHA answer is stored only in the server-side session and is single-use.
router.get("/captcha", (req, res, next) => {
  try {
    const a = Math.floor(Math.random() * 8) + 2;
    const b = Math.floor(Math.random() * 8) + 1;
    const operation = Math.random() < 0.5 ? "+" : "-";
    const answer = operation === "+" ? a + b : Math.max(a, b) - Math.min(a, b);
    const left = operation === "+" ? a : Math.max(a, b);
    const right = operation === "+" ? b : Math.min(a, b);
    req.session.loginCaptcha = { answer: String(answer), expiresAt: Date.now() + 5 * 60 * 1000 };
    req.session.save((error) => {
      if (error) return next(error);
      return res.set("Cache-Control", "no-store").json({
        success: true,
        challenge: { question: `${left} ${operation} ${right} = ?` },
      });
    });
  } catch (error) { next(error); }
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


// POST /api/auth/register
// A Krammer account is the organisation boundary for devices and gateway settings.
router.post("/register", loginLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const schema = z.object({
      email: z.string().trim().email().max(254),
      password: z.string().min(8).max(128),
    });
    const validation = schema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ success: false, message: "Enter a valid email and a password with at least 8 characters." });
    }
    const email = validation.data.email.toLowerCase();
    const existing = await User.findOne({ email }).select("_id");
    if (existing) {
      return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists. Please sign in." });
    }
    const user = await User.create({
      name: email.split("@")[0].slice(0, 80) || "Krammer Customer",
      email,
      passwordHash: await bcrypt.hash(validation.data.password, 12),
      accountStatus: "active",
    });
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.userId = user._id.toString();
      req.session.sessionVersion = user.sessionVersion || 0;
      req.session.authenticatedAt = Date.now();
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        return res.status(201).json({
          success: true,
          message: "Krammer account created.",
          authenticated: true,
          user: { id: user._id, name: user.name, email: user.email },
        });
      });
    });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists. Please sign in." });
    next(error);
  }
});

// POST /api/auth/login
router.post("/login", loginLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    // Read and consume the CAPTCHA before validating credentials. This prevents
    // a challenge from being replayed, regardless of which later check fails.
    const challenge = req.session?.loginCaptcha;
    delete req.session.loginCaptcha;

    await new Promise((resolve, reject) => {
      req.session.save((error) => error ? reject(error) : resolve());
    });

    if (!challenge) {
      return res.status(400).json({
        success: false,
        message: "CAPTCHA session is missing. Refresh the CAPTCHA and try again.",
        code: "CAPTCHA_MISSING",
      });
    }

    if (challenge.expiresAt < Date.now()) {
      return res.status(400).json({
        success: false,
        message: "CAPTCHA has expired. Refresh the CAPTCHA and try again.",
        code: "CAPTCHA_EXPIRED",
      });
    }

    const submittedCaptcha = typeof req.body?.captchaAnswer === "string"
      ? req.body.captchaAnswer.trim()
      : "";

    if (!/^\d{1,3}$/.test(submittedCaptcha) || submittedCaptcha !== challenge.answer) {
      return res.status(400).json({
        success: false,
        message: "Incorrect CAPTCHA answer. Please try again.",
        code: "CAPTCHA_INCORRECT",
      });
    }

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
    const user = await User.findOne({ email }).select("+passwordHash");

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

    if (!passwordMatches || user.accountStatus !== "active") {
      const message = process.env.NODE_ENV === "production"
        ? "Invalid email or password."
        : !passwordMatches
          ? "The password you entered is incorrect."
          : "This account is currently disabled.";
      return res.status(401).json({
        success: false,
        message,
        code: "INVALID_CREDENTIALS",
      });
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
          user: { id: user._id, name: user.name, email: user.email },
        });
      });
    });
  } catch (error) { next(error); }
});

// POST /api/auth/admin-pin/setup
// The account password must be confirmed before the first PIN is created.
router.post("/admin-pin/setup", requireAuth, adminPinLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const schema = z.object({
      currentPassword: z.string().min(1).max(128),
      pin: z.string().regex(/^\d{6}$/, "PIN must contain exactly six digits"),
    });
    const validation = schema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ success: false, message: "Enter your current password and a six-digit PIN." });
    }

    const user = await User.findById(req.session?.userId).select("+passwordHash +adminPinHash");
    if (!user || !user.passwordHash) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    if (user.adminPinHash) {
      return res.status(409).json({ success: false, code: "ADMIN_PIN_ALREADY_SET", message: "An administrator PIN is already configured for this account." });
    }
    const passwordMatches = await bcrypt.compare(validation.data.currentPassword, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ success: false, message: "Your account password is incorrect." });
    }

    user.adminPinHash = await bcrypt.hash(validation.data.pin, 12);
    await user.save();
    adminPinLimiter.resetKey(req.ip);
    req.session.adminAccessExpiresAt = Date.now() + 10 * 60 * 1000;
    await new Promise((resolve, reject) => {
      req.session.save((error) => error ? reject(error) : resolve());
    });
    return res.status(201).json({
      success: true,
      message: "Administrator PIN configured successfully.",
      adminAccessExpiresAt: req.session.adminAccessExpiresAt,
    });
  } catch (error) { next(error); }
});

// POST /api/auth/admin-pin/verify
router.post("/admin-pin/verify", requireAuth, adminPinLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const schema = z.object({ pin: z.string().regex(/^\d{6}$/) });
    const validation = schema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ success: false, message: "Enter a valid six-digit administrator PIN." });
    }

    const user = await User.findById(req.session?.userId).select("+adminPinHash");
    if (!user?.adminPinHash) {
      return res.status(409).json({ success: false, code: "ADMIN_PIN_NOT_CONFIGURED", message: "Set up your administrator PIN before continuing." });
    }
    const matches = await bcrypt.compare(validation.data.pin, user.adminPinHash);
    if (!matches) {
      return res.status(401).json({ success: false, code: "ADMIN_PIN_INCORRECT", message: "Incorrect administrator PIN." });
    }

    // A successful PIN verification clears failed attempts for this IP.
    adminPinLimiter.resetKey(req.ip);
    req.session.adminAccessExpiresAt = Date.now() + 10 * 60 * 1000;
    await new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
    return res.status(200).json({
      success: true,
      message: "Administrator access granted for 10 minutes.",
      adminAccessExpiresAt: req.session.adminAccessExpiresAt,
    });
  } catch (error) { next(error); }
});


// POST /api/auth/admin-pin/change
// Requires the current administrator PIN before replacing it.
router.post("/admin-pin/change", requireAuth, adminPinLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!req.session?.userId) {
      return res.status(401).json({ success: false, message: "Please sign in again." });
    }
    const schema = z.object({
      currentPin: z.string().regex(/^\d{6}$/, "Enter your current six-digit PIN."),
      newPin: z.string().regex(/^\d{6}$/, "New PIN must contain exactly six digits."),
    }).refine((value) => value.currentPin !== value.newPin, {
      message: "Your new PIN must be different from your current PIN.",
      path: ["newPin"],
    });
    const validation = schema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: validation.error.issues[0]?.message || "Enter valid PIN details.",
      });
    }
    const user = await User.findById(req.session.userId).select("+adminPinHash");
    if (!user?.adminPinHash) {
      return res.status(409).json({
        success: false,
        code: "ADMIN_PIN_NOT_CONFIGURED",
        message: "No administrator PIN is configured for this account.",
      });
    }
    const matches = await bcrypt.compare(validation.data.currentPin, user.adminPinHash);
    if (!matches) {
      return res.status(401).json({
        success: false,
        code: "ADMIN_PIN_INCORRECT",
        message: "Current administrator PIN is incorrect.",
      });
    }
    user.adminPinHash = await bcrypt.hash(validation.data.newPin, 12);
    await user.save();
    adminPinLimiter.resetKey(req.ip);
    delete req.session.adminAccessExpiresAt;
    await new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
    return res.status(200).json({
      success: true,
      message: "Administrator PIN changed successfully. Please verify your new PIN to continue.",
    });
  } catch (error) { next(error); }
});

// POST /api/auth/admin-pin/lock
router.post("/admin-pin/lock", requireAuth, csrfSynchronisedProtection, (req, res, next) => {
  delete req.session.adminAccessExpiresAt;
  req.session.save((error) => {
    if (error) return next(error);
    return res.status(200).json({ success: true, message: "Administrator access locked." });
  });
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
        adminPinConfigured: Boolean(await User.exists({ _id: user._id, adminPinHash: { $exists: true, $ne: null } })),
        adminAccessExpiresAt: req.session.adminAccessExpiresAt || null,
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
