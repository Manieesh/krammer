
import { Router } from "express";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import rateLimit from "express-rate-limit";
import { z } from "zod";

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
        console.error("Verification email delivery failed.");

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
        console.error("Resend verification email failed.");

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
        console.error("Password reset email delivery failed.");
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
      user.sessionVersion = (user.sessionVersion || 0) + 1;
      user.passwordResetTokenHash = undefined;
      user.passwordResetExpires = undefined;
      await user.save();

      try {
        await sendPasswordChangedEmail({
          email: user.email,
          name: user.name,
        });
      } catch (emailError) {
        console.error("Password changed notification email failed.");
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

      req.session.regenerate((error) => {
        if (error) return next(error);

        req.session.userId = user._id.toString();
        req.session.sessionVersion = user.sessionVersion || 0;
        req.session.authenticatedAt = Date.now();

        req.session.save((saveError) => {
          if (saveError) return next(saveError);

          // Security notification is best-effort: email delivery must not block login.
          sendLoginAlertEmail({
            email: user.email,
            name: user.name,
          }).catch((emailError) => {
            console.error("Login notification email failed.");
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

      req.session.regenerate((error) => {
        if (error) return next(error);

        req.session.userId = user._id.toString();
        req.session.sessionVersion = user.sessionVersion || 0;
        req.session.authenticatedAt = Date.now();

        req.session.save((saveError) => {
          if (saveError) return next(saveError);

          sendLoginAlertEmail({
            email: user.email,
            name: user.name,
          }).catch((emailError) => {
            console.error("Google login notification email failed.");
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




// Phone OTP authentication (MSG91)
const phoneSchema = z.string().regex(/^\+[1-9]\d{7,14}$/);
const sendPhoneOtpSchema = z.object({
  phoneNumber: phoneSchema,
  name: z.string().trim().min(2).max(80).optional(),
});
const verifyPhoneOtpSchema = z.object({
  phoneNumber: phoneSchema,
  otp: z.string().regex(/^\d{6}$/),
});
const phoneSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const phoneVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

async function msg91Request(url, method = "GET") {
  const authKey = process.env.MSG91_AUTH_KEY;
  if (!authKey || !process.env.MSG91_OTP_TEMPLATE_ID) {
    const error = new Error("Phone verification is not configured on the server.");
    error.statusCode = 503;
    throw error;
  }
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: { authkey: authKey, "Content-Type": "application/json", accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
  } catch (providerError) {
    console.error("MSG91 OTP provider request could not be reached.", {
      name: providerError?.name || "ProviderNetworkError",
    });
    const error = new Error("Krammer could not reach MSG91. Check your internet connection and try again.");
    error.statusCode = 502;
    error.expose = true;
    throw error;
  }

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("MSG91 OTP provider request failed.", { status: response.status });
    const message = response.status === 401
      ? "MSG91 rejected the Authkey. Check that the backend .env contains the correct active Authkey and that its IP security allows this server."
      : response.status === 400
        ? "MSG91 rejected the OTP request. Check the OTP Template ID, approved template status, Sender ID, DLT mapping, and phone number format."
        : "MSG91 is temporarily unable to process this request. Please try again later.";
    const error = new Error(message);
    error.statusCode = 502;
    error.expose = true;
    throw error;
  }
  return result;
}

// Optional phone verification during email/password registration.
// The account is created only after MSG91 confirms the OTP.
const phoneRegistrationSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  phoneNumber: phoneSchema,
});

router.post(
  "/register/send-phone-otp",
  phoneSendLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      const validation = phoneRegistrationSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ success: false, message: "Enter valid registration details and a phone number with country code." });
      }

      const { name, password, phoneNumber } = validation.data;
      const email = validation.data.email.toLowerCase();
      const existingEmail = await User.findOne({ email }).select("_id");
      if (existingEmail) {
        return res.status(409).json({ success: false, message: "An account with this email already exists. Please log in instead." });
      }
      const existingPhone = await User.findOne({ phoneNumber }).select("_id");
      if (existingPhone) {
        return res.status(409).json({ success: false, message: "This phone number is already linked to a Krammer account. Log in using the phone login option." });
      }

      const lastSentAt = req.session.phoneOtpSentAt || 0;
      if (Date.now() - lastSentAt < 30 * 1000) {
        return res.status(429).json({ success: false, message: "Please wait 30 seconds before requesting another OTP." });
      }

      const query = new URLSearchParams({
        template_id: process.env.MSG91_OTP_TEMPLATE_ID,
        mobile: phoneNumber.replace("+", ""),
        otp_length: "6",
        otp_expiry: "5",
        realTimeResponse: "1",
      });
      const sendResult = await msg91Request(`https://control.msg91.com/api/v5/otp?${query.toString()}`, "POST");
      if (sendResult.type !== "success" || !sendResult.request_id) {
        const error = new Error("MSG91 could not accept the registration OTP. Check your Authkey, approved template, Sender ID and DLT mapping.");
        error.statusCode = 502;
        error.expose = true;
        throw error;
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const requestedAt = Date.now();
      req.session.pendingPhoneRegistration = {
        name,
        email,
        passwordHash,
        phoneNumber,
        requestId: String(sendResult.request_id),
        requestedAt,
      };
      req.session.pendingPhoneAuth = {
        phoneNumber,
        name,
        requestId: String(sendResult.request_id),
        requestedAt,
      };
      req.session.phoneOtpSentAt = requestedAt;
      await new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));

      return res.status(200).json({
        success: true,
        requestAccepted: true,
        message: "MSG91 accepted the verification request. Your account will be created only after your phone number is verified.",
        expiresInSeconds: 300,
      });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/register/resend-phone-otp",
  phoneSendLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      const pending = req.session.pendingPhoneRegistration;
      if (!pending?.phoneNumber || !pending?.email) {
        return res.status(400).json({ success: false, message: "Your registration session expired. Please start registration again." });
      }
      const lastSentAt = req.session.phoneOtpSentAt || 0;
      if (Date.now() - lastSentAt < 30 * 1000) {
        return res.status(429).json({ success: false, message: "Please wait 30 seconds before requesting another OTP." });
      }
      const query = new URLSearchParams({
        template_id: process.env.MSG91_OTP_TEMPLATE_ID,
        mobile: pending.phoneNumber.replace("+", ""),
        otp_length: "6",
        otp_expiry: "5",
        realTimeResponse: "1",
      });
      const sendResult = await msg91Request(`https://control.msg91.com/api/v5/otp?${query.toString()}`, "POST");
      if (sendResult.type !== "success" || !sendResult.request_id) {
        const error = new Error("MSG91 could not accept the resend request. Check the OTP configuration and try again.");
        error.statusCode = 502;
        error.expose = true;
        throw error;
      }
      const requestedAt = Date.now();
      req.session.pendingPhoneRegistration.requestId = String(sendResult.request_id);
      req.session.pendingPhoneRegistration.requestedAt = requestedAt;
      req.session.pendingPhoneAuth = {
        phoneNumber: pending.phoneNumber,
        name: pending.name,
        requestId: String(sendResult.request_id),
        requestedAt,
      };
      req.session.phoneOtpSentAt = requestedAt;
      await new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
      return res.status(200).json({
        success: true,
        requestAccepted: true,
        message: "MSG91 accepted the resend request. SMS delivery is not confirmed yet.",
      });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/register/verify-phone-otp",
  phoneVerifyLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      const validation = verifyPhoneOtpSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ success: false, message: "Enter the valid 6-digit OTP." });
      }

      const { phoneNumber, otp } = validation.data;
      const pending = req.session.pendingPhoneRegistration;
      if (!pending || pending.phoneNumber !== phoneNumber || Date.now() - pending.requestedAt > 5 * 60 * 1000) {
        return res.status(400).json({ success: false, message: "Your registration OTP has expired. Request a new code to continue." });
      }

      const query = new URLSearchParams({ otp, mobile: phoneNumber.replace("+", "") });
      const verifyResult = await msg91Request(`https://control.msg91.com/api/v5/otp/verify?${query.toString()}`);
      if (verifyResult.type !== "success") {
        return res.status(400).json({ success: false, message: "The OTP is incorrect or has expired. Please try again." });
      }

      const existingEmail = await User.findOne({ email: pending.email }).select("_id");
      if (existingEmail) {
        return res.status(409).json({ success: false, message: "An account with this email was created meanwhile. Please log in." });
      }
      const existingPhone = await User.findOne({ phoneNumber }).select("_id");
      if (existingPhone) {
        return res.status(409).json({ success: false, message: "This phone number is already linked to an account. Please use phone login." });
      }

      const { token, tokenHash, expiresAt } = createVerificationToken();
      const user = await User.create({
        name: pending.name,
        email: pending.email,
        passwordHash: pending.passwordHash,
        phoneNumber,
        phoneVerified: true,
        emailVerified: false,
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpires: expiresAt,
      });

      req.session.pendingPhoneRegistration = undefined;
      req.session.pendingPhoneAuth = undefined;
      req.session.phoneOtpSentAt = undefined;
      await new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));

      let verificationEmailSent = true;
      try {
        await sendVerificationEmail({ email: user.email, name: user.name, token });
      } catch (emailError) {
        verificationEmailSent = false;
        console.error("Registration verification email delivery failed.");
      }

      return res.status(201).json({
        success: true,
        message: verificationEmailSent
          ? "Phone verified and account created. Check your email to complete email verification."
          : "Phone verified and account created, but the verification email could not be sent. Request it again from the login page.",
        phoneVerified: true,
        emailVerified: false,
        verificationEmailSent,
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ success: false, message: "An account already exists with this email or phone number." });
      }
      next(error);
    }
  }
);

