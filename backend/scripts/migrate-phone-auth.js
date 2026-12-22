import "dotenv/config";
import mongoose from "mongoose";

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is not configured.");
}

try {
  await mongoose.connect(process.env.MONGODB_URI);
  const users = mongoose.connection.collection("users");

  try {
    await users.dropIndex("email_1");
    console.log("Removed the previous non-sparse email index.");
  } catch (error) {
    if (error.codeName !== "IndexNotFound" && error.code !== 27) throw error;
  }

  await users.createIndex({ email: 1 }, { unique: true, sparse: true, name: "email_1" });
  await users.createIndex({ phoneNumber: 1 }, { unique: true, sparse: true, name: "phoneNumber_1" });

  console.log("Phone authentication indexes are ready.");
} finally {
  await mongoose.disconnect();
}
