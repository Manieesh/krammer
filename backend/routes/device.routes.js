import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";

import Device from "../models/Device.js";
import DeviceCommand from "../models/DeviceCommand.js";
import requireAuth from "../middleware/requireAuth.js";
import requireAdminAccess from "../middleware/requireAdminAccess.js";
import { csrfSynchronisedProtection } from "../config/csrf.js";
import { buildControllerCommand, getSimulationResponse, isCustomerCommandAllowed } from "../services/controllerCommand.service.js";
import { sendTextbeeSms } from "../services/textbee.service.js";

const router = Router();

router.use(requireAuth);

const createDeviceSchema = z.object({
  name: z.string().trim().min(1).max(40),
  hardwareId: z.string().trim().regex(/^[A-Za-z0-9]{10}$/, "Serial ID must contain exactly 10 letters and numbers."),
  sim: z.string().trim().min(1).max(20),
  online: z.boolean().optional().default(false),
  open: z.boolean().optional().default(false),
});

const updateDeviceSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  hardwareId: z.string().trim().regex(/^[A-Za-z0-9]{10}$/, "Serial ID must contain exactly 10 letters and numbers.").optional(),
  sim: z.string().trim().min(1).max(20).optional(),
  online: z.boolean().optional(),
  open: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0);

const commandSchema = z.object({
  commandType: z.enum([
    "VALVE_OPEN", "VALVE_CLOSE", "VALVE_STATUS", "SERIAL_UPDATE", "CLOCK_UPDATE",
    "ALARM_UPDATE", "SHUTDOWN_UPDATE", "CLEAR_MESSAGES",
    "ADD_AUTHORIZED_NUMBER", "DELETE_AUTHORIZED_NUMBER",
    "ALARM_INFO", "CONTROLLER_INFO",
  ]),
  parameters: z.record(z.string(), z.unknown()).optional().default({}),
});

const isObjectId = (value) => mongoose.isValidObjectId(value);
const getIndiaDateKey = () => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};




// POST /api/devices/test-sms. Admin-only harmless TextBee connectivity test.
router.post("/test-sms", requireAdminAccess, csrfSynchronisedProtection, async (req, res) => {
  const validation = z.object({
    recipient: z.string().trim().regex(/^\\+?[1-9]\\d{7,14}$/, "Enter a valid international mobile number."),
  }).safeParse(req.body);
  if (!validation.success) {
    return res.status(400).json({ success: false, message: "Enter a valid mobile number with country code." });
  }
  try {
    const raw = validation.data.recipient.replace(/[\\s()-]/g, "");
    const recipient = raw.startsWith("+") ? raw : raw.length === 10 ? `+91${raw}` : `+${raw}`;
    const result = await sendTextbeeSms({
      recipient,
      message: "Krammer test SMS: TextBee connection is working. This is a test message; no controller command was sent.",
    });
    return res.status(200).json({
      success: true,
      message: "TextBee accepted the test SMS for processing. Check your phone for receipt.",
      status: "queued",
      smsBatchId: result.smsBatchId || null,
    });
  } catch (error) {
    return res.status(502).json({
      success: false,
      message: "TextBee could not accept the test SMS. Check the gateway connection and server configuration.",
    });
  }
});

// GET /api/devices
router.get("/", async (req, res, next) => {
  try {
    const devices = await Device.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ success: true, devices });
  } catch (error) {
    next(error);
  }
});

// POST /api/devices
router.post("/", requireAdminAccess, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const validation = createDeviceSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid device details.",
        errors: validation.error.issues.map(({ path, message }) => ({
          field: path.join("."),
          message,
        })),
      });
    }

    const device = await Device.create({
      ...validation.data,
      userId: req.user._id,
    });
    return res.status(201).json({
      success: true,
      message: "Device registered successfully.",
      device,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This Serial ID or SIM number is already registered.",
      });
    }
    next(error);
  }
});

// PATCH /api/devices/:id
router.patch("/:id", requireAdminAccess, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid device ID." });
    }

    const validation = updateDeviceSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ success: false, message: "Invalid device update." });
    }

    const device = await Device.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: validation.data },
      { new: true, runValidators: true }
    );

    if (!device) {
      return res.status(404).json({ success: false, message: "Device not found." });
    }

    return res.json({ success: true, message: "Device updated successfully.", device });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This Serial ID or SIM number is already registered.",
      });
    }
    next(error);
  }
});

// PATCH /api/devices/:id/night-mode (administrator only)
router.patch("/:id/night-mode", requireAdminAccess, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid device ID." });
    const validation = z.object({ enabled: z.boolean() }).safeParse(req.body);
    if (!validation.success) return res.status(400).json({ success: false, message: "Night Mode must be enabled or disabled." });
    const device = await Device.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { nightModeEnabled: validation.data.enabled } },
      { returnDocument: "after", runValidators: true }
    );
    if (!device) return res.status(404).json({ success: false, message: "Device not found." });
    return res.json({ success: true, message: "Night Mode setting updated.", device });
  } catch (error) { next(error); }
});

