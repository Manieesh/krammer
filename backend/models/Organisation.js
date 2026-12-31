import mongoose from "mongoose";

const organisationSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  apiKeyFingerprint: { type: String, unique: true, sparse: true, select: false },
  gatewayEncrypted: { type: String, default: "", select: false },
  status: { type: String, enum: ["active", "suspended"], default: "active", index: true },
  gatewayProvider: { type: String, enum: ["Airtel IQ"], default: "Airtel IQ" },
}, { timestamps: true });

export default mongoose.model("Organisation", organisationSchema);
