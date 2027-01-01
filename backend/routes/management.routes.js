import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import mongoose from "mongoose";
import User from "../models/User.js";
import Organisation from "../models/Organisation.js";
import Device from "../models/Device.js";
import DeviceCommand from "../models/DeviceCommand.js";
import FirmwareDeployment from "../models/FirmwareDeployment.js";
import IncomingReply from "../models/IncomingReply.js";
import requireAuth from "../middleware/requireAuth.js";
import { csrfSynchronisedProtection } from "../config/csrf.js";

const router = Router();
router.use(requireAuth);

const superOnly = (req, res, next) => req.user.role === "superadmin"
  ? next()
  : res.status(403).json({ success: false, code: "SUPERADMIN_REQUIRED", message: "Super Admin access is required." });

function getWorkspaceOrganisationId(req) {
  if (req.user.role === "superadmin") return req.session?.activeOrganisationId || null;
  if (req.user.role === "admin") return req.user.organisationId || null;
  return null;
}

async function requireActiveAdminWorkspace(req, res, next) {
  try {
    const organisationId = getWorkspaceOrganisationId(req);
    if (!organisationId) return res.status(403).json({ success: false, code: "ADMIN_REQUIRED", message: "An organisation Admin workspace is required." });
    const organisation = await Organisation.findOne({ _id: organisationId, status: "active" }).select("_id name userAccountCount").lean();
    if (!organisation) return res.status(403).json({ success: false, code: "ORGANISATION_UNAVAILABLE", message: "This organisation is unavailable or suspended." });
    req.organisation = organisation;
    req.organisationId = organisation._id;
    return next();
  } catch (error) { return next(error); }
}

router.get("/organisations", superOnly, async (_req, res, next) => {
  try {
    const organisations = await Organisation.find().sort({ createdAt: -1 }).lean();
    const result = await Promise.all(organisations.map(async (org) => ({
      ...org,
      admins: await User.find({ organisationId: org._id, role: "admin" }).select("name email accountStatus createdAt").lean(),
      userCount: await User.countDocuments({ organisationId: org._id, role: "user" }),
      deviceCount: await Device.countDocuments({ organisationId: org._id }),
    })));
    return res.json({ success: true, organisations: result });
  } catch (error) { return next(error); }
});

router.get("/overview", superOnly, async (_req, res, next) => {
  try {
    const [organisations, totalDevices, totalAdmins, totalUsers, recentCommands] = await Promise.all([
      Organisation.find().select("_id name status").lean(),
      Device.countDocuments(),
      User.countDocuments({ role: "admin" }),
      User.countDocuments({ role: "user" }),
      DeviceCommand.find().sort({ createdAt: -1 }).limit(15).lean(),
    ]);
    const orgMap = new Map(organisations.map((o) => [String(o._id), o.name]));
    return res.json({
      success: true,
      stats: {
        totalOrgs: organisations.length,
        activeOrgs: organisations.filter((o) => o.status === "active").length,
        suspendedOrgs: organisations.filter((o) => o.status === "suspended").length,
        totalDevices,
        totalAdmins,
        totalUsers,
        recentCommandsCount: recentCommands.length,
      },
      recentActivity: recentCommands.map((cmd) => ({
        ...cmd,
        organisationName: orgMap.get(String(cmd.organisationId)) || "Unknown",
      })),
    });
  } catch (error) { return next(error); }
});

router.get("/devices", superOnly, async (req, res, next) => {
  try {
    const query = {};
    if (req.query.organisationId && mongoose.isValidObjectId(req.query.organisationId)) {
      query.organisationId = req.query.organisationId;
    }
    const [devices, organisations] = await Promise.all([
      Device.find(query).sort({ createdAt: -1 }).lean(),
      Organisation.find().select("_id name status").lean(),
    ]);
    const orgMap = new Map(organisations.map((o) => [String(o._id), o]));
    let result = devices.map((d) => {
      const org = orgMap.get(String(d.organisationId));
      return {
        ...d,
        organisationName: org?.name || "Unknown",
        organisationStatus: org?.status || "unknown",
      };
    });
    const search = String(req.query.search || "").trim().toLowerCase();
    if (search) {
      result = result.filter((d) =>
        `${d.name || ""} ${d.hardwareId || ""} ${d.sim || ""} ${d.organisationName || ""}`.toLowerCase().includes(search)
      );
    }
    return res.json({ success: true, devices: result });
  } catch (error) { return next(error); }
});

