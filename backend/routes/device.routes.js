import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";

import Device from "../models/Device.js";
import DeviceCommand from "../models/DeviceCommand.js";
import requireAuth from "../middleware/requireAuth.js";
import requireAdminAccess from "../middleware/requireAdminAccess.js";
import { csrfSynchronisedProtection } from "../config/csrf.js";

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
    "VALVE_OPEN", "VALVE_CLOSE", "SERIAL_UPDATE", "CLOCK_UPDATE",
    "ALARM_UPDATE", "SHUTDOWN_UPDATE", "CLEAR_MESSAGES",
    "ADD_AUTHORIZED_NUMBER", "DELETE_AUTHORIZED_NUMBER",
    "ALARM_INFO", "CONTROLLER_INFO", "FIRMWARE_UPDATE", "CUSTOM",
  ]),
  commandPayload: z.string().trim().min(1).max(2000),
  parameters: z.record(z.string(), z.unknown()).optional().default({}),
});

const isObjectId = (value) => mongoose.isValidObjectId(value);
const getIndiaDateKey = () => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const simulatedResponses = {
  VALVE_OPEN: "OK: VALVE OPENED",
  VALVE_CLOSE: "OK: VALVE CLOSED",
  SERIAL_UPDATE: "OK: SERIAL NUMBER UPDATED",
  CLOCK_UPDATE: "OK: CONTROLLER CLOCK UPDATED",
  ALARM_UPDATE: "OK: ALARM CONFIGURATION SAVED",
  SHUTDOWN_UPDATE: "OK: SHUTDOWN SETTING UPDATED",
  CLEAR_MESSAGES: "OK: MESSAGE QUEUE CLEARED",
  ADD_AUTHORIZED_NUMBER: "OK: AUTHORISED NUMBER ADDED",
  DELETE_AUTHORIZED_NUMBER: "OK: AUTHORISED NUMBER REMOVED",
  ALARM_INFO: "ALARM INFORMATION RETRIEVED · SIMULATED",
  CONTROLLER_INFO: "CONTROLLER INFORMATION RETRIEVED · SIMULATED",
  FIRMWARE_UPDATE: "FIRMWARE REQUEST ACCEPTED · SIMULATED",
  CUSTOM: "OK: COMMAND PROCESSED · SIMULATED",
};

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

// POST /api/devices/:id/commands. This is a software simulation, not hardware delivery.
router.post(
  "/:id/commands",
  csrfSynchronisedProtection,
  async (req, res, next) => {
    try {
      if (!isObjectId(req.params.id)) {
        return res.status(400).json({ success: false, message: "Invalid device ID." });
      }

      const validation = commandSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid command details.",
          errors: validation.error.issues.map(({ path, message }) => ({
            field: path.join("."),
            message,
          })),
        });
      }

      const device = await Device.findOne({
        _id: req.params.id,
        userId: req.user._id,
      });

      if (!device) {
        return res.status(404).json({ success: false, message: "Device not found." });
      }

      const { commandType, commandPayload, parameters } = validation.data;
      const customerAllowedCommands = new Set([
        "VALVE_OPEN",
        "VALVE_CLOSE",
        "ALARM_UPDATE",
        "ALARM_INFO",
        "SHUTDOWN_UPDATE",
      ]);
      const adminAccessExpiresAt = Number(req.session?.adminAccessExpiresAt || 0);
      if (!customerAllowedCommands.has(commandType) && adminAccessExpiresAt <= Date.now()) {
        return res.status(403).json({
          success: false,
          code: "ADMIN_ACCESS_REQUIRED",
          message: "Administrator PIN verification is required for this controller feature.",
        });
      }

      const isOpenCommand = commandType === "VALVE_OPEN";
      const isCloseCommand = commandType === "VALVE_CLOSE";
      let updatedDevice = device;
      if (isOpenCommand || isCloseCommand) {
        const today = new Date().toISOString().slice(0, 10);
        const countField = isOpenCommand ? "valveUsage.openCount" : "valveUsage.closeCount";
        const countPath = isOpenCommand ? "$valveUsage.openCount" : "$valveUsage.closeCount";
        const limitPath = isOpenCommand ? "$valveLimits.open" : "$valveLimits.close";
        const currentCount = { $cond: [{ $eq: ["$valveUsage.date", today] }, { $ifNull: [countPath, 0] }, 0] };
        updatedDevice = await Device.findOneAndUpdate({
          _id: device._id, userId: req.user._id, open: !isOpenCommand,
          $expr: { $or: [{ $ne: ["$valveUsage.date", today] }, { $lt: [currentCount, { $ifNull: [limitPath, 4] }] }] },
        }, [{ $set: { open: isOpenCommand, lastCommunication: new Date(), "valveUsage.date": today, [countField]: { $add: [currentCount, 1] } } }], { returnDocument: "after", updatePipeline: true });
        if (!updatedDevice) {
          const latest = await Device.findById(device._id).lean();
          if (latest && latest.open === isOpenCommand) {
            return res.status(409).json({ success: false, code: "VALVE_ALREADY_IN_TARGET_STATE", message: `Valve is already ${isOpenCommand ? "open" : "closed"}.` });
          }
          const limit = isOpenCommand ? latest?.valveLimits?.open ?? 4 : latest?.valveLimits?.close ?? 4;
          return res.status(429).json({ success: false, code: "VALVE_DAILY_LIMIT_REACHED", message: `Daily valve ${isOpenCommand ? "opening" : "closing"} limit reached. Remaining: 0 of ${limit}.` });
        }
      } else {
        updatedDevice.lastCommunication = new Date();
        await updatedDevice.save();
      }
      const command = await DeviceCommand.create({
        userId: req.user._id, deviceId: updatedDevice._id, deviceName: updatedDevice.name,
        hardwareId: updatedDevice.hardwareId, userName: req.user.name, commandType,
        commandPayload, parameters, status: "simulated_success", source: "software_simulation",
        response: simulatedResponses[commandType], processedAt: new Date(),
      });
      return res.status(201).json({ success: true, message: "Command processed in software simulation. No hardware communication occurred.", command, device: updatedDevice });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
