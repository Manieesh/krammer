import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import User from "../models/User.js";
import { generateToken, csrfSynchronisedProtection } from "../config/csrf.js";

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
  captchaAnswer: z.string().trim().regex(/^\d{1,3}$/),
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

// POST /api/auth/login
router.post("/login", loginLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const challenge = req.session?.loginCaptcha;
    // Consume the challenge before checking credentials to prevent replay.
    delete req.session.loginCaptcha;
    const validation = loginSchema.safeParse(req.body);
    if (!challenge || challenge.expiresAt < Date.now() || !validation.success ||
        validation.data.captchaAnswer !== challenge.answer) {
      return req.session.save((saveError) => {
        if (saveError) return next(saveError);
        return res.status(400).json({ success: false, message: "CAPTCHA is incorrect or expired. Please try the new challenge." });
      });
    }

    const email = validation.data.email.toLowerCase();
    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user || !user.passwordHash) {
      return res.status(401).json({ success: false, message: "Invalid email or password." });
    }
    const passwordMatches = await bcrypt.compare(validation.data.password, user.passwordHash);
    if (!passwordMatches || user.accountStatus !== "active") {
      return res.status(401).json({ success: false, message: "Invalid email or password." });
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
      user: { id: user._id, name: user.name, email: user.email },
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
