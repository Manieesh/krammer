
import nodemailer from "nodemailer";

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
        <h2>Welcome to Krammer, ${name}!</h2>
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

export default sendVerificationEmail;
