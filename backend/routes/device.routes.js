import { Router } from "express";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { z } from "zod";

import Device from "../models/Device.js";
import DeviceCommand from "../models/DeviceCommand.js";
import FirmwareDeployment from "../models/FirmwareDeployment.js";
import requireAuth from "../middleware/requireAuth.js";
import requireAdminAccess from "../middleware/requireAdminAccess.js";
import requireOrganisationContext from "../middleware/requireOrganisationContext.js";
import { csrfSynchronisedProtection } from "../config/csrf.js";
import { buildControllerCommand, getSimulationResponse } from "../services/controllerCommand.service.js";
import { getSmsProvider } from "../services/smsProvider.adapter.js";
import {
  PENDING_COMMAND_STATUSES,
  expireTimedOutCommands,
  releaseValveQuotaIfReserved,
} from "../services/commandLifecycle.service.js";
import {
  getIndiaDateKey,
  shouldBlockAlarmUpdate,
  shouldBlockValveCommand,
} from "../services/nightMode.service.js";

const router = Router();

router.use(requireAuth, requireOrganisationContext);

const createDeviceSchema = z.object({
  name: z.string().trim().min(1).max(40),
  hardwareId: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{10}$/, "Serial ID must contain exactly 10 letters and numbers."),
  sim: z.string().trim().regex(/^\+?[1-9][0-9]{7,14}$/, "Enter a valid SIM number with 8 to 15 digits, optionally starting with +."),
  online: z.boolean().optional().default(false),
});

const updateDeviceSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  hardwareId: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{10}$/, "Serial ID must contain exactly 10 letters and numbers.").optional(),
  sim: z.string().trim().regex(/^\+?[1-9][0-9]{7,14}$/, "Enter a valid SIM number with 8 to 15 digits, optionally starting with +.").optional(),
  online: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0);

const commandSchema = z.object({
  commandType: z.enum([
    "VALVE_OPEN", "VALVE_CLOSE", "VALVE_STATUS", "SERIAL_UPDATE", "CLOCK_UPDATE",
    "ALARM_UPDATE", "SHUTDOWN_UPDATE", "CLEAR_MESSAGES",
    "ALARM_INFO", "CONTROLLER_INFO", "NIGHT_MODE_UPDATE",
    "FOTA_UPDATE", "CLIENT_KEY_UPDATE", "FLASH_ERASE", "EXTERNAL_FLASH_ERASE",
  ]),
  parameters: z.record(z.string(), z.unknown()).optional().default({}),
});

const isObjectId = (value) => mongoose.isValidObjectId(value);




// GET /api/devices/commands (organisation-scoped for admin and user)
router.get("/commands", async (req, res, next) => {
  try {
    await expireTimedOutCommands({ organisationId: req.organisationId });
    const commands = await DeviceCommand.find({ organisationId: req.organisationId }).sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ success: true, commands });
  } catch (error) { next(error); }
});

