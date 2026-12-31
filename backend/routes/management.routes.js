import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import User from "../models/User.js";
import Organisation from "../models/Organisation.js";
import requireAuth from "../middleware/requireAuth.js";
import { csrfSynchronisedProtection } from "../config/csrf.js";

const router = Router();
router.use(requireAuth);
const superOnly = (req, res, next) => req.user.role === "superadmin" ? next() : res.status(403).json({ success: false, code: "SUPERADMIN_REQUIRED", message: "Super Admin access is required." });
const adminOnly = (req, res, next) => req.user.role === "admin" ? next() : res.status(403).json({ success: false, code: "ADMIN_REQUIRED", message: "Admin access is required." });

router.get("/organisations", superOnly, async (_req, res, next) => {
  try {
    const organisations = await Organisation.find().sort({ createdAt: -1 }).lean();
    const result = await Promise.all(organisations.map(async (org) => ({
      ...org,
      admins: await User.find({ organisationId: org._id, role: "admin" }).select("name email accountStatus createdAt").lean(),
      userCount: await User.countDocuments({ organisationId: org._id, role: "user" }),
      deviceCount: 0,
    })));
    res.json({ success: true, organisations: result });
  } catch (error) { next(error); }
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
    const organisation = await Organisation.create({ name: parsed.data.organisationName });
    try {
      const admin = await User.create({
        name: parsed.data.adminName, email,
        passwordHash: await bcrypt.hash(parsed.data.adminPassword, 12),
        role: "admin", organisationId: organisation._id, accountStatus: "active",
      });
      return res.status(201).json({ success: true, organisation: { id: organisation._id, name: organisation.name }, admin: { id: admin._id, name: admin.name, email: admin.email, role: admin.role } });
    } catch (error) {
      await Organisation.deleteOne({ _id: organisation._id });
      if (error?.code === 11000) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });
      throw error;
    }
  } catch (error) { next(error); }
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

    const existingAdmin = await User.exists({ organisationId: organisation._id, role: "admin" });
    if (existingAdmin) return res.status(409).json({ success: false, code: "ADMIN_ALREADY_EXISTS", message: "This organisation already has an Admin account." });

    const email = parsed.data.adminEmail.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });

    const admin = await User.create({
      name: parsed.data.adminName,
      email,
      passwordHash: await bcrypt.hash(parsed.data.adminPassword, 12),
      role: "admin",
      organisationId: organisation._id,
      accountStatus: organisation.status === "suspended" ? "disabled" : "active",
    });
    return res.status(201).json({
      success: true,
      message: "Admin account created and linked to the organisation.",
      admin: { id: admin._id, name: admin.name, email: admin.email, role: admin.role },
    });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });
    next(error);
  }
});

router.post("/organisations/:id/enter", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const organisation = await Organisation.findById(req.params.id).select("_id name status");
    if (!organisation) return res.status(404).json({ success: false, message: "Organisation not found." });
    if (organisation.status !== "active") return res.status(403).json({ success: false, message: "Activate this organisation before opening its workspace." });
    req.session.activeOrganisationId = String(organisation._id);
    return res.json({ success: true, organisation: { id: organisation._id, name: organisation.name } });
  } catch (error) { next(error); }
});
router.delete("/organisation-context", superOnly, csrfSynchronisedProtection, (req, res) => { delete req.session.activeOrganisationId; res.json({ success: true }); });
router.patch("/organisations/:id/status", superOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const status = z.enum(["active", "suspended"]).safeParse(req.body?.status);
    if (!status.success) return res.status(400).json({ success: false, message: "Invalid organisation status." });
    const organisation = await Organisation.findByIdAndUpdate(req.params.id, { status: status.data }, { new: true });
    if (!organisation) return res.status(404).json({ success: false, message: "Organisation not found." });
    await User.updateMany({ organisationId: organisation._id, role: { $in: ["admin", "user"] } }, { $set: { accountStatus: status.data === "active" ? "active" : "disabled" }, $inc: { sessionVersion: 1 } });
    return res.json({ success: true, organisation: { id: organisation._id, name: organisation.name, status: organisation.status } });
  } catch (error) { next(error); }
});

