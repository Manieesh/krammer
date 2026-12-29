import { Router } from "express";
import twilio from "twilio";
import Device from "../models/Device.js";
import DeviceCommand from "../models/DeviceCommand.js";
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

function normalizeReply(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, " ");
}

function getValveAcknowledgement(body) {
  const normalized = normalizeReply(body);
  if (normalized === "VALVE OPEN SUCCESS") return "open";
  if (normalized === "VALVE CLOSED SUCCESS") return "closed";
  return null;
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
    if (prior) return res.sendStatus(200);

    // Controller SIM numbers are registered on their owning Krammer device.
    // Personal test numbers are intentionally not treated as controller replies.
    const device = await Device.findOne({ sim: From }).select("_id userId name hardwareId sim").lean();
    if (!device) {
      console.warn("Twilio inbound SMS received from an unregistered SIM:", From);
      return res.sendStatus(200);
    }

    const inbound = await SmsMessage.create({
      userId: device.userId,
      direction: "incoming",
      messageSid: MessageSid,
      from: From,
      to: To,
      body: String(Body || "").slice(0, 1600),
      status: "received",
      providerCreatedAt: new Date(),
    });

    // Replies from this controller are associated with the newest command
    // that has actually entered the live SMS response lifecycle.
    const pendingCommand = await DeviceCommand.findOne({
      userId: device.userId,
      deviceId: device._id,
      status: { $in: ["sms_submitted", "sms_sent", "sms_delivered", "awaiting_response"] },
    }).sort({ sentAt: -1, createdAt: -1 });

    if (pendingCommand) {
      pendingCommand.replyMessageSid = MessageSid;
      pendingCommand.rawControllerResponse = String(Body || "").slice(0, 2000);
      pendingCommand.response = "Controller response received.";
      pendingCommand.replyReceivedAt = new Date();

      const valveState = getValveAcknowledgement(Body);
      if (
        valveState === "open" && pendingCommand.commandType === "VALVE_OPEN"
      ) {
        pendingCommand.status = "acknowledged";
        pendingCommand.response = "Controller confirmed: valve OPEN.";
        pendingCommand.processedAt = new Date();
        await Device.updateOne(
          { _id: device._id, userId: device.userId },
          { $set: { open: true, online: true, lastCommunication: new Date() } }
        );
      } else if (
        valveState === "closed" && pendingCommand.commandType === "VALVE_CLOSE"
      ) {
        pendingCommand.status = "acknowledged";
        pendingCommand.response = "Controller confirmed: valve CLOSED.";
        pendingCommand.processedAt = new Date();
        await Device.updateOne(
          { _id: device._id, userId: device.userId },
          { $set: { open: false, online: true, lastCommunication: new Date() } }
        );
      } else {
        // A received SMS is not automatically a command acknowledgement.
        // Keep the command pending until a recognised response is available.
        pendingCommand.response = "Controller message received; awaiting a recognised acknowledgement.";
      }

      await pendingCommand.save();
      inbound.relatedMessageSid = pendingCommand.twilioMessageSid || "";
      await inbound.save();
    } else {
      await Device.updateOne(
        { _id: device._id, userId: device.userId },
        { $set: { online: true, lastCommunication: new Date() } }
      );
    }

    return res.sendStatus(200);
  } catch (error) {
    if (error.code === 11000) return res.sendStatus(200);
    console.error("Twilio inbound webhook failed:", error.message);
    return res.status(500).type("text/plain").send("Webhook processing failed");
  }
});

router.post("/status", async (req, res) => {
  if (!isValidTwilioRequest(req)) {
    return res.status(403).type("text/plain").send("Invalid Twilio signature");
  }

  const { MessageSid, MessageStatus, ErrorCode } = req.body || {};
  if (!MessageSid || !MessageStatus) {
    return res.status(400).send("Missing status fields");
  }

  const allowed = new Set(["accepted", "queued", "sending", "sent", "delivered", "undelivered", "failed"]);
  const status = allowed.has(MessageStatus) ? MessageStatus : "unknown";

  try {
    await SmsMessage.findOneAndUpdate(
      { messageSid: MessageSid, direction: "outgoing" },
      { $set: { status, errorCode: String(ErrorCode || "") } }
    );

    // A delivery callback is not proof that the controller executed a command.
    if (status === "delivered") {
      await DeviceCommand.findOneAndUpdate(
        { twilioMessageSid: MessageSid, status: { $in: ["sms_submitted", "sms_sent"] } },
        { $set: { status: "sms_delivered", deliveredAt: new Date() } }
      );
    } else if (status === "failed" || status === "undelivered") {
      await DeviceCommand.findOneAndUpdate(
        { twilioMessageSid: MessageSid, status: { $in: ["sms_submitted", "sms_sent", "sms_delivered"] } },
        {
          $set: {
            status: "failed",
            response: `SMS transport ${status}.`,
            processedAt: new Date(),
          },
        }
      );
    }

    return res.sendStatus(200);
  } catch (error) {
    console.error("Twilio status webhook failed:", error.message);
    return res.sendStatus(500);
  }
});

export default router;
