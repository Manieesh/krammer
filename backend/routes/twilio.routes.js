import { Router } from "express";
import twilio from "twilio";
import requireAuth from "../middleware/requireAuth.js";
import requireAdminAccess from "../middleware/requireAdminAccess.js";
import { csrfSynchronisedProtection } from "../config/csrf.js";
import SmsMessage from "../models/SmsMessage.js";

const router = Router();

router.use(requireAuth, requireAdminAccess, csrfSynchronisedProtection);

router.get("/messages", async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
    const messages = await SmsMessage.find({ userId: req.user._id })
      .sort({ createdAt: -1 }).limit(limit).lean();
    return res.json({ success: true, messages });
  } catch (error) {
    next(error);
  }
});

router.post("/test", async (req, res, next) => {
  try {
    const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER, TWILIO_TEST_TO, TWILIO_WEBHOOK_URL } = process.env;
    const missing = [
      ["TWILIO_ACCOUNT_SID", TWILIO_ACCOUNT_SID],
      ["TWILIO_AUTH_TOKEN", TWILIO_AUTH_TOKEN],
      ["TWILIO_PHONE_NUMBER", TWILIO_PHONE_NUMBER],
      ["TWILIO_TEST_TO", TWILIO_TEST_TO],
      ["TWILIO_WEBHOOK_URL", TWILIO_WEBHOOK_URL],
    ].filter(([, value]) => !value).map(([key]) => key);

    if (missing.length) {
      return res.status(503).json({ success: false, message: "Twilio is not fully configured.", missing });
    }

    const e164 = /^\+[1-9]\d{7,14}$/;
    if (![TWILIO_PHONE_NUMBER, TWILIO_TEST_TO].every((number) => e164.test(number))) {
      return res.status(503).json({ success: false, message: "Twilio sender and test recipient must use E.164 format." });
    }

    const webhookBase = TWILIO_WEBHOOK_URL.replace(/\/$/, "");
    const client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
    const message = await client.messages.create({
      from: TWILIO_PHONE_NUMBER,
      to: TWILIO_TEST_TO,
      body: "sms_customer_support",
      statusCallback: `${webhookBase}/api/twilio/webhook/status`,
    });

    await SmsMessage.create({
      userId: req.user._id,
      direction: "outgoing",
      messageSid: message.sid,
      from: message.from,
      to: message.to,
      body: "sms_customer_support",
      status: message.status || "accepted",
      providerCreatedAt: new Date(),
    });

    return res.status(202).json({
      success: true,
      message: "Twilio accepted the predefined trial template. Delivery status will update through the signed status webhook.",
      sms: { sid: message.sid, status: message.status, to: message.to, from: message.from },
    });
  } catch (error) {
    console.error("Twilio test SMS failed:", error.code || error.message);
    return res.status(502).json({
      success: false,
      message: "Twilio could not submit the test SMS. Check backend logs and Twilio trial restrictions.",
      code: error.code || "TWILIO_SEND_FAILED",
    });
  }
});

export default router;
