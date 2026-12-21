
import { Router } from "express";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import speakeasy from "speakeasy";
import QRCode from "qrcode";
import { createHash, randomBytes, createCipheriv, createDecipheriv } from "node:crypto";

import User from "../models/User.js";
import sendVerificationEmail, {
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
  sendLoginAlertEmail,
} from "../config/email.js";
import {
  generateToken,
  csrfSynchronisedProtection,
} from "../config/csrf.js";
import {
  createVerificationToken,
  hashVerificationToken,
} from "../utils/emailVerification.js";

const router = Router();
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const getTotpKey = () => {
  const key = process.env.TOTP_ENCRYPTION_KEY;
  if (!key || !/^[a-f0-9]{64}$/i.test(key)) {
    throw new Error("TOTP_ENCRYPTION_KEY must be a 64-character hexadecimal key");
  }
  return Buffer.from(key, "hex");
};

const encryptTotpSecret = (secret) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getTotpKey(), iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return `${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${encrypted.toString("hex")}`;
};

const decryptTotpSecret = (value) => {
  const [ivHex, tagHex, encryptedHex] = String(value).split(":");
  const decipher = createDecipheriv("aes-256-gcm", getTotpKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
};

const hashRecoveryCode = (code) =>
  createHash("sha256").update(code.toUpperCase()).digest("hex");

const authenticatedUser = async (req) => {
  if (!req.session?.userId) return null;
  return User.findOne({ _id: req.session.userId, accountStatus: "active" });
};

const twoFactorCodeSchema = z.object({
  code: z.string().trim().regex(/^(?:\d{6}|[A-F0-9]{4}(?:-[A-F0-9]{4}){3})$/i),
});

const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

const verificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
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

const verifySchema = z.object({
  token: z.string().length(64).regex(/^[a-f0-9]+$/i),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(254),
});

const resetPasswordSchema = z.object({
  token: z.string().length(64).regex(/^[a-f0-9]+$/i),
  password: z.string().min(8).max(128),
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
router.post(
  "/register",
  registrationLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      const validation = registerSchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid registration details",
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

      const {
        token,
        tokenHash,
        expiresAt,
      } = createVerificationToken();

      const user = await User.create({
        name,
        email,
        passwordHash,
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpires: expiresAt,
      });

      try {
        await sendVerificationEmail({ email, name, token });
      } catch (emailError) {
        console.error("Verification email delivery failed:", emailError.message);

        return res.status(201).json({
          success: true,
          message:
            "Account created, but verification email could not be sent. Please try resending it later.",
          emailVerified: false,
          verificationEmailSent: false,
        });
      }

      return res.status(201).json({
        success: true,
        message: "Account created. Please check your email to verify it.",
        emailVerified: user.emailVerified,
        verificationEmailSent: true,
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
  }
);

// POST /api/auth/verify-email
router.post(
  "/verify-email",
  verificationLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      const validation = verifySchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid or expired verification link",
        });
      }

      const tokenHash = hashVerificationToken(validation.data.token);

      const user = await User.findOne({
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpires: { $gt: new Date() },
        emailVerified: false,
      }).select("+emailVerificationTokenHash +emailVerificationExpires");

      if (!user) {
        return res.status(400).json({
          success: false,
          message: "Invalid or expired verification link",
        });
      }

      user.emailVerified = true;
      user.emailVerificationTokenHash = undefined;
      user.emailVerificationExpires = undefined;

      await user.save();

      return res.status(200).json({
        success: true,
        message: "Email verified successfully. You can now log in.",
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/auth/resend-verification
router.post(
  "/resend-verification",
  verificationLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      const emailSchema = z.object({
        email: z.string().trim().email().max(254),
      });

      const validation = emailSchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid email address.",
        });
      }

      const email = validation.data.email.toLowerCase();

      const genericResponse = {
        success: true,
        message:
          "If an unverified account exists, a verification email will be sent.",
      };

      const user = await User.findOne({ email });

      if (!user || user.emailVerified || user.accountStatus !== "active") {
        return res.status(200).json(genericResponse);
      }

      const { token, tokenHash, expiresAt } = createVerificationToken();

      user.emailVerificationTokenHash = tokenHash;
      user.emailVerificationExpires = expiresAt;

      await user.save();

      try {
        await sendVerificationEmail({
          email: user.email,
          name: user.name,
          token,
        });
      } catch (emailError) {
        console.error(
          "Resend verification email failed:",
          emailError.message
        );

        return res.status(503).json({
          success: false,
          message:
            "Unable to send the verification email. Please try again later.",
        });
      }

      return res.status(200).json(genericResponse);
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/auth/forgot-password
router.post(
  "/forgot-password",
  verificationLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      const validation = forgotPasswordSchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid email address.",
        });
      }

      const genericResponse = {
        success: true,
        message:
          "If an eligible account exists for that email, password reset instructions will be sent.",
      };

      const email = validation.data.email.toLowerCase();
      const user = await User.findOne({
        email,
        emailVerified: true,
        accountStatus: "active",
      }).select("+passwordHash");

      if (!user || !user.passwordHash) {
        return res.status(200).json(genericResponse);
      }

      const { token, tokenHash, expiresAt } = createVerificationToken();

      user.passwordResetTokenHash = tokenHash;
      user.passwordResetExpires = expiresAt;
      await user.save();

      try {
        await sendPasswordResetEmail({
          email: user.email,
          name: user.name,
          token,
        });
      } catch (emailError) {
        console.error("Password reset email delivery failed:", emailError.message);
        user.passwordResetTokenHash = undefined;
        user.passwordResetExpires = undefined;
        await user.save();
      }

      return res.status(200).json(genericResponse);
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/auth/reset-password
router.post(
  "/reset-password",
  verificationLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      const validation = resetPasswordSchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid or expired password reset link, or password does not meet requirements.",
        });
      }

      const tokenHash = hashVerificationToken(validation.data.token);
      const user = await User.findOne({
        passwordResetTokenHash: tokenHash,
        passwordResetExpires: { $gt: new Date() },
        accountStatus: "active",
      }).select("+passwordResetTokenHash +passwordResetExpires +passwordHash");

      if (!user || !user.passwordHash) {
        return res.status(400).json({
          success: false,
          message: "Invalid or expired password reset link.",
        });
      }

      user.passwordHash = await bcrypt.hash(validation.data.password, 12);
      user.passwordResetTokenHash = undefined;
      user.passwordResetExpires = undefined;
      await user.save();

      try {
        await sendPasswordChangedEmail({
          email: user.email,
          name: user.name,
        });
      } catch (emailError) {
        console.error("Password changed notification email failed:", emailError.message);
      }

      return res.status(200).json({
        success: true,
        message: "Password reset successfully. Please log in with your new password.",
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/auth/login
router.post(
  "/login",
  loginLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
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

      const passwordMatches = await bcrypt.compare(
        password,
        user.passwordHash
      );

      if (!passwordMatches || user.accountStatus !== "active") {
        return res.status(401).json({
          success: false,
          message: "Invalid email or password",
        });
      }

      if (!user.emailVerified) {
        return res.status(403).json({
          success: false,
          message: "Please verify your email before logging in.",
          requiresEmailVerification: true,
        });
      }

      if (user.twoFactorEnabled) {
        req.session.pendingTwoFactorUserId = user._id.toString();
        req.session.pendingTwoFactorAt = Date.now();
        return req.session.save((saveError) => {
          if (saveError) return next(saveError);
          return res.status(200).json({
            success: true,
            requiresTwoFactor: true,
            message: "Enter your authenticator or recovery code to finish signing in.",
          });
        });
      }

      req.session.regenerate((error) => {
        if (error) return next(error);

        req.session.userId = user._id.toString();
        req.session.authenticatedAt = Date.now();

        req.session.save((saveError) => {
          if (saveError) return next(saveError);

          // Security notification is best-effort: email delivery must not block login.
          sendLoginAlertEmail({
            email: user.email,
            name: user.name,
          }).catch((emailError) => {
            console.error("Login notification email failed:", emailError.message);
          });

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
  }
);


// POST /api/auth/google
router.post(
  "/google",
  loginLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      if (!process.env.GOOGLE_CLIENT_ID) {
        return res.status(503).json({
          success: false,
          message: "Google sign-in is not configured on the server.",
        });
      }

      const validation = z.object({
        credential: z.string().min(1).max(4096),
      }).safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "A valid Google credential is required.",
        });
      }

      const ticket = await googleClient.verifyIdToken({
        idToken: validation.data.credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      const payload = ticket.getPayload();

      if (!payload?.sub || !payload.email || payload.email_verified !== true) {
        return res.status(401).json({
          success: false,
          message: "Google could not verify this account's email address.",
        });
      }

      const email = payload.email.toLowerCase();
      let user = await User.findOne({ googleId: payload.sub }).select("+googleId");

      if (!user) {
        user = await User.findOne({ email }).select("+googleId");

        if (user) {
          if (user.accountStatus !== "active") {
            return res.status(403).json({
              success: false,
              message: "This account is currently disabled.",
            });
          }

          user.googleId = payload.sub;
          user.emailVerified = true;
          await user.save();
        } else {
          user = await User.create({
            name: (payload.name || email.split("@")[0]).trim().slice(0, 80),
            email,
            googleId: payload.sub,
            emailVerified: true,
            accountStatus: "active",
          });
        }
      }

      if (user.accountStatus !== "active") {
        return res.status(403).json({
          success: false,
          message: "This account is currently disabled.",
        });
      }

      if (user.twoFactorEnabled) {
        req.session.pendingTwoFactorUserId = user._id.toString();
        req.session.pendingTwoFactorAt = Date.now();
        return req.session.save((saveError) => {
          if (saveError) return next(saveError);
          return res.status(200).json({
            success: true,
            requiresTwoFactor: true,
            message: "Enter your authenticator or recovery code to finish signing in.",
          });
        });
      }

      req.session.regenerate((error) => {
        if (error) return next(error);

        req.session.userId = user._id.toString();
        req.session.authenticatedAt = Date.now();

        req.session.save((saveError) => {
          if (saveError) return next(saveError);

          sendLoginAlertEmail({
            email: user.email,
            name: user.name,
          }).catch((emailError) => {
            console.error("Google login notification email failed:", emailError.message);
          });

          return res.status(200).json({
            success: true,
            message: "Google sign-in successful",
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
      if (error.message?.includes("Token used too late") ||
          error.message?.includes("Invalid token") ||
          error.message?.includes("Wrong recipient")) {
        return res.status(401).json({
          success: false,
          message: "Google sign-in could not be verified. Please try again.",
        });
      }
      next(error);
    }
  }
);



// POST /api/auth/2fa/login/verify
router.post("/2fa/login/verify", verificationLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const validation = twoFactorCodeSchema.safeParse(req.body);
    if (!validation.success || !req.session?.pendingTwoFactorUserId) {
      return res.status(400).json({ success: false, message: "A valid sign-in challenge and code are required." });
    }

    const challengeAge = Date.now() - Number(req.session.pendingTwoFactorAt || 0);
    if (challengeAge > 5 * 60 * 1000 || challengeAge < 0) {
      delete req.session.pendingTwoFactorUserId;
      delete req.session.pendingTwoFactorAt;
      return req.session.save(() => res.status(401).json({ success: false, message: "Your sign-in challenge expired. Please sign in again." }));
    }

    const account = await User.findById(req.session.pendingTwoFactorUserId).select("+totpSecret +recoveryCodes");
    if (!account || account.accountStatus !== "active" || !account.twoFactorEnabled || !account.totpSecret) {
      return res.status(401).json({ success: false, message: "The sign-in challenge is no longer valid. Please sign in again." });
    }

    const supplied = validation.data.code.toUpperCase();
    let verified = false;
    let usedRecoveryCode = false;
    if (/^\\d{6}$/.test(supplied)) {
      verified = speakeasy.totp.verify({
        secret: decryptTotpSecret(account.totpSecret),
        encoding: "base32",
        token: supplied,
        window: 1,
      });
    } else {
      const digest = hashRecoveryCode(supplied);
      const index = account.recoveryCodes.indexOf(digest);
      if (index !== -1) {
        account.recoveryCodes.splice(index, 1);
        await account.save();
        verified = true;
        usedRecoveryCode = true;
      }
    }

    if (!verified) return res.status(401).json({ success: false, message: "The authenticator or recovery code is invalid." });

    const userId = account._id.toString();
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.userId = userId;
      req.session.authenticatedAt = Date.now();
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        sendLoginAlertEmail({ email: account.email, name: account.name }).catch((emailError) => {
          console.error("2FA login notification email failed:", emailError.message);
        });
        return res.status(200).json({
          success: true,
          authenticated: true,
          message: usedRecoveryCode
            ? "Sign-in successful. Your recovery code has been used."
            : "Sign-in successful.",
        });
      });
    });
  } catch (error) { next(error); }
});

// GET /api/auth/2fa/status
router.get("/2fa/status", async (req, res, next) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ success: false, message: "Authentication required" });
    return res.status(200).json({ success: true, enabled: user.twoFactorEnabled });
  } catch (error) { next(error); }
});

