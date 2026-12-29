import { Router } from "express";
import twilio from "twilio";
import requireAuth from "../middleware/requireAuth.js";
import requireAdminAccess from "../middleware/requireAdminAccess.js";
import { csrfSynchronisedProtection } from "../config/csrf.js";

const router = Router();

router.use(requireAuth, requireAdminAccess, csrfSynchronisedProtection);

router.post("/test", async (req, res, next) => {
  try {
    const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER, TWILIO_TEST_TO } = process.env;
    const missing = [
      ["TWILIO_ACCOUNT_SID", TWILIO_ACCOUNT_SID],
      ["TWILIO_AUTH_TOKEN", TWILIO_AUTH_TOKEN],
      ["TWILIO_PHONE_NUMBER", TWILIO_PHONE_NUMBER],
      ["TWILIO_TEST_TO", TWILIO_TEST_TO],
    ].filter(([, value]) => !value).map(([key]) => key);

    if (missing.length) {
      return res.status(503).json({
        success: false,
        message: "Twilio is not fully configured.",
        missing,
      });
    }

    const e164 = /^\+[1-9]\d{7,14}$/;
    if (![TWILIO_PHONE_NUMBER, TWILIO_TEST_TO].every((number) => e164.test(number))) {
      return res.status(503).json({
        success: false,
        message: "Twilio sender and test recipient must use E.164 format (for example, +91XXXXXXXXXX).",
      });
    }

    const client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
    const message = await client.messages.create({
      from: TWILIO_PHONE_NUMBER,
      to: TWILIO_TEST_TO,
      body: "sms_customer_support",
    });

    return res.status(202).json({
      success: true,
      message: "Twilio accepted the predefined Customer Support / Chat trial template. This confirms API acceptance, not handset delivery.",
      sms: {
        sid: message.sid,
        status: message.status,
        to: message.to,
        from: message.from,
      },
    });
  } catch (error) {
    // Avoid returning credentials or raw provider request details to the browser.
    console.error("Twilio test SMS failed:", error.code || error.message);
    return res.status(502).json({
      success: false,
      message: "Twilio could not submit the test SMS. Check backend logs and Twilio trial restrictions.",
      code: error.code || "TWILIO_SEND_FAILED",
    });
  }
});

export default router;
