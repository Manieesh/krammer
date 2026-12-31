import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    organisationId: { type: mongoose.Schema.Types.ObjectId, ref: "Organisation", default: null, index: true },
    role: { type: String, enum: ["superadmin", "admin", "user"], default: "user", index: true },
    createdByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    managedUserCount: { type: Number, default: 0, min: 0, max: 5 },
    // Preserve an account's previous state when its organisation is suspended.
    organisationSuspensionPreviousStatus: { type: String, enum: ["active", "disabled", null], default: null, select: false },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, select: false },
    adminPinHash: { type: String, select: false },
    googleId: { type: String, unique: true, sparse: true, select: false },
    emailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    sessionVersion: { type: Number, default: 0 },
    accountStatus: { type: String, enum: ["active", "disabled"], default: "active" },
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
export default User;