// PATCH /api/devices/:id/valve-limits (administrator only)
router.patch("/:id/valve-limits", requireAdminAccess, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid device ID." });
    const validation = z.object({ open: z.number().int().min(0).max(1000), close: z.number().int().min(0).max(1000) }).safeParse(req.body);
    if (!validation.success) return res.status(400).json({ success: false, message: "Valve limits must be whole numbers between 0 and 1000." });
    const today = getIndiaDateKey();
    const device = await Device.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      {
        $set: {
          valveLimits: validation.data,
          valveUsage: { date: today, openCount: 0, closeCount: 0 },
        },
      },
      { returnDocument: "after", runValidators: true }
    );
    if (!device) return res.status(404).json({ success: false, message: "Device not found." });
    return res.json({ success: true, message: "Daily valve limits updated.", device });
  } catch (error) { next(error); }
});

// DELETE /api/devices/:id. Command history is intentionally retained.
router.delete("/:id", requireAdminAccess, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid device ID." });
    }

    const device = await Device.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!device) {
      return res.status(404).json({ success: false, message: "Device not found." });
    }

    return res.json({
      success: true,
      message: "Device deleted. Its command history has been retained.",
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/devices/:id/commands
router.get("/:id/commands", async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid device ID." });
    }

    // History remains queryable by its original device ID even after the device
    // is removed from the active inventory. User scoping prevents data leakage.
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
    const commands = await DeviceCommand.find({
      userId: req.user._id,
      deviceId: req.params.id,
    }).sort({ createdAt: -1 }).limit(limit).lean();

    return res.json({ success: true, commands });
  } catch (error) {
    next(error);
  }
});

// POST /api/devices/:id/commands. Validates and records a safe software simulation.
// Hardware transmission remains disabled until live SMS transport is explicitly enabled.
router.post("/:id/commands", csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid device ID." });
    }

    const validation = commandSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid command details.",
        errors: validation.error.issues.map(({ path, message }) => ({ field: path.join("."), message })),
      });
    }

    const device = await Device.findOne({ _id: req.params.id, userId: req.user._id });
    if (!device) return res.status(404).json({ success: false, message: "Device not found." });

    const { commandType, parameters } = validation.data;
    const adminAccessExpiresAt = Number(req.session?.adminAccessExpiresAt || 0);
    if (!isCustomerCommandAllowed(commandType) && adminAccessExpiresAt <= Date.now()) {
      return res.status(403).json({
        success: false,
        code: "ADMIN_ACCESS_REQUIRED",
        message: "Administrator PIN verification is required for this controller feature.",
      });
    }

    let commandPayload;
    try {
      commandPayload = buildControllerCommand(commandType, parameters);
    } catch (error) {
      return res.status(400).json({ success: false, code: "COMMAND_NOT_SUPPORTED", message: error.message });
    }

    const liveSmsEnabled = process.env.TEXTBEE_LIVE_COMMANDS_ENABLED === "true";
    let transport = { status: "simulation_only", smsBatchId: null, response: "" };

    if (liveSmsEnabled) {
      const recipient = String(device.sim || "").replace(/[\s()-]/g, "");
      if (!/^\\+?[1-9]\\d{7,14}$/.test(recipient)) {
        return res.status(400).json({
          success: false,
          code: "INVALID_CONTROLLER_SIM",
          message: "Register a valid controller SIM number in international format before sending commands.",
        });
      }
      try {
        const result = await sendTextbeeSms({
          recipient: recipient.startsWith("+") ? recipient : recipient.length === 10 ? `+91${recipient}` : `+${recipient}`,
          message: commandPayload,
        });
        transport = {
          status: "queued",
          smsBatchId: result.smsBatchId || null,
          response: "TextBee accepted the SMS for processing. Delivery and controller execution are not yet confirmed.",
        };
      } catch (error) {
        return res.status(502).json({
          success: false,
          code: "TEXTBEE_SEND_FAILED",
          message: "TextBee could not accept the controller SMS. No successful transmission was recorded.",
        });
      }
    }

    const command = await DeviceCommand.create({
      userId: req.user._id,
      deviceId: device._id,
      deviceName: device.name,
      hardwareId: device.hardwareId,
      userName: req.user.name,
      commandType,
      commandPayload,
      parameters,
      status: liveSmsEnabled ? "queued" : "simulated_success",
      transport: liveSmsEnabled ? "textbee" : "software_simulation",
      smsBatchId: transport.smsBatchId,
      response: liveSmsEnabled ? transport.response : getSimulationResponse(commandType),
      processedAt: new Date(),
    });

    return res.status(201).json({
      success: true,
      message: liveSmsEnabled ? "SMS accepted by TextBee for processing. Delivery and controller execution are not confirmed." : "Command validated and recorded in simulation mode. No SMS was sent and no device state was changed.",
      command,
      device,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
