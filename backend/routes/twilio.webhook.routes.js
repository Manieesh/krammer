import { Router } from "express";
import twilio from "twilio";
import SmsMessage from "../models/SmsMessage.js";

const router = Router();

function isValidTwilioRequest(req) {
  const token = process.env.TWILIO_AUTH_TOKEN;
  const baseUrl = process.env.TWILIO_WEBHOOK_URL?.replace(/\/$/, "");
  if (!token || !baseUrl) return false;
  const signature = req.get("X-Twilio-Signature") || "";
  const url = `${baseUrl}${req.originalUrl}`;
  return twilio.validateRequest(token, signature, url, req.body || {});
}

router.post("/incoming", async (req, res) => {
  if (!isValidTwilioRequest(req)) {
    return res.status(403).type("text/plain").send("Invalid Twilio signature");
  }

  const { MessageSid, From, To, Body } = req.body || {};
  if (!MessageSid || !From || !To) {
    return res.status(400).type("text/plain").send("Missing Twilio message fields");
  }

  try {
    const prior = await SmsMessage.findOne({ messageSid: MessageSid }).lean();
    if (prior) return res.status(200).type("text/xml").send("<Response></Response>");

    // Attach a reply to the owner of the most recent test SMS sent to this phone.
    // This is intentionally limited to the configured personal-number test flow.
    const latestOutbound = await SmsMessage.findOne({
      direction: "outgoing",
      from: To,
      to: From,
    }).sort({ createdAt: -1 }).lean();

    if (latestOutbound) {
      await SmsMessage.create({
        userId: latestOutbound.userId,
        direction: "incoming",
        messageSid: MessageSid,
        relatedMessageSid: latestOutbound.messageSid,
        from: From,
        to: To,
        body: String(Body || "").slice(0, 1600),
        status: "received",
        providerCreatedAt: new Date(),
      });
    }

    return res.status(200).type("text/xml").send("<Response></Response>");
  } catch (error) {
    if (error.code === 11000) return res.status(200).type("text/xml").send("<Response></Response>");
    console.error("Twilio inbound webhook failed:", error.message);
    return res.status(500).type("text/plain").send("Webhook processing failed");
  }
});

router.post("/status", async (req, res) => {
  if (!isValidTwilioRequest(req)) {
    return res.status(403).type("text/plain").send("Invalid Twilio signature");
  }

  const { MessageSid, MessageStatus, ErrorCode } = req.body || {};
  if (!MessageSid || !MessageStatus) return res.status(400).send("Missing status fields");

  const allowed = new Set(["accepted", "queued", "sending", "sent", "delivered", "undelivered", "failed"]);
  const status = allowed.has(MessageStatus) ? MessageStatus : "unknown";

  try {
    await SmsMessage.findOneAndUpdate(
      { messageSid: MessageSid, direction: "outgoing" },
      { $set: { status, errorCode: String(ErrorCode || "") } }
    );
    return res.sendStatus(200);
  } catch (error) {
    console.error("Twilio status webhook failed:", error.message);
    return res.sendStatus(500);
  }
});

export default router;
