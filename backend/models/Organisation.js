import mongoose from "mongoose";

const organisationSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  status: { type: String, enum: ["active", "suspended"], default: "active", index: true },
}, { timestamps: true });

export default mongoose.model("Organisation", organisationSchema);
