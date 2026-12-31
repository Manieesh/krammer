import { Router } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import Organisation from "../models/Organisation.js";
import requireAuth from "../middleware/requireAuth.js";
import requireAdminAccess from "../middleware/requireAdminAccess.js";
import requireOrganisationContext from "../middleware/requireOrganisationContext.js";
import { csrfSynchronisedProtection } from "../config/csrf.js";

const router = Router();
router.use(requireAuth, requireOrganisationContext);

function encryptionKey() {
  const key = Buffer.from(process.env.KRAMMER_CREDENTIAL_ENCRYPTION_KEY || "", "base64");
  if (key.length !== 32) throw new Error("KRAMMER_CREDENTIAL_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  return key;
}
function encrypt(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}
function decrypt(value) {
  const [iv, tag, data] = value.split(".");
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8"));
}

router.get("/", requireAdminAccess, async (req, res, next) => {
  try {
    const org = await Organisation.findById(req.organisationId).select("+smsGatewayEncrypted");
    const credentials = org?.smsGatewayEncrypted ? decrypt(org.smsGatewayEncrypted) : null;
    return res.json({ success: true, provider: "Airtel IQ", simulated: true, configured: Boolean(credentials), setupStatus: credentials ? "Credentials saved · simulation only" : "Not configured", credentials: credentials ? { apiKey: "••••••••", apiSecret: credentials.apiSecret ? "••••••••" : "", senderId: credentials.senderId || "", endpoint: credentials.endpoint || "" } : null });
  } catch (error) { return next(error); }
});

router.put("/", requireAdminAccess, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const schema = z.object({
      apiKey: z.string().trim().max(512).optional().default(""),
      apiSecret: z.string().trim().max(512).optional().default(""),
      senderId: z.string().trim().max(40).optional().default(""),
      endpoint: z.union([
        z.literal(""),
        z.string().trim().url().max(500),
      ]).optional().default(""),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Enter a valid Airtel IQ API key and optional gateway details." });
    const endpoint = parsed.data.endpoint;
    if (endpoint && new URL(endpoint).protocol !== "https:") return res.status(400).json({ success: false, message: "Gateway endpoint must use HTTPS." });
    const org = await Organisation.findById(req.organisationId).select("+smsGatewayEncrypted");
    const current = org?.smsGatewayEncrypted ? decrypt(org.smsGatewayEncrypted) : null;
    const settings = { ...parsed.data, apiKey: parsed.data.apiKey || current?.apiKey || "", apiSecret: parsed.data.apiSecret || current?.apiSecret || "" };
    if (settings.apiKey.length < 8) return res.status(400).json({ success: false, message: "Enter an Airtel IQ API key with at least 8 characters." });
    await Organisation.updateOne({ _id: req.organisationId }, { $set: { smsGatewayEncrypted: encrypt(settings) } });
    return res.json({ success: true, configured: true, simulated: true, message: "Airtel IQ settings saved securely. Gateway delivery is simulated; no SMS is sent." });
  } catch (error) { return next(error); }
});

router.delete("/", requireAdminAccess, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    await Organisation.updateOne({ _id: req.organisationId }, { $set: { smsGatewayEncrypted: "" } });
    return res.json({ success: true, configured: false, simulated: true, message: "Airtel IQ settings removed. No SMS was sent." });
  } catch (error) { return next(error); }
});

export default router;
