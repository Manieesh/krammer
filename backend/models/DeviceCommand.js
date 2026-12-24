import mongoose from "mongoose";

const deviceCommandSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    deviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Device",
      required: true,
      index: true,
    },
    // Snapshot identifiers keep audit records readable even if a device is renamed or deleted.
    deviceName: { type: String, required: true, trim: true, maxlength: 40 },
    hardwareId: { type: String, required: true, trim: true, maxlength: 40, index: true },
    userName: { type: String, required: true, trim: true, maxlength: 80 },
    commandType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    commandPayload: {
      type: String,
      required: true,
      maxlength: 2000,
    },
    parameters: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ["processing", "simulated_success", "simulated_failure"],
      default: "processing",
    },
    response: {
      type: String,
      default: "",
      maxlength: 2000,
    },
    source: {
      type: String,
      enum: ["software_simulation"],
      default: "software_simulation",
    },
    processedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

deviceCommandSchema.index({ userId: 1, deviceId: 1, createdAt: -1 });

export default mongoose.model("DeviceCommand", deviceCommandSchema);