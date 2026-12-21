
import nodemailer from "nodemailer";

const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });

const sendVerificationEmail = async ({ email, name, token }) => {
  const requiredVariables = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASS",
    "FRONTEND_URL",
  ];

  for (const variable of requiredVariables) {
    if (!process.env[variable]) {
      throw new Error(`${variable} is not configured`);
    }
  }

  const safeName = escapeHtml(name);

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS.replace(/\s/g, ""),
    },
  });

  const verificationLink =
    `${process.env.FRONTEND_URL}/verify-email?token=${encodeURIComponent(token)}`;

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to: email,
    subject: "Verify your Krammer account",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
        <h2>Welcome to Krammer, ${safeName}!</h2>
        <p>Please verify your email address to activate your account.</p>
        <a href="${verificationLink}"
           style="display: inline-block; padding: 12px 24px;
           background: #10069f; color: white; text-decoration: none;
           border-radius: 6px;">
          Verify Email
        </a>
        <p>This verification link will expire in 30 minutes.</p>
        <p>If you did not create this account, please ignore this email.</p>
      </div>
    `,
  });
};

export const sendPasswordResetEmail = async ({ email, name, token }) => {
  const requiredVariables = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASS",
    "FRONTEND_URL",
  ];

  for (const variable of requiredVariables) {
    if (!process.env[variable]) {
      throw new Error(`${variable} is not configured`);
    }
  }

  const safeName = escapeHtml(name);

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS.replace(/\s/g, ""),
    },
  });

  const resetLink =
    `${process.env.FRONTEND_URL}/reset-password?token=${encodeURIComponent(token)}`;

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to: email,
    subject: "Reset your Krammer password",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
        <h2>Password reset request</h2>
        <p>Hello ${safeName},</p>
        <p>We received a request to reset your Krammer password.</p>
        <a href="${resetLink}"
           style="display: inline-block; padding: 12px 24px;
           background: #10069f; color: white; text-decoration: none;
           border-radius: 6px;">
          Reset Password
        </a>
        <p>This link expires in 30 minutes and can only be used once.</p>
        <p>If you did not request a password reset, you can ignore this email.</p>
      </div>
    `,
  });
};


const createSecurityTransporter = () => {
  const requiredVariables = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASS",
  ];

  for (const variable of requiredVariables) {
    if (!process.env[variable]) {
      throw new Error(`${variable} is not configured`);
    }
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS.replace(/\s/g, ""),
    },
  });
};

export const sendPasswordChangedEmail = async ({ email, name }) => {
  const safeName = escapeHtml(name);
  const transporter = createSecurityTransporter();

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to: email,
    subject: "Your Krammer password was changed",
    text: `Hello ${safeName}, your Krammer account password was changed successfully. If you did not make this change, contact Krammer support immediately and secure your account.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#222">
        <h2>Your Krammer password was changed</h2>
        <p>Hello ${safeName},</p>
        <p>Your Krammer account password was changed successfully.</p>
        <p><strong>If you did not make this change</strong>, contact Krammer support immediately and secure your account.</p>
        <p style="color:#777;font-size:12px">This is an automated account security notification. Please do not reply.</p>
      </div>
    `,
  });
};

export const sendLoginAlertEmail = async ({ email, name }) => {
  const safeName = escapeHtml(name);
  const transporter = createSecurityTransporter();

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to: email,
    subject: "New login to your Krammer account",
    text: `Hello ${safeName}, a successful login to your Krammer account was just completed. If this wasn't you, change your password immediately.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#222">
        <h2>New login to your Krammer account</h2>
        <p>Hello ${safeName},</p>
        <p>A successful login to your Krammer account was just completed.</p>
        <p>If this wasn't you, change your password immediately and contact Krammer support.</p>
        <p style="color:#777;font-size:12px">This is an automated account security notification. Please do not reply.</p>
      </div>
    `,
  });
};

export default sendVerificationEmail;
