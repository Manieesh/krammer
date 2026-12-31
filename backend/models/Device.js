import mongoose from "mongoose";

const deviceSchema = new mongoose.Schema(
  {
    organisationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organisation", required: true, index: true },
    // Retained only to migrate records created before organisation sharing.
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", select: false },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    hardwareId: {
      type: String,
      required: true,
      trim: true,
      // Existing devices may retain legacy short IDs. New creates/updates are
      // validated as exactly 10 alphanumeric characters in device.routes.js.
      maxlength: 40,
    },
    sim: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
    },
    online: {
      type: Boolean,
      default: false,
    },
    nightModeEnabled: {
      type: Boolean,
      default: true,
    },
    open: {
      type: Boolean,
      default: false,
    },
    firmware: {
      type: String,
      default: "v2.4.1",
    },
    lastCommunication: {
      type: Date,
      default: null,
    },
    valveLimits: {
      open: { type: Number, default: 4, min: 0, max: 1000 },
      close: { type: Number, default: 4, min: 0, max: 1000 },
    },
    valveUsage: {
      date: { type: String, default: "" },
      openCount: { type: Number, default: 0, min: 0 },
      closeCount: { type: Number, default: 0, min: 0 },
    },
    alarms: [{
      alarmNumber: { type: Number, min: 1, max: 4, required: true },
      enabled: { type: Boolean, default: false },
      valveState: { type: Number, enum: [0, 1], default: 1 },
      hour: { type: Number, min: 0, max: 23, required: true },
      minute: { type: Number, min: 0, max: 59, required: true },
      weekdayEnabled: { type: Number, enum: [0, 1], default: 0 },
      weekday: { type: Number, min: 0, max: 6, default: 0 },
    }],
  },
  { timestamps: true }
);

deviceSchema.index({ organisationId: 1, hardwareId: 1 }, { unique: true });
deviceSchema.index({ organisationId: 1, sim: 1 }, { unique: true });

export default mongoose.model("Device", deviceSchema);