router.get("/", async (req, res, next) => {
  try {
    if (!req.organisationId) return res.status(403).json({ success: false, code: "ORGANISATION_SETUP_REQUIRED", message: "Your account must belong to an active organisation." });
    const devices = await Device.find({ organisationId: req.organisationId })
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
    if (!req.organisationId) return res.status(403).json({ success: false, code: "ORGANISATION_SETUP_REQUIRED", message: "Configure your Airtel IQ API key first." });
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
      organisationId: req.organisationId,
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
      { _id: req.params.id, organisationId: req.organisationId },
      { $set: validation.data },
      { returnDocument: "after", runValidators: true }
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
    const current = await Device.findOne({ _id: req.params.id, organisationId: req.organisationId });
    if (!current) return res.status(404).json({ success: false, message: "Device not found." });
    const commandPayload = buildControllerCommand("NIGHT_MODE_UPDATE", validation.data);
    current.nightModeEnabled = validation.data.enabled;
    await current.save();
    const command = await DeviceCommand.create({
      organisationId: req.organisationId,
      deviceId: current._id,
      deviceName: current.name,
      hardwareId: current.hardwareId,
      userName: req.user.name,
      commandType: "NIGHT_MODE_UPDATE",
      commandPayload,
      parameters: validation.data,
      status: "simulated_success",
      transport: "software_simulation",
      response: getSimulationResponse("NIGHT_MODE_UPDATE"),
      processedAt: new Date(),
    });
    return res.json({ success: true, message: "Night Mode setting validated and saved in simulation mode. No controller was contacted.", device: current, command });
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
      { _id: req.params.id, organisationId: req.organisationId },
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
      { _id: req.params.id, organisationId: req.organisationId },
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
      organisationId: req.organisationId,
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
    await expireTimedOutCommands({ organisationId: req.organisationId, deviceId: req.params.id });
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
    const commands = await DeviceCommand.find({
      organisationId: req.organisationId,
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

    const device = await Device.findOne({ _id: req.params.id, organisationId: req.organisationId });
    if (!device) return res.status(404).json({ success: false, message: "Device not found." });

    const { commandType, parameters } = validation.data;
    const effectiveRole = req.user.role === "superadmin"
      ? "superadmin"
      : req.user.role === "admin"
        ? "admin"
        : "user";
    const commandPermissions = {
      VALVE_OPEN: ["user", "admin", "superadmin"],
      VALVE_CLOSE: ["user", "admin", "superadmin"],
      VALVE_STATUS: ["user", "admin", "superadmin"],
      CONTROLLER_INFO: ["user", "admin", "superadmin"],
      ALARM_INFO: ["user", "admin", "superadmin"],
      ALARM_UPDATE: ["user", "admin", "superadmin"],
      CLOCK_UPDATE: ["user", "admin", "superadmin"],
      SHUTDOWN_UPDATE: ["user", "admin", "superadmin"],
      SERIAL_UPDATE: ["admin", "superadmin"],
      NIGHT_MODE_UPDATE: ["admin", "superadmin"],
      CLEAR_MESSAGES: ["admin", "superadmin"],
      FOTA_UPDATE: ["superadmin"],
      CLIENT_KEY_UPDATE: ["superadmin"],
      FLASH_ERASE: ["admin", "superadmin"],
      EXTERNAL_FLASH_ERASE: ["superadmin"],
    };
    if (!commandPermissions[commandType]?.includes(effectiveRole)) {
      return res.status(403).json({
        success: false,
        code: "COMMAND_ROLE_FORBIDDEN",
        message: "Your current account mode does not have permission to run this controller command.",
      });
    }

    if (shouldBlockValveCommand(device, commandType)) {
      return res.status(403).json({ success: false, code: "NIGHT_MODE_ACTIVE", message: "Night Mode blocks manual valve operations between 11:00 PM and 4:00 AM IST." });
    }

    if (commandType === "ALARM_UPDATE") {
      const alarmNumber = Number(parameters.alarmNumber);
      if (!Number.isInteger(alarmNumber) || alarmNumber < 1 || alarmNumber > 4) {
        return res.status(403).json({ success: false, code: "ALARM_SLOT_LIMIT", message: "A maximum of four alarms can be configured per controller." });
      }
      if (shouldBlockAlarmUpdate(device, parameters)) {
        return res.status(403).json({ success: false, code: "NIGHT_MODE_ACTIVE", message: "Night Mode blocks scheduled valve operations between 11:00 PM and 4:00 AM IST." });
      }
    }

    let commandPayload;
    try {
      commandPayload = buildControllerCommand(commandType, parameters);
    } catch (error) {
      return res.status(400).json({ success: false, code: "COMMAND_NOT_SUPPORTED", message: error.message });
    }

    if (commandType === "SERIAL_UPDATE") {
      device.hardwareId = String(parameters.serialNumber).trim().toUpperCase();
      try {
        await device.save();
      } catch (error) {
        if (error.code === 11000) return res.status(409).json({ success: false, message: "This Serial ID is already registered in your organisation." });
        throw error;
      }
    }

    if (commandType === "NIGHT_MODE_UPDATE") {
      device.nightModeEnabled = parameters.enabled;
      await device.save();
    }

    if (commandType === "ALARM_UPDATE") {
      const alarmNumber = Number(parameters.alarmNumber);
      const alarm = {
        alarmNumber,
        enabled: parameters.enabled,
        valveState: Number(parameters.valveState),
        hour: Number(parameters.hour),
        minute: Number(parameters.minute),
        weekdayEnabled: Number(parameters.weekdayEnabled),
        weekday: Number(parameters.weekday),
      };
      device.alarms = (device.alarms || []).filter((item) => item.alarmNumber !== alarmNumber);
      device.alarms.push(alarm);
      await device.save();
    }

    let provider;
    try {
      provider = getSmsProvider();
    } catch (error) {
      return res.status(503).json({
        success: false,
        code: error.code === "MOCK_PROVIDER_DISABLED" ? "MOCK_PROVIDER_DISABLED" : "SMS_PROVIDER_UNAVAILABLE",
        message: error.message,
      });
    }

    const isValveCommand = commandType === "VALVE_OPEN" || commandType === "VALVE_CLOSE";
    const safeParameters = commandType === "CLIENT_KEY_UPDATE" ? { clientKey: "[REDACTED]" } : parameters;
    const safeCommandPayload = commandType === "CLIENT_KEY_UPDATE" ? "*KEY,[REDACTED],$" : commandPayload;
    const correlationId = "krammer-" + crypto.randomUUID();

    if (isValveCommand) {
      await expireTimedOutCommands({ organisationId: req.organisationId, deviceId: device._id });
      const opening = commandType === "VALVE_OPEN";
      if (device.open === opening) {
        return res.status(409).json({
          success: false,
          code: "VALVE_ALREADY_IN_STATE",
          message: `Valve is already ${opening ? "open" : "closed"}.`,
        });
      }
    }

    let command;
    try {
      command = await DeviceCommand.create({
        organisationId: req.organisationId,
        deviceId: device._id,
        deviceName: device.name,
        hardwareId: device.hardwareId,
        userName: req.user.name,
        commandType,
        commandPayload: safeCommandPayload,
        parameters: safeParameters,
        status: "Pending",
        transport: "pending_sms",
        providerCorrelationId: correlationId,
        providerSource: process.env.SMS_PROVIDER === "airtel" ? "airtel" : "mock",
        simulated: process.env.SMS_PROVIDER !== "airtel",
        valveQuotaReserved: false,
        processedAt: new Date(),
      });
    } catch (error) {
      if (error?.code === 11000 && isValveCommand) {
        return res.status(409).json({
          success: false,
          code: "VALVE_COMMAND_PENDING",
          message: "A valve command is already pending for this device. Wait for a reply or timeout before sending another.",
        });
      }
      throw error;
    }

    let valveQuotaReserved = false;
    if (isValveCommand) {
      const opening = commandType === "VALVE_OPEN";
      const today = getIndiaDateKey();
      const counter = opening ? "openCount" : "closeCount";
      const limit = opening ? "open" : "close";
      const changed = await Device.findOneAndUpdate(
        {
          _id: device._id,
          organisationId: req.organisationId,
          open: !opening,
          $expr: { $or: [
            { $ne: ["$valveUsage.date", today] },
            { $lt: [`$valveUsage.${counter}`, `$valveLimits.${limit}`] },
          ] },
        },
        [{ $set: {
          valveUsage: {
            date: today,
            openCount: { $cond: [{ $eq: ["$valveUsage.date", today] }, { $add: [{ $ifNull: ["$valveUsage.openCount", 0] }, opening ? 1 : 0] }, opening ? 1 : 0] },
            closeCount: { $cond: [{ $eq: ["$valveUsage.date", today] }, { $add: [{ $ifNull: ["$valveUsage.closeCount", 0] }, opening ? 0 : 1] }, opening ? 0 : 1] },
          },
        } }],
        { returnDocument: "after", updatePipeline: true }
      );
      if (!changed) {
        await DeviceCommand.deleteOne({ _id: command._id, organisationId: req.organisationId });
        const current = await Device.findById(device._id).select("open valveLimits valveUsage").lean();
        if (current?.open === opening) {
          return res.status(409).json({
            success: false,
            code: "VALVE_ALREADY_IN_STATE",
            message: `Valve is already ${opening ? "open" : "closed"}.`,
          });
        }
        return res.status(429).json({
          success: false,
          code: "DAILY_VALVE_LIMIT",
          message: `Daily ${opening ? "opening" : "closing"} limit reached.`,
        });
      }
      valveQuotaReserved = true;
      await DeviceCommand.updateOne(
        { _id: command._id, organisationId: req.organisationId },
        { $set: { valveQuotaReserved: true } }
      );
      command.valveQuotaReserved = true;
    }
    let providerResult;
    try {
      providerResult = await provider.sendCommand({
        device,
        commandType,
        commandPayload,
        correlationId,
      });
    } catch (error) {
      await DeviceCommand.updateOne(
        { _id: command._id, organisationId: req.organisationId },
        { $set: { status: "Failed", response: error.message, processedAt: new Date() } }
      );
      await releaseValveQuotaIfReserved(command);
      return res.status(503).json({
        success: false,
        code: "SMS_PROVIDER_PENDING",
        message: error.message,
      });
    }
    const updatedCommand = await DeviceCommand.findOneAndUpdate(
      { _id: command._id, organisationId: req.organisationId },
      {
        $set: {
          status: providerResult.status || "Sent",
          transport: providerResult.simulated ? "mock_sms" : "sms_provider",
          providerCorrelationId: providerResult.providerCorrelationId || correlationId,
          providerSource: providerResult.simulated ? "mock" : "airtel",
          simulated: Boolean(providerResult.simulated),
          response: providerResult.simulated ? "Simulated: command sent to mock provider." : "",
          sentAt: new Date(),
          processedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    );
    const updatedDevice = await Device.findOne({ _id: device._id, organisationId: req.organisationId }).lean();

    return res.status(201).json({
      success: true,
      message: providerResult.simulated
        ? "Command sent to the mock provider. Reply flow is simulated."
        : "Command sent to the SMS provider.",
      command: updatedCommand || command,
      device: updatedDevice || device,
    });

  } catch (error) {
    next(error);
  }
});

// DELETE /api/devices/:id/alarms/:number removes a saved schedule and records
// the disabled controller instruction as a software simulation only.
router.delete("/:id/alarms/:number", csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid device ID." });
    const alarmNumber = Number(req.params.number);
    if (!Number.isInteger(alarmNumber) || alarmNumber < 1 || alarmNumber > 4) return res.status(400).json({ success: false, message: "Alarm number must be between 1 and 4." });
    const device = await Device.findOne({ _id: req.params.id, organisationId: req.organisationId });
    if (!device) return res.status(404).json({ success: false, message: "Device not found." });
    const current = (device.alarms || []).find((alarm) => alarm.alarmNumber === alarmNumber);
    if (!current) return res.status(404).json({ success: false, message: "Alarm not found." });
    const parameters = { alarmNumber, enabled: false, valveState: current.valveState, hour: current.hour, minute: current.minute, weekdayEnabled: current.weekdayEnabled, weekday: current.weekday };
    const commandPayload = buildControllerCommand("ALARM_UPDATE", parameters);
    device.alarms = device.alarms.filter((alarm) => alarm.alarmNumber !== alarmNumber);
    await device.save();
    const command = await DeviceCommand.create({ organisationId: req.organisationId, deviceId: device._id, deviceName: device.name, hardwareId: device.hardwareId, userName: req.user.name, commandType: "ALARM_REMOVE", commandPayload, parameters, status: "simulated_success", transport: "software_simulation", response: getSimulationResponse("ALARM_REMOVE"), processedAt: new Date() });
    return res.json({ success: true, message: "Alarm removed from saved settings. No controller was contacted.", alarms: device.alarms, command });
  } catch (error) { next(error); }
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
    if (req.user.role !== "superadmin") {
      return res.status(403).json({ success: false, code: "SUPERADMIN_REQUIRED", message: "Only Super Admin can view FOTA deployment plans." });
    }
    if (!isObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid device ID." });
    const device = await Device.findOne({ _id: req.params.id, organisationId: req.organisationId }).select("_id name hardwareId");
    if (!device) return res.status(404).json({ success: false, message: "Device not found." });
    const deployments = await FirmwareDeployment.find({
      organisationId: req.organisationId,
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
    if (req.user.role !== "superadmin") {
      return res.status(403).json({ success: false, code: "SUPERADMIN_REQUIRED", message: "Only Super Admin can initiate FOTA updates." });
    }
    const validation = firmwareDeploymentSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: validation.error.issues[0]?.message || "Invalid firmware deployment details.",
        errors: validation.error.issues.map(({ path, message }) => ({ field: path.join("."), message })),
      });
    }
    const device = await Device.findOne({ _id: req.params.id, organisationId: req.organisationId }).select("_id name hardwareId");
    if (!device) return res.status(404).json({ success: false, message: "Device not found." });
    const deployment = await FirmwareDeployment.create({
      organisationId: req.organisationId,
      deviceId: device._id,
      firmwareVersion: validation.data.firmwareVersion,
      firmwareUrl: validation.data.firmwareUrl,
      sha256: validation.data.sha256.toLowerCase(),
      notes: validation.data.notes,
      createdBy: req.user._id,
      status: "pending_hardware_integration",
    });
    const commandPayload = buildControllerCommand("FOTA_UPDATE");
    const command = await DeviceCommand.create({
      organisationId: req.organisationId,
      deviceId: device._id,
      deviceName: device.name,
      hardwareId: device.hardwareId,
      userName: req.user.name,
      commandType: "FOTA_UPDATE",
      commandPayload,
      parameters: { firmwareVersion: deployment.firmwareVersion, sha256: deployment.sha256 },
      status: "simulated_success",
      transport: "software_simulation",
      response: getSimulationResponse("FOTA_UPDATE"),
      processedAt: new Date(),
    });
    return res.status(201).json({
      success: true,
      message: "FOTA request validated and recorded. No firmware was transferred and no controller was contacted.",
      deployment,
      command,
    });
  } catch (error) { next(error); }
});

export default router;
