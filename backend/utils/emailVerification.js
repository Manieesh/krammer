
import crypto from "node:crypto";

export const createVerificationToken = () => {
  const token = crypto.randomBytes(32).toString("hex");

  const tokenHash = crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");

  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  return {
    token,
    tokenHash,
    expiresAt,
  };
};

export const hashVerificationToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");
