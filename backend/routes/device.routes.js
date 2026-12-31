import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";

import Device from "../models/Device.js";
import DeviceCommand from "../models/DeviceCommand.js";
import FirmwareDeployment from "../models/FirmwareDeployment.js";
import requireAuth from "../middleware/requireAuth.js";
import requireAdminAccess from "../middleware/requireAdminAccess.js";
import { csrfSynchronisedProtection } from "../config/csrf.js";
import { buildControllerCommand, getSimulationResponse, isCustomerCommandAllowed } from "../services/controllerCommand.service.js";

const router = Router();

router.use(requireAuth);
router.use((req, res, next) => {
  if (!req.user.organisationId) return res.status(403).json({ success: false, code: "ORGANISATION_SETUP_REQUIRED", message: "Enter your Airtel IQ API key to access your organisation controllers." });
  next();
});

const createDeviceSchema = z.object({
  name: z.string().trim().min(1).max(40),
  hardwareId: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{10}$/, "Serial ID must contain exactly 10 letters and numbers."),
  sim: z.string().trim().regex(/^\+?[1-9][0-9]{7,14}$/, "Enter a valid SIM number with 8 to 15 digits, optionally starting with +."),
  online: z.boolean().optional().default(false),
  open: z.boolean().optional().default(false),
});

const updateDeviceSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  hardwareId: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{10}$/, "Serial ID must contain exactly 10 letters and numbers.").optional(),
  sim: z.string().trim().regex(/^\+?[1-9][0-9]{7,14}$/, "Enter a valid SIM number with 8 to 15 digits, optionally starting with +.").optional(),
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




// GET /api/devices
router.get("/", async (req, res, next) => {
  try {
    if (!req.user.organisationId) return res.status(403).json({ success: false, code: "ORGANISATION_SETUP_REQUIRED", message: "Configure your Airtel IQ API key first." });
    const devices = await Device.find({ organisationId: req.user.organisationId })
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
    if (!req.user.organisationId) return res.status(403).json({ success: false, code: "ORGANISATION_SETUP_REQUIRED", message: "Configure your Airtel IQ API key first." });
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
      organisationId: req.user.organisationId,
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
      { _id: req.params.id, organisationId: req.user.organisationId },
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
      { _id: req.params.id, organisationId: req.user.organisationId },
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
    const current = await Device.findOne(
      { _id: req.params.id, organisationId: req.user.organisationId },
      { valveUsage: 1 }
    ).lean();
    if (!current) return res.status(404).json({ success: false, message: "Device not found." });

    // Changing a limit must not reset today's usage. Only start fresh counters
    // when the stored usage date is from a previous day.
    const sameDayUsage = current.valveUsage?.date === today;
    const valveUsage = sameDayUsage
      ? {
          date: today,
          openCount: current.valveUsage?.openCount || 0,
          closeCount: current.valveUsage?.closeCount || 0,
        }
      : { date: today, openCount: 0, closeCount: 0 };

    const device = await Device.findOneAndUpdate(
      { _id: req.params.id, organisationId: req.user.organisationId },
      { $set: { valveLimits: validation.data, valveUsage } },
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
      organisationId: req.user.organisationId,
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
      organisationId: req.user.organisationId,
      deviceId: req.params.id,
    }).sort({ createdAt: -1 }).limit(limit).lean();

    return res.json({ success: true, commands });
  } catch (error) {
    next(error);
  }
});

