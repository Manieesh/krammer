import mongoose from "mongoose";

const smsMessageSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    direction: { type: String, enum: ["outgoing", "incoming"], required: true },
    messageSid: { type: String, required: true, unique: true, index: true },
    relatedMessageSid: { type: String, default: "" },
    from: { type: String, required: true, trim: true },
    to: { type: String, required: true, trim: true },
    body: { type: String, default: "", maxlength: 1600 },
    status: {
      type: String,
      enum: ["accepted", "queued", "sending", "sent", "delivered", "undelivered", "failed", "received", "unknown"],
      default: "unknown",
    },
    errorCode: { type: String, default: "" },
    providerCreatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

smsMessageSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model("SmsMessage", smsMessageSchema);
