import mongoose from "mongoose";

const organisationSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  apiKeyFingerprint: { type: String, required: true, unique: true, select: false },
  gatewayEncrypted: { type: String, required: true, select: false },
  gatewayProvider: { type: String, enum: ["Airtel IQ"], default: "Airtel IQ" },
}, { timestamps: true });

export default mongoose.model("Organisation", organisationSchema);
