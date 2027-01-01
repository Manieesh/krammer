import mongoose from "mongoose";

const deviceCommandSchema = new mongoose.Schema(
  {
    organisationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organisation", required: true, index: true },
    // Retained only to migrate historical command records to an organisation.
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", select: false },
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Device", required: true, index: true },
    deviceName: { type: String, required: true, trim: true, maxlength: 40 },
    hardwareId: { type: String, required: true, trim: true, maxlength: 40, index: true },
    userName: { type: String, required: true, trim: true, maxlength: 80 },
    commandType: { type: String, required: true, trim: true, maxlength: 50 },
    commandPayload: { type: String, required: true, maxlength: 2000 },
    parameters: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: [
        "Pending", "Sent", "Delivered", "Replied", "Failed", "Timed out",
        "simulated_success", "simulated_failure", "awaiting_response", "acknowledged", "failed", "timed_out", "rejected",
      ],
      default: "simulated_success",
      index: true,
    },
    response: { type: String, default: "", maxlength: 2000 },
    rawControllerResponse: { type: String, default: "", maxlength: 2000 },
    providerCorrelationId: { type: String, default: "", trim: true, maxlength: 200, index: true },
    providerSource: { type: String, enum: ["mock", "airtel", "software_simulation"], default: "software_simulation" },
    // Explicitly persist the transport label written by command routes.
    transport: {
      type: String,
      enum: ["software_simulation", "pending_sms", "mock_sms", "sms_provider"],
      default: "software_simulation",
    },
    simulated: { type: Boolean, default: false },
    valveQuotaReserved: { type: Boolean, default: false },
    sentAt: { type: Date, default: null },
    replyReceivedAt: { type: Date, default: null },
    processedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

deviceCommandSchema.index({ organisationId: 1, deviceId: 1, createdAt: -1 });
deviceCommandSchema.index({ deviceId: 1, status: 1, createdAt: -1 });
// Supports webhook reply matching by tenant, device, correlation ID and lifecycle status.
deviceCommandSchema.index({ organisationId: 1, deviceId: 1, providerCorrelationId: 1, status: 1 });
// Enforce at most one pending valve command per device across concurrent requests.
deviceCommandSchema.index(
  { organisationId: 1, deviceId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      commandType: { $in: ["VALVE_OPEN", "VALVE_CLOSE"] },
      status: { $in: ["Pending", "Sent", "Delivered"] },
    },
    name: "unique_pending_valve_command_per_device",
  }
);

export default mongoose.model("DeviceCommand", deviceCommandSchema);