// POST /api/auth/2fa/setup
router.post("/2fa/setup", verificationLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ success: false, message: "Authentication required" });
    if (user.twoFactorEnabled) return res.status(409).json({ success: false, message: "Two-factor authentication is already enabled." });

    const secret = speakeasy.generateSecret({ name: `Krammer (${user.email})`, issuer: "Krammer", length: 20 });
    user.totpPendingSecret = encryptTotpSecret(secret.base32);
    await user.save();

    const qrCodeDataUrl = await QRCode.toDataURL(secret.otpauth_url);
    return res.status(200).json({
      success: true,
      qrCodeDataUrl,
      manualEntryKey: secret.base32,
      message: "Scan the QR code with your authenticator app, then enter its six-digit code to enable 2FA.",
    });
  } catch (error) { next(error); }
});

// POST /api/auth/2fa/enable
router.post("/2fa/enable", verificationLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const validation = twoFactorCodeSchema.safeParse(req.body);
    if (!validation.success || !/^\d{6}$/.test(validation.data?.code || "")) {
      return res.status(400).json({ success: false, message: "Enter a valid six-digit authenticator code." });
    }

    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ success: false, message: "Authentication required" });

    const account = await User.findById(user._id).select("+totpPendingSecret");
    if (!account?.totpPendingSecret) return res.status(400).json({ success: false, message: "Start 2FA setup before enabling it." });

    const secret = decryptTotpSecret(account.totpPendingSecret);
    const verified = speakeasy.totp.verify({ secret, encoding: "base32", token: validation.data.code, window: 1 });
    if (!verified) return res.status(400).json({ success: false, message: "The code is incorrect or expired. Try the latest code." });

    const recoveryCodes = Array.from({ length: 10 }, () => {
      const raw = randomBytes(8).toString("hex").toUpperCase();
      return raw.match(/.{1,4}/g).join("-");
    });

    account.totpSecret = encryptTotpSecret(secret);
    account.totpPendingSecret = undefined;
    account.recoveryCodes = recoveryCodes.map(hashRecoveryCode);
    account.twoFactorEnabled = true;
    await account.save();

    return res.status(200).json({
      success: true,
      message: "Two-factor authentication enabled. Save these recovery codes now; they will not be shown again.",
      recoveryCodes,
    });
  } catch (error) { next(error); }
});

