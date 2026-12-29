import mongoose from "mongoose";

const deviceCommandSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Device", required: true, index: true },
    deviceName: { type: String, required: true, trim: true, maxlength: 40 },
    hardwareId: { type: String, required: true, trim: true, maxlength: 40, index: true },
    userName: { type: String, required: true, trim: true, maxlength: 80 },
    commandType: { type: String, required: true, trim: true, maxlength: 50 },
    commandPayload: { type: String, required: true, maxlength: 2000 },
    parameters: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ["queued", "simulated_success", "simulated_failure", "sms_submitted", "sms_sent", "sms_delivered", "awaiting_response", "acknowledged", "failed", "timed_out", "rejected"],
      default: "queued",
      index: true,
    },
    response: { type: String, default: "", maxlength: 2000 },
    rawControllerResponse: { type: String, default: "", maxlength: 2000 },
    source: { type: String, enum: ["software_simulation", "twilio_sms"], default: "software_simulation" },
    twilioMessageSid: { type: String, default: "", index: true },
    replyMessageSid: { type: String, default: "" },
    sentAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    replyReceivedAt: { type: Date, default: null },
    processedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

deviceCommandSchema.index({ userId: 1, deviceId: 1, createdAt: -1 });
deviceCommandSchema.index({ deviceId: 1, status: 1, createdAt: -1 });

export default mongoose.model("DeviceCommand", deviceCommandSchema);
