import { Router } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";

import User from "../models/User.js";
import {
  generateToken,
  csrfSynchronisedProtection,
} from "../config/csrf.js";

const router = Router();

const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many registration attempts. Try again later." },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many login attempts. Try again later." },
});

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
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
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/register
router.post("/register", registrationLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const validation = registerSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration details",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { name, password } = validation.data;
    const email = validation.data.email.toLowerCase();

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, passwordHash });

    return res.status(201).json({
      success: true,
      message: "Account created successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }
    next(error);
  }
});

// POST /api/auth/login
router.post("/login", loginLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const validation = loginSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid email or password format",
      });
    }

    const email = validation.data.email.toLowerCase();
    const { password } = validation.data;
    const user = await User.findOne({ email }).select("+passwordHash");

    if (!user || !user.passwordHash) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches || user.accountStatus !== "active") {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (user.twoFactorEnabled) {
      return res.status(403).json({
        success: false,
        message: "Two-factor authentication is required",
        requiresTwoFactor: true,
      });
    }

    req.session.regenerate((error) => {
      if (error) return next(error);

      req.session.userId = user._id.toString();
      req.session.authenticatedAt = Date.now();

      req.session.save((saveError) => {
        if (saveError) return next(saveError);

        return res.status(200).json({
          success: true,
          message: "Login successful",
          authenticated: true,
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
            emailVerified: user.emailVerified,
            twoFactorEnabled: user.twoFactorEnabled,
          },
        });
      });
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/auth/me
router.get("/me", async (req, res, next) => {
  try {
    if (!req.session?.userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const user = await User.findById(req.session.userId);
    if (!user || user.accountStatus !== "active") {
      return req.session.destroy((error) => {
        if (error) return next(error);

        res.clearCookie("krammer.sid", {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
        });

        return res.status(401).json({
          success: false,
          message: "Session is no longer valid",
        });
      });
    }

    return res.status(200).json({
      success: true,
      authenticated: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/logout
router.post("/logout", csrfSynchronisedProtection, (req, res, next) => {
  if (!req.session) {
    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  }

  req.session.destroy((error) => {
    if (error) return next(error);

    res.clearCookie("krammer.sid", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
    });
  });
});

export default router;
