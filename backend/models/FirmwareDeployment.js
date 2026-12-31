import mongoose from "mongoose";

const firmwareDeploymentSchema = new mongoose.Schema(
  {
    organisationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organisation", required: true, index: true },
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Device", required: true, index: true },
    firmwareVersion: { type: String, required: true, trim: true, maxlength: 40 },
    firmwareUrl: { type: String, required: true, trim: true, maxlength: 2048 },
    sha256: { type: String, required: true, lowercase: true, match: /^[a-f0-9]{64}$/ },
    status: {
      type: String,
      enum: ["pending_hardware_integration", "cancelled"],
      default: "pending_hardware_integration",
      index: true,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true }
);

firmwareDeploymentSchema.index({ organisationId: 1, deviceId: 1, createdAt: -1 });

export default mongoose.model("FirmwareDeployment", firmwareDeploymentSchema);
