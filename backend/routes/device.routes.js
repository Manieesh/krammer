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

      const command = await DeviceCommand.create({
        userId: req.user._id,
        deviceId: device._id,
        deviceName: device.name,
        hardwareId: device.hardwareId,
        userName: req.user.name,
        commandType,
        commandPayload,
        parameters,
        status: "processing",
        source: "software_simulation",
      });

      const response = simulatedResponses[commandType];
      if (commandType === "VALVE_OPEN") device.open = true;
      if (commandType === "VALVE_CLOSE") device.open = false;
      device.lastCommunication = new Date();

      command.status = "simulated_success";
      command.response = response;
      command.processedAt = new Date();

      await Promise.all([device.save(), command.save()]);

      return res.status(201).json({
        success: true,
        message: "Command processed in software simulation. No hardware communication occurred.",
        command,
        device,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