router.get("/commands", superOnly, async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 200);
    const query = {};
    if (req.query.organisationId && mongoose.isValidObjectId(req.query.organisationId)) {
      query.organisationId = req.query.organisationId;
    }
    if (req.query.commandType) {
      query.commandType = String(req.query.commandType);
    }
    const [commands, organisations] = await Promise.all([
      DeviceCommand.find(query).sort({ createdAt: -1 }).limit(limit).lean(),
      Organisation.find().select("_id name").lean(),
    ]);
    const orgMap = new Map(organisations.map((o) => [String(o._id), o.name]));
    return res.json({
      success: true,
      commands: commands.map((cmd) => ({
        ...cmd,
        organisationName: orgMap.get(String(cmd.organisationId)) || "Unknown",
      })),
    });
  } catch (error) { return next(error); }
});

router.get("/system", superOnly, async (_req, res, next) => {
  try {
    return res.json({
      success: true,
      config: {
        environment: process.env.NODE_ENV || "development",
        databaseConnected: mongoose.connection.readyState === 1,
        smsProvider: "Airtel IQ",
        smsMode: process.env.AIRTEL_SMS_MODE || "simulation",
        simulated: true,
        nightModeWindow: "23:00 - 04:00 IST",
        maxUsersPerOrganisation: 5,
        commandTimeoutMs: Number.parseInt(process.env.COMMAND_TIMEOUT_MS || "120000", 10),
        apiRateLimitMax: Number.parseInt(process.env.API_RATE_LIMIT_MAX || "1000", 10),
        apiRateLimitWindowMs: Number.parseInt(process.env.API_RATE_LIMIT_WINDOW_MS || String(15 * 60 * 1000), 10),
        frontendOriginsConfigured: (process.env.FRONTEND_URL || "").split(",").filter(Boolean).length,
      },
    });
  } catch (error) { return next(error); }
});

router.get("/administrators", superOnly, async (_req, res, next) => {
  try {
    const administrators = await User.find({ role: "admin" })
      .select("name email accountStatus createdAt organisationId")
      .sort({ createdAt: -1 })
      .lean();
    const orgIds = [...new Set(administrators.map(a => a.organisationId).filter(Boolean))];
    const organisations = await Organisation.find({ _id: { $in: orgIds } }).select("name").lean();
    const orgMap = new Map(organisations.map(o => [String(o._id), o.name]));
    const result = administrators.map(admin => ({
      ...admin,
      organisationName: orgMap.get(String(admin.organisationId)) || "Unknown",
    }));
    return res.json({ success: true, administrators: result });
  } catch (error) { return next(error); }
});

router.patch("/administrators/:id", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid administrator ID." });
    }
    const schema = z.object({
      name: z.string().trim().min(2).max(80).optional(),
      email: z.string().trim().email().max(254).optional(),
      organisationId: z.string().optional(),
    }).refine((v) => Object.keys(v).length > 0);
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Enter valid administrator details." });
    }
    const admin = await User.findOne({ _id: id, role: "admin" });
    if (!admin) return res.status(404).json({ success: false, message: "Administrator not found." });

    if (parsed.data.email) {
      const normalized = parsed.data.email.toLowerCase();
      if (normalized !== admin.email && await User.exists({ email: normalized })) {
        return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });
      }
      admin.email = normalized;
    }
    if (parsed.data.name) admin.name = parsed.data.name;
    if (parsed.data.organisationId) {
      if (!mongoose.isValidObjectId(parsed.data.organisationId)) {
        return res.status(400).json({ success: false, message: "Invalid organisation ID." });
      }
      const org = await Organisation.findById(parsed.data.organisationId).select("_id").lean();
      if (!org) return res.status(404).json({ success: false, message: "Organisation not found." });
      admin.organisationId = org._id;
    }
    await admin.save();
    return res.json({ success: true, message: "Administrator updated.", administrator: { _id: admin._id, name: admin.name, email: admin.email, organisationId: admin.organisationId, accountStatus: admin.accountStatus } });
  } catch (error) { return next(error); }
});

router.patch("/administrators/:id/status", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid administrator ID." });
    }
    const parsed = z.enum(["active", "disabled"]).safeParse(req.body?.status);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid administrator status." });
    const admin = await User.findOne({ _id: id, role: "admin" });
    if (!admin) return res.status(404).json({ success: false, message: "Administrator not found." });
    if (admin.accountStatus !== parsed.data) {
      admin.accountStatus = parsed.data;
      admin.sessionVersion = (admin.sessionVersion || 0) + 1;
      await admin.save();
    }
    return res.json({ success: true, message: "Administrator status updated.", administrator: { _id: admin._id, accountStatus: admin.accountStatus } });
  } catch (error) { return next(error); }
});

