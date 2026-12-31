import mongoose from "mongoose";

const incomingReplySchema = new mongoose.Schema(
  {
    providerMessageId: { type: String, required: true, unique: true, trim: true, maxlength: 200 },
    organisationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organisation", default: null, index: true },
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Device", default: null, index: true },
    commandId: { type: mongoose.Schema.Types.ObjectId, ref: "DeviceCommand", default: null, index: true },
    sim: { type: String, default: "", trim: true, maxlength: 20 },
    correlationId: { type: String, default: "", trim: true, maxlength: 200 },
    success: { type: Boolean, default: false },
    reply: { type: String, default: "", maxlength: 2000 },
    raw: { type: String, default: "", maxlength: 10000 },
    providerSource: { type: String, enum: ["mock", "airtel"], default: "mock" },
    status: { type: String, enum: ["matched", "unmatched", "duplicate"], default: "unmatched", index: true },
  },
  { timestamps: true }
);

incomingReplySchema.index({ organisationId: 1, createdAt: -1 });
incomingReplySchema.index({ status: 1, createdAt: -1 });
// Supports scoped reply history and correlation investigations.
incomingReplySchema.index({ organisationId: 1, deviceId: 1, correlationId: 1, createdAt: -1 });

export default mongoose.model("IncomingReply", incomingReplySchema);
