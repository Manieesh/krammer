import { Router } from "express";
import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import requireAuth from "../middleware/requireAuth.js";
import { csrfSynchronisedProtection } from "../config/csrf.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 30, 1), 100);
    const notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    const unreadCount = await Notification.countDocuments({ userId: req.user._id, read: false });
    return res.json({ success: true, notifications, unreadCount });
  } catch (error) {
    return next(error);
  }
});

router.patch("/read-all", csrfSynchronisedProtection, async (req, res, next) => {
  try {
    await Notification.updateMany({ userId: req.user._id, read: false }, { $set: { read: true } });
    return res.json({ success: true, message: "All notifications marked as read." });
  } catch (error) {
    return next(error);
  }
});

router.patch("/:id/read", csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid notification ID." });
    }
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { read: true } },
      { returnDocument: "after" }
    );
    if (!notification) {
      return res.status(404).json({ success: false, message: "Notification not found." });
    }
    return res.json({ success: true, notification });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", csrfSynchronisedProtection, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid notification ID." });
    }
    const deleted = await Notification.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Notification not found." });
    }
    return res.json({ success: true, message: "Notification deleted." });
  } catch (error) {
    return next(error);
  }
});

router.delete("/", csrfSynchronisedProtection, async (req, res, next) => {
  try {
    await Notification.deleteMany({ userId: req.user._id });
    return res.json({ success: true, message: "Notifications cleared." });
  } catch (error) {
    return next(error);
  }
});

export default router;
