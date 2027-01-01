import mongoose from "mongoose";

let listenersAttached = false;

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on("error", (error) => {
    console.error("MongoDB connection error:", error?.message || "Unknown database error");
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected.");
  });

  mongoose.connection.on("reconnected", () => {
    console.info("MongoDB reconnected.");
  });
}

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured");

  attachConnectionListeners();

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });
  } catch (error) {
    const reason = error?.message || "Unable to connect to MongoDB.";
    throw new Error(
      `MongoDB connection failed (${reason}). Check DNS/network connectivity, Atlas IP allowlist, and database credentials.`
    );
  }

  console.log("MongoDB connected");
}

export default connectDatabase;