router.post("/administrators/:id/reset-access", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid administrator ID." });
    }
    const admin = await User.findOne({ _id: id, role: "admin" });
    if (!admin) return res.status(404).json({ success: false, message: "Administrator not found." });
    const temporaryPassword = crypto.randomBytes(24).toString("base64url");
    admin.passwordHash = await bcrypt.hash(temporaryPassword, 12);
    admin.sessionVersion = (admin.sessionVersion || 0) + 1;
    await admin.save();
    return res.json({ success: true, message: "Administrator access reset. Share this temporary password securely; it is shown only once.", temporaryPassword });
  } catch (error) { return next(error); }
});

router.delete("/administrators/:id", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid administrator ID." });
    }
    const admin = await User.findOne({ _id: id, role: "admin" });
    if (!admin) {
      return res.status(404).json({ success: false, message: "Administrator not found." });
    }
    await User.deleteOne({ _id: id });
    return res.json({ success: true, message: "Administrator account deleted." });
  } catch (error) { return next(error); }
});

router.post("/organisations", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const schema = z.object({
      organisationName: z.string().trim().min(2).max(80),
      adminName: z.string().trim().min(2).max(80),
      adminEmail: z.string().trim().email().max(254),
      adminPassword: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Enter valid organisation and Admin details." });
    const email = parsed.data.adminEmail.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });
    const now = new Date();
    const organisationInsert = await Organisation.collection.insertOne({
      name: parsed.data.organisationName,
      status: "active",
      userAccountCount: 0,
      apiKeyFingerprint: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    });
    const organisation = await Organisation.findById(organisationInsert.insertedId);
    try {
      const admin = await User.create({
        name: parsed.data.adminName, email,
        passwordHash: await bcrypt.hash(parsed.data.adminPassword, 12),
        role: "admin", organisationId: organisation._id, accountStatus: "active",
      });
      return res.status(201).json({
        success: true,
        organisation: { id: organisation._id, name: organisation.name },
        admin: { id: admin._id, name: admin.name, email: admin.email, role: admin.role },
      });
    } catch (error) {
      await Organisation.deleteOne({ _id: organisation._id });
      if (error?.code === 11000) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });
      throw error;
    }
  } catch (error) { return next(error); }
});

router.post("/organisations/:id/admins", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const schema = z.object({
      adminName: z.string().trim().min(2).max(80),
      adminEmail: z.string().trim().email().max(254),
      adminPassword: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Enter valid Admin details. Password must contain at least 8 characters." });
    const organisation = await Organisation.findById(req.params.id);
    if (!organisation) return res.status(404).json({ success: false, message: "Organisation not found." });
    if (await User.exists({ organisationId: organisation._id, role: "admin" })) {
      return res.status(409).json({ success: false, code: "ADMIN_ALREADY_EXISTS", message: "This organisation already has an Admin account." });
    }
    const email = parsed.data.adminEmail.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });
    const admin = await User.create({
      name: parsed.data.adminName, email,
      passwordHash: await bcrypt.hash(parsed.data.adminPassword, 12),
      role: "admin", organisationId: organisation._id,
      accountStatus: organisation.status === "suspended" ? "disabled" : "active",
    });
    return res.status(201).json({ success: true, message: "Admin account created and linked to the organisation.", admin: { id: admin._id, name: admin.name, email: admin.email, role: admin.role } });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });
    return next(error);
  }
});

router.post("/organisations/:id/enter", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const organisation = await Organisation.findById(req.params.id).select("_id name status");
    if (!organisation) return res.status(404).json({ success: false, message: "Organisation not found." });
    if (organisation.status !== "active") return res.status(403).json({ success: false, message: "Activate this organisation before opening its workspace." });
    req.session.activeOrganisationId = String(organisation._id);
    await new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));
    return res.json({ success: true, organisation: { id: organisation._id, name: organisation.name } });
  } catch (error) { return next(error); }
});

router.delete("/organisation-context", superOnly, csrfSynchronisedProtection, (req, res, next) => {
  delete req.session.activeOrganisationId;
  req.session.save((error) => {
    if (error) return next(error);
    return res.json({ success: true });
  });
});

