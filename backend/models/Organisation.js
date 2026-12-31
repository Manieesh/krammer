import mongoose from "mongoose";

const organisationSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  status: { type: String, enum: ["active", "suspended"], default: "active", index: true },
  // Atomic organisation-wide counter; disabled users still occupy one of the five slots.
  userAccountCount: { type: Number, min: 0, default: 0 },
  smsGatewayEncrypted: { type: String, default: "", select: false },
}, { timestamps: true });

export default mongoose.model("Organisation", organisationSchema);
