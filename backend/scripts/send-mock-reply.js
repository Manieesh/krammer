import "dotenv/config";
import crypto from "node:crypto";
import { isProduction, mockWebhookSignature } from "../services/smsProvider.adapter.js";

if (isProduction()) {
  console.error("Refusing to run mock reply script in production (NODE_ENV=production).");
  process.exit(1);
}

const provider = (process.env.SMS_PROVIDER || "mock").trim().toLowerCase();
if (provider !== "mock") {
  console.error(`Refusing to run mock reply script when SMS_PROVIDER=${provider}.`);
  process.exit(1);
}

const secret = process.env.SMS_WEBHOOK_SECRET || "";
if (!secret) {
  console.error("SMS_WEBHOOK_SECRET is not configured.");
  process.exit(1);
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--fail") {
      args.success = "false";
    } else if (token.startsWith("--") && i + 1 < argv.length) {
      args[token.slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const sim = String(args.sim || "").trim();
if (!sim) {
  console.error("Usage: node scripts/send-mock-reply.js --sim <SIM> [--correlation-id <id>] [--success true|false | --fail] [--reply <text>] [--message-id <id>] [--url <webhookUrl>]");
  process.exit(1);
}

const success = args.success === undefined ? true : String(args.success).toLowerCase() === "true";
const correlationId = String(args["correlation-id"] || args.correlationId || "").trim();
const providerMessageId = String(args["message-id"] || args.messageId || `dev-mock-${crypto.randomUUID()}`).trim();
const reply = String(args.reply || (success ? "VALVE_COMMAND_OK" : "VALVE_COMMAND_FAILED"));
const port = Number(process.env.PORT) || 5000;
const webhookUrl = String(args.url || `http://localhost:${port}/api/webhooks/incoming-sms`).trim();

const payload = {
  providerMessageId,
  sim,
  correlationId,
  success,
  reply,
};

const rawBody = Buffer.from(JSON.stringify(payload), "utf8");
const signature = mockWebhookSignature(rawBody, secret);

const response = await fetch(webhookUrl, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Krammer-Signature": signature,
  },
  body: rawBody,
});

const responseText = await response.text();
console.log(`Webhook HTTP ${response.status}`);
console.log(responseText);
if (!response.ok) {
  process.exitCode = 1;
}