router.patch("/organisations/:id", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid organisation ID." });
    }
    const parsed = z.object({ name: z.string().trim().min(2).max(80) }).safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Enter a valid organisation name (2 to 80 characters)." });
    }
    const organisation = await Organisation.findByIdAndUpdate(
      req.params.id,
      { $set: { name: parsed.data.name } },
      { returnDocument: "after", runValidators: true }
    );
    if (!organisation) return res.status(404).json({ success: false, message: "Organisation not found." });
    return res.json({ success: true, organisation: { id: organisation._id, name: organisation.name, status: organisation.status } });
  } catch (error) { return next(error); }
});

router.patch("/organisations/:id/status", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const parsed = z.enum(["active", "suspended"]).safeParse(req.body?.status);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid organisation status." });
    const organisation = await Organisation.findById(req.params.id);
    if (!organisation) return res.status(404).json({ success: false, message: "Organisation not found." });

    if (organisation.status !== parsed.data) {
      organisation.status = parsed.data;
      await organisation.save();

      if (parsed.data === "suspended") {
        // Only active accounts are disabled. Remember this state so reactivation
        // does not accidentally enable accounts an Admin had already disabled.
        await User.updateMany(
          { organisationId: organisation._id, role: { $in: ["admin", "user"] }, accountStatus: "active" },
          { $set: { accountStatus: "disabled", organisationSuspensionPreviousStatus: "active" }, $inc: { sessionVersion: 1 } }
        );
      } else {
        await User.updateMany(
          { organisationId: organisation._id, role: { $in: ["admin", "user"] }, organisationSuspensionPreviousStatus: "active" },
          { $set: { accountStatus: "active", organisationSuspensionPreviousStatus: null }, $inc: { sessionVersion: 1 } }
        );
      }
    }
    return res.json({ success: true, organisation: { id: organisation._id, name: organisation.name, status: organisation.status } });
  } catch (error) { return next(error); }
});

router.delete("/organisations/:id", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid organisation ID." });
    }

    const organisation = await Organisation.findById(id);
    if (!organisation) {
      return res.status(404).json({ success: false, message: "Organisation not found." });
    }

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Delete all users in the organisation (this will invalidate their sessions via sessionVersion increment)
      const users = await User.find({ organisationId: id }).select("_id").session(session);
      const userIds = users.map(u => u._id);
      await User.deleteMany({ organisationId: id }).session(session);

      // Delete all devices in the organisation
      await Device.deleteMany({ organisationId: id }).session(session);

      // Delete all device commands in the organisation
      await DeviceCommand.deleteMany({ organisationId: id }).session(session);

      // Delete all firmware deployments in the organisation
      await FirmwareDeployment.deleteMany({ organisationId: id }).session(session);

      // Delete all incoming replies in the organisation
      await IncomingReply.deleteMany({ organisationId: id }).session(session);

      // Delete the organisation itself
      await Organisation.deleteOne({ _id: id }).session(session);

      await session.commitTransaction();

      // Audit log (console for now - can be extended to a proper audit collection)
      console.info(`[AUDIT] Organisation deleted: ${organisation.name} (${id}) by Super Admin ${req.user.email} at ${new Date().toISOString()}`);

      return res.json({
        success: true,
        message: "Organisation and all associated data permanently deleted.",
      });
    } catch (error) {
      await session.abortTransaction();
      throw error;
    } finally {
      await session.endSession();
    }
  } catch (error) { return next(error); }
});

router.get("/users", requireActiveAdminWorkspace, async (req, res, next) => {
  try {
    const users = await User.find({ organisationId: req.organisationId, role: "user" })
      .select("name email accountStatus createdAt").sort({ createdAt: -1 }).lean();
    return res.json({
      success: true, organisation: { id: req.organisation._id, name: req.organisation.name },
      users, activeCount: users.filter((user) => user.accountStatus === "active").length,
      totalCount: users.length, limit: 5, remaining: Math.max(0, 5 - users.length),
    });
  } catch (error) { return next(error); }
});