router.get("/users", (req, res, next) => (req.user.role === "admin" || (req.user.role === "superadmin" && req.user.organisationId)) ? next() : res.status(403).json({ success: false, message: "Select an organisation first." }), async (req, res, next) => {
  try {
    const users = await User.find(req.user.role === "superadmin" ? { organisationId: req.user.organisationId, role: "user" } : { createdByAdminId: req.user._id, role: "user" }).select("name email accountStatus createdAt").sort({ createdAt: -1 }).lean();
    res.json({ success: true, users, activeCount: users.filter((user) => user.accountStatus === "active").length, limit: 5 });
  } catch (error) { next(error); }
});

router.post("/users", adminOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!req.user.organisationId) return res.status(409).json({ success: false, code: "ORGANISATION_REQUIRED", message: "Your Admin account is not assigned to an organisation." });
    const schema = z.object({ name: z.string().trim().min(2).max(80), email: z.string().trim().email().max(254), password: z.string().min(8).max(128) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Enter a valid name, email and password of at least 8 characters." });
    const email = parsed.data.email.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });
    const reserved = await User.findOneAndUpdate(
      { _id: req.user._id, role: "admin", $expr: { $lt: [{ $ifNull: ["$managedUserCount", 0] }, 5] } },
      { $inc: { managedUserCount: 1 } }, { new: true }
    );
    if (!reserved) return res.status(409).json({ success: false, code: "USER_LIMIT_REACHED", message: "You have reached your limit of 5 user accounts." });
    try {
      const user = await User.create({ name: parsed.data.name, email, passwordHash: await bcrypt.hash(parsed.data.password, 12), role: "user", organisationId: req.user.organisationId, createdByAdminId: req.user._id, accountStatus: "active" });
      return res.status(201).json({ success: true, message: "User account created.", user: { id: user._id, name: user.name, email: user.email, role: user.role } });
    } catch (error) {
      await User.updateOne({ _id: req.user._id }, { $inc: { managedUserCount: -1 } });
      if (error?.code === 11000) return res.status(409).json({ success: false, code: "ACCOUNT_EXISTS", message: "An account with this email already exists." });
      throw error;
    }
  } catch (error) { next(error); }
});

router.patch("/users/:id/status", adminOnly, csrfSynchronisedProtection, async (req, res, next) => {
  try {
    const status = z.enum(["active", "disabled"]).safeParse(req.body?.status);
    if (!status.success) return res.status(400).json({ success: false, message: "Invalid user status." });
    const user = await User.findOne({ _id: req.params.id, createdByAdminId: req.user._id, role: "user" });
    if (!user) return res.status(404).json({ success: false, message: "User account not found." });
    if (user.accountStatus !== status.data) {
      user.accountStatus = status.data;
      user.sessionVersion = (user.sessionVersion || 0) + 1;
      await user.save();
      if (status.data === "disabled") await User.updateOne({ _id: req.user._id }, { $inc: { managedUserCount: -1 } });
      else {
        const reserved = await User.findOneAndUpdate({ _id: req.user._id, $expr: { $lt: [{ $ifNull: ["$managedUserCount", 0] }, 5] } }, { $inc: { managedUserCount: 1 } }, { new: true });
        if (!reserved) { user.accountStatus = "disabled"; user.sessionVersion += 1; await user.save(); return res.status(409).json({ success: false, code: "USER_LIMIT_REACHED", message: "No account slot is available to reactivate this user." }); }
      }
    }
    return res.json({ success: true, message: "User status updated.", user: { id: user._id, accountStatus: user.accountStatus } });
  } catch (error) { next(error); }
});

export default router;