// POST /api/auth/2fa/disable
router.post("/2fa/disable", verificationLimiter, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const validation = twoFactorCodeSchema.safeParse(req.body);
    if (!validation.success) return res.status(400).json({ success: false, message: "Enter a valid authenticator or recovery code." });

    const user = await authenticatedUser(req);
    if (!user) return res.status(401).json({ success: false, message: "Authentication required" });

    const account = await User.findById(user._id).select("+totpSecret +recoveryCodes");
    if (!account?.twoFactorEnabled || !account.totpSecret) {
      return res.status(400).json({ success: false, message: "Two-factor authentication is not enabled." });
    }

    const supplied = validation.data.code.toUpperCase();
    let verified = false;
    if (/^\d{6}$/.test(supplied)) {
      verified = speakeasy.totp.verify({
        secret: decryptTotpSecret(account.totpSecret),
        encoding: "base32",
        token: supplied,
        window: 1,
      });
    } else {
      const digest = hashRecoveryCode(supplied);
      const index = account.recoveryCodes.indexOf(digest);
      if (index !== -1) {
        account.recoveryCodes.splice(index, 1);
        verified = true;
      }
    }

    if (!verified) return res.status(401).json({ success: false, message: "The code is invalid." });

    account.twoFactorEnabled = false;
    account.totpSecret = undefined;
    account.totpPendingSecret = undefined;
    account.recoveryCodes = [];
    await account.save();

    return res.status(200).json({ success: true, message: "Two-factor authentication disabled." });
  } catch (error) { next(error); }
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