// POST /api/devices/:id/commands. Validates and records a safe software simulation.
// This endpoint records software simulations only. No SMS is sent and no hardware is controlled.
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

    const device = await Device.findOne({ _id: req.params.id, organisationId: req.user.organisationId });
    if (!device) return res.status(404).json({ success: false, message: "Device not found." });

    const { commandType, parameters } = validation.data;
    const adminAccessExpiresAt = req.session?.adminAccessExpiresAt;
    const hasValidAdminAccess = req.user.role === "superadmin" || (
      typeof adminAccessExpiresAt === "number" && Number.isFinite(adminAccessExpiresAt) && adminAccessExpiresAt > Date.now()
    );
    if (!isCustomerCommandAllowed(commandType) && !hasValidAdminAccess) {
      return res.status(403).json({
        success: false,
        code: "ADMIN_ACCESS_REQUIRED",
        message: "Administrator PIN verification is required for this controller feature.",
      });
    }
    if (commandType === "ALARM_UPDATE") {
      const alarmNumber = Number(parameters.alarmNumber);
      const maximumAlarm = hasValidAdminAccess ? 4 : 2;
      if (!Number.isInteger(alarmNumber) || alarmNumber < 1 || alarmNumber > maximumAlarm) {
        return res.status(403).json({
          success: false,
          code: "ALARM_SLOT_LIMIT",
          message: hasValidAdminAccess
            ? "Administrator access can configure Alarm 1 to Alarm 4."
            : "User access can configure Alarm 1 and Alarm 2 only. Verify the Admin PIN to configure Alarm 3 or Alarm 4.",
        });
      }
    }

    let commandPayload;
    try {
      commandPayload = buildControllerCommand(commandType, parameters);
    } catch (error) {
      return res.status(400).json({ success: false, code: "COMMAND_NOT_SUPPORTED", message: error.message });
    }

    const command = await DeviceCommand.create({
      organisationId: req.user.organisationId,
      deviceId: device._id,
      deviceName: device.name,
      hardwareId: device.hardwareId,
      userName: req.user.name,
      organisationId: req.user.organisationId,
      commandType,
      commandPayload,
      parameters,
      status: "simulated_success",
      transport: "software_simulation",
      response: getSimulationResponse(commandType),
      processedAt: new Date(),
    });

    return res.status(201).json({
      success: true,
      message: "Command validated and recorded in simulation mode. No SMS was sent and no device state was changed.",
      command,
      device,
    });

  } catch (error) {
    next(error);
  }
});

const firmwareDeploymentSchema = z.object({
  firmwareVersion: z.string().trim().min(1).max(40),
  firmwareUrl: z.string().trim().url().max(2048),
  sha256: z.string().trim().regex(/^[a-fA-F0-9]{64}$/, "Enter a valid 64-character SHA-256 checksum."),
  notes: z.string().trim().max(500).optional().default(""),
}).superRefine((value, context) => {
  let parsed;
  try { parsed = new URL(value.firmwareUrl); } catch { return; }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    context.addIssue({ code: "custom", path: ["firmwareUrl"], message: "Firmware URL must be a public HTTPS URL without embedded credentials." });
  }
});

// GET /api/devices/:id/firmware-deployments
router.get("/:id/firmware-deployments", async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid device ID." });
    const device = await Device.findOne({ _id: req.params.id, organisationId: req.user.organisationId }).select("_id");
    if (!device) return res.status(404).json({ success: false, message: "Device not found." });
    const deployments = await FirmwareDeployment.find({
      organisationId: req.user.organisationId,
      deviceId: device._id,
    }).sort({ createdAt: -1 }).limit(20).lean();
    return res.json({ success: true, deployments });
  } catch (error) { next(error); }
});

// POST /api/devices/:id/firmware-deployments
// Records a validated deployment plan. It does not transfer firmware or contact hardware.
router.post("/:id/firmware-deployments", requireAdminAccess, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid device ID." });
    const validation = firmwareDeploymentSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: validation.error.issues[0]?.message || "Invalid firmware deployment details.",
        errors: validation.error.issues.map(({ path, message }) => ({ field: path.join("."), message })),
      });
    }
    const device = await Device.findOne({ _id: req.params.id, organisationId: req.user.organisationId }).select("_id");
    if (!device) return res.status(404).json({ success: false, message: "Device not found." });
    const deployment = await FirmwareDeployment.create({
      organisationId: req.user.organisationId,
      deviceId: device._id,
      firmwareVersion: validation.data.firmwareVersion,
      firmwareUrl: validation.data.firmwareUrl,
      sha256: validation.data.sha256.toLowerCase(),
      notes: validation.data.notes,
      createdBy: req.user._id,
      status: "pending_hardware_integration",
    });
    return res.status(201).json({
      success: true,
      message: "Firmware deployment plan saved. No firmware was uploaded or sent to the controller.",
      deployment,
    });
  } catch (error) { next(error); }
});

export default router;
