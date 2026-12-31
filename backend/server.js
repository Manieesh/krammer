import "dotenv/config";
import mongoose from "mongoose";
import app from "./app.js";
import connectDatabase from "./config/database.js";
import { expireTimedOutCommands } from "./services/commandLifecycle.service.js";

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  if (!process.env.FRONTEND_URL) {
    throw new Error("FRONTEND_URL is not configured");
  }

  await connectDatabase();

  const timeoutSweep = setInterval(() => {
    expireTimedOutCommands().catch((error) => {
      console.error("Command timeout sweep error:", error.message);
    });
  }, 30_000);
  timeoutSweep.unref?.();

  const server = app.listen(PORT, () => {
    console.log(`Krammer API listening on http://localhost:${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/api/health`);
  });

  let isShuttingDown = false;

  const shutdown = (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.log(`${signal} received; shutting down gracefully`);
    clearInterval(timeoutSweep);

    // Stop accepting new connections, then close MongoDB after active HTTP
    // requests have completed.
    server.close(async (serverError) => {
      if (serverError) {
        console.error("HTTP server shutdown error:", serverError);
      }

      try {
        await mongoose.disconnect();
        console.log("MongoDB disconnected");
        process.exitCode = serverError ? 1 : 0;
      } catch (databaseError) {
        console.error("MongoDB shutdown error:", databaseError);
        process.exitCode = 1;
      }
    });

    // Close idle keep-alive connections immediately where supported.
    server.closeIdleConnections?.();
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch((error) => {
  console.error("Krammer API startup failed:", error.message);
  process.exitCode = 1;
});