router.post(
  "/phone/send-otp",
  phoneSendLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      const validation = sendPhoneOtpSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ success: false, message: "Enter a valid phone number with country code." });
      }

      const { phoneNumber, name } = validation.data;
      const lastSentAt = req.session.phoneOtpSentAt || 0;
      if (Date.now() - lastSentAt < 30 * 1000) {
        return res.status(429).json({ success: false, message: "Please wait 30 seconds before requesting another OTP." });
      }

      const query = new URLSearchParams({
        template_id: process.env.MSG91_OTP_TEMPLATE_ID,
        mobile: phoneNumber.replace("+", ""),
        otp_length: "6",
        otp_expiry: "5",
        realTimeResponse: "1",
      });
      const sendResult = await msg91Request(`https://control.msg91.com/api/v5/otp?${query.toString()}`, "POST");
      if (sendResult.type !== "success" || !sendResult.request_id) {
        console.error("MSG91 did not accept the OTP request.", {
          type: sendResult.type || "unknown",
          message: typeof sendResult.message === "string" ? sendResult.message.slice(0, 160) : undefined,
        });
        const error = new Error("MSG91 could not accept the OTP request. Check your OTP template, Sender ID, DLT mapping, and Authkey.");
        error.statusCode = 502;
        error.expose = true;
        throw error;
      }

      const requestedAt = Date.now();
      req.session.pendingPhoneAuth = {
        phoneNumber,
        name: name || "",
        requestId: String(sendResult.request_id),
        requestedAt,
      };
      req.session.phoneOtpSentAt = requestedAt;
      await new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));

      return res.status(200).json({
        success: true,
        requestAccepted: true,
        requestId: String(sendResult.request_id),
        message: "MSG91 accepted the OTP request. SMS delivery is not confirmed yet. You can check its delivery status below.",
        expiresInSeconds: 300,
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/auth/phone/status
// MSG91 delivery reports can lag behind the initial OTP API response.
router.get("/phone/status", async (req, res, next) => {
  try {
    const pending = req.session?.pendingPhoneAuth;
    if (!pending?.requestId || !pending?.requestedAt) {
      return res.status(404).json({
        success: false,
        message: "No active OTP request was found. Request a new code.",
      });
    }

    const requestedDate = new Date(pending.requestedAt);
    const dateParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(requestedDate);
    const date = Object.fromEntries(dateParts.map((part) => [part.type, part.value]));
    const reportDate = `${date.year}-${date.month}-${date.day}`;
    const query = new URLSearchParams({
      startDate: reportDate,
      endDate: reportDate,
      requestId: pending.requestId,
      fields: "requestDate,status,deliveryDate,deliveryTime,telNum,requestId,failureReason,statusCode,pauseReason",
      limit: "10",
    });
    const report = await msg91Request(
      `https://control.msg91.com/api/v5/report/logs/p/otp?${query.toString()}`
    );
    const rows = Array.isArray(report.data) ? report.data : [];
    const row = rows.find((item) => String(item.requestId || "") === pending.requestId);

    if (!row) {
      return res.status(200).json({
        success: true,
        status: "pending",
        message: "MSG91 has accepted the request, but its delivery report is not available yet. Please wait a little and check again.",
      });
    }

    const providerStatus = String(row.status || "").toLowerCase();
    if (providerStatus === "delivered" || providerStatus === "1") {
      return res.status(200).json({
        success: true,
        status: "delivered",
        message: "MSG91 reports that the OTP SMS was delivered.",
      });
    }
    if (providerStatus === "failed" || providerStatus === "2") {
      const reason = typeof row.failureReason === "string" && row.failureReason.trim()
        ? row.failureReason.trim().slice(0, 180)
        : "The mobile network or SMS provider rejected the message.";
      return res.status(200).json({
        success: true,
        status: "failed",
        message: `MSG91 reports that the SMS was not delivered: ${reason}`,
      });
    }

    return res.status(200).json({
      success: true,
      status: "pending",
      message: "The SMS delivery report is still pending. Please check again shortly.",
    });
  } catch (error) {
    next(error);
  }
});

router.post(
  "/phone/verify-otp",
  phoneVerifyLimiter,
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      const validation = verifyPhoneOtpSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ success: false, message: "Enter the valid 6-digit OTP." });
      }

      const { phoneNumber, otp } = validation.data;
      const pending = req.session.pendingPhoneAuth;
      if (!pending || pending.phoneNumber !== phoneNumber || Date.now() - pending.requestedAt > 5 * 60 * 1000) {
        return res.status(400).json({ success: false, message: "Your OTP request has expired. Please request a new code." });
      }

      const query = new URLSearchParams({ otp, mobile: phoneNumber.replace("+", "") });
      const verifyResult = await msg91Request(`https://control.msg91.com/api/v5/otp/verify?${query.toString()}`);
      if (verifyResult.type !== "success") {
        return res.status(400).json({ success: false, message: "The OTP is incorrect or has expired. Please try again." });
      }

      let user = await User.findOne({ phoneNumber });
      if (!user) {
        if (pending.name.trim().length < 2) {
          return res.status(400).json({ success: false, message: "Enter your name to create your Krammer account." });
        }
        user = await User.create({
          name: pending.name.trim(),
          phoneNumber,
          phoneVerified: true,
          emailVerified: false,
          accountStatus: "active",
        });
      } else {
        if (user.accountStatus !== "active") {
          return res.status(403).json({ success: false, message: "This account is currently unavailable." });
        }
        user.phoneVerified = true;
        await user.save();
      }

      req.session.pendingPhoneAuth = undefined;
      req.session.phoneOtpSentAt = undefined;
      req.session.regenerate((error) => {
        if (error) return next(error);
        req.session.userId = user._id.toString();
        req.session.sessionVersion = user.sessionVersion || 0;
        req.session.authenticatedAt = Date.now();
        req.session.save((saveError) => {
          if (saveError) return next(saveError);
          if (user.email) {
            sendLoginAlertEmail({ email: user.email, name: user.name }).catch(() => {
              console.error("Phone login notification email failed.");
            });
          }
          return res.status(200).json({
            success: true,
            message: "Phone number verified. Login successful.",
            authenticated: true,
            user: {
              id: user._id,
              name: user.name,
              email: user.email || null,
              phoneNumber: user.phoneNumber,
              phoneVerified: user.phoneVerified,
              emailVerified: user.emailVerified,
            },
          });
        });
      });
    } catch (error) {
      next(error);
    }
  }
);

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

    if (
      !user ||
      user.accountStatus !== "active" ||
      (req.session.sessionVersion ?? 0) !== (user.sessionVersion || 0)
    ) {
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
        email: user.email || null,
        phoneNumber: user.phoneNumber || null,
        phoneVerified: user.phoneVerified || false,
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
