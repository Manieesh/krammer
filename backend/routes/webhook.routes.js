import { Router } from "express";
import Device from "../models/Device.js";
import DeviceCommand from "../models/DeviceCommand.js";
import IncomingReply from "../models/IncomingReply.js";
import requireAuth from "../middleware/requireAuth.js";
import { getSmsProvider, normalizeSim } from "../services/smsProvider.adapter.js";

const router = Router();

router.get("/unmatched-replies", requireAuth, async (req, res, next) => {
  try {
    if (req.user.role !== "superadmin") {
      return res.status(403).json({ success: false, code: "SUPERADMIN_REQUIRED", message: "Only Super Admin can review unmatched replies." });
    }
    const replies = await IncomingReply.find({ status: "unmatched" }).sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ success: true, replies });
  } catch (error) {
    return next(error);
  }
});

router.post("/incoming-sms", async (req, res, next) => {
  try {
    const provider = getSmsProvider();
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    let parsed;
    try {
      provider.verifyWebhook(rawBody, req.headers);
      parsed = provider.parseIncomingReply(rawBody);
    } catch (error) {
      return res.status(401).json({ success: false, code: "WEBHOOK_UNVERIFIED", message: error.message });
    }
    if (!parsed.providerMessageId) {
      return res.status(400).json({ success: false, code: "WEBHOOK_MESSAGE_ID_REQUIRED", message: "Incoming reply message ID is required." });
    }
    const duplicate = await IncomingReply.findOne({ providerMessageId: parsed.providerMessageId }).lean();
    if (duplicate) return res.status(200).json({ success: true, duplicate: true, status: "duplicate" });

    const sim = normalizeSim(parsed.sim);
    const devices = sim ? await Device.find({ sim: { $in: [sim, "+" + sim] } }).select("_id organisationId sim hardwareId").lean() : [];
    const exactDevices = devices.filter((device) => normalizeSim(device.sim) === sim);
    let device = exactDevices.length === 1 ? exactDevices[0] : null;
    let command = null;
    let status = "unmatched";

    if (device) {
      const pending = await DeviceCommand.find({
        organisationId: device.organisationId,
        deviceId: device._id,
        status: { $in: ["Pending", "Sent", "Delivered"] },
      }).sort({ createdAt: -1 }).lean();
      if (parsed.correlationId) {
        command = pending.find((item) => item.providerCorrelationId === parsed.correlationId) || null;
      } else if (pending.length === 1) {
        command = pending[0];
      }
      if (command) status = "matched";
      else device = null;
    }

    const incoming = await IncomingReply.create({
      providerMessageId: parsed.providerMessageId,
      organisationId: device?.organisationId || null,
      deviceId: device?._id || null,
      commandId: command?._id || null,
      sim,
      correlationId: parsed.correlationId,
      success: parsed.success,
      reply: parsed.reply,
      raw: parsed.raw,
      providerSource: parsed.simulated ? "mock" : "airtel",
      status,
    });

    if (!command) return res.status(200).json({ success: true, unmatched: true, status: "unmatched", incomingReplyId: incoming._id });

    const commandStatus = parsed.success ? "Replied" : "Failed";
    await DeviceCommand.updateOne(
      { _id: command._id, organisationId: command.organisationId },
      {
        $set: {
          status: commandStatus,
          response: parsed.reply,
          rawControllerResponse: parsed.raw,
          replyReceivedAt: new Date(),
          processedAt: new Date(),
          simulated: parsed.simulated,
        },
      }
    );

    if (parsed.success && (command.commandType === "VALVE_OPEN" || command.commandType === "VALVE_CLOSE")) {
      await Device.updateOne(
        { _id: command.deviceId, organisationId: command.organisationId },
        { $set: { open: command.commandType === "VALVE_OPEN" } }
      );
    }

    return res.status(200).json({ success: true, matched: true, status: commandStatus, incomingReplyId: incoming._id });
  } catch (error) {
    return next(error);
  }
});

export default router;