router.post("/users", requireActiveAdminWorkspace, csrfSynchronisedProtection, async (req, res, next) => {
  let reservedOrganisationId = null;
  try {
    const schema = z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().email().max(254),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Enter a valid name, email and password of at least 8 characters." });
    const email = parsed.data.email.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });

    // Backfill the counter once for organisations created before this field existed.
    if (req.organisation.userAccountCount === undefined || req.organisation.userAccountCount === null) {
      const existingCount = await User.countDocuments({ organisationId: req.organisationId, role: "user" });
      await Organisation.updateOne(
        { _id: req.organisationId, userAccountCount: { $exists: false } },
        { $set: { userAccountCount: existingCount } }
      );
    }
    const reservation = await Organisation.updateOne(
      { _id: req.organisationId, status: "active", userAccountCount: { $lt: 5 } },
      { $inc: { userAccountCount: 1 } }
    );
    if (reservation.modifiedCount !== 1) {
      return res.status(409).json({ success: false, code: "USER_LIMIT_REACHED", message: "This organisation already has its maximum of 5 user accounts." });
    }
    reservedOrganisationId = req.organisationId;

    const user = await User.create({
      name: parsed.data.name, email,
      passwordHash: await bcrypt.hash(parsed.data.password, 12),
      role: "user", organisationId: req.organisationId,
      createdByAdminId: req.user._id, accountStatus: "disabled",
    });
    reservedOrganisationId = null;
    return res.status(201).json({
      success: true,
      message: "User account created and awaits activation.",
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      temporaryPassword: parsed.data.password,
    });
  } catch (error) {
    if (reservedOrganisationId) await Organisation.updateOne({ _id: reservedOrganisationId }, { $inc: { userAccountCount: -1 } });
    if (error?.code === 11000) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });
    return next(error);
  }
});

router.patch("/users/:id", requireActiveAdminWorkspace, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }
    const schema = z.object({
      name: z.string().trim().min(2).max(80).optional(),
      email: z.string().trim().email().max(254).optional(),
    }).refine((v) => Object.keys(v).length > 0);
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Enter valid user details." });
    const user = await User.findOne({ _id: req.params.id, organisationId: req.organisationId, role: "user" });
    if (!user) return res.status(404).json({ success: false, message: "User account not found in your organisation." });
    if (parsed.data.email) {
      const normalized = parsed.data.email.toLowerCase();
      if (normalized !== user.email && await User.exists({ email: normalized })) {
        return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });
      }
      user.email = normalized;
    }
    if (parsed.data.name) user.name = parsed.data.name;
    await user.save();
    return res.json({ success: true, message: "User updated.", user: { _id: user._id, name: user.name, email: user.email, accountStatus: user.accountStatus } });
  } catch (error) { return next(error); }
});

router.delete("/users/:id", requireActiveAdminWorkspace, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }
    const deleted = await User.findOneAndDelete({ _id: req.params.id, organisationId: req.organisationId, role: "user" });
    if (!deleted) return res.status(404).json({ success: false, message: "User account not found in your organisation." });
    await Organisation.updateOne(
      { _id: req.organisationId },
      [{ $set: { userAccountCount: { $max: [0, { $subtract: [{ $ifNull: ["$userAccountCount", 1] }, 1] }] } } }],
      { updatePipeline: true }
    );
    return res.json({ success: true, message: "User account deleted." });
  } catch (error) { return next(error); }
});

router.patch("/users/:id/status", requireActiveAdminWorkspace, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const parsed = z.enum(["active", "disabled"]).safeParse(req.body?.status);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid user status." });
    const user = await User.findOne({ _id: req.params.id, organisationId: req.organisationId, role: "user" });
    if (!user) return res.status(404).json({ success: false, message: "User account not found in your organisation." });
    if (user.accountStatus !== parsed.data) {
      user.accountStatus = parsed.data;
      user.sessionVersion = (user.sessionVersion || 0) + 1;
      await user.save();
    }
    return res.json({ success: true, message: "User status updated.", user: { id: user._id, accountStatus: user.accountStatus } });
  } catch (error) { return next(error); }
});

router.post("/users/:id/reset-access", requireActiveAdminWorkspace, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const user = await User.findOne({ _id: req.params.id, organisationId: req.organisationId, role: "user" });
    if (!user) return res.status(404).json({ success: false, message: "User account not found in your organisation." });
    const temporaryPassword = crypto.randomBytes(24).toString("base64url");
    user.passwordHash = await bcrypt.hash(temporaryPassword, 12);
    user.sessionVersion = (user.sessionVersion || 0) + 1;
    await user.save();
    return res.json({ success: true, message: "Access reset. Share this temporary password securely; it is shown only once.", temporaryPassword });
  } catch (error) { return next(error); }
});

export default router;
