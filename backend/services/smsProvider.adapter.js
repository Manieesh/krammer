import crypto from "node:crypto";

function normalizeSim(value) {
  return String(value || "").replace(/[^0-9]/g, "");
}

function mockWebhookSignature(rawBody, secret) {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

function isProduction() {
  return String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
}

function assertNotProductionMock() {
  if (isProduction()) {
    const error = new Error("Mock SMS provider and mock webhook are disabled in production.");
    error.code = "MOCK_PROVIDER_DISABLED";
    throw error;
  }
}

export class MockSmsProvider {
  constructor(secret = process.env.SMS_WEBHOOK_SECRET || "") {
    assertNotProductionMock();
    this.secret = secret;
  }

  async sendCommand({ correlationId }) {
    assertNotProductionMock();
    return {
      providerCorrelationId: correlationId || "mock-" + crypto.randomUUID(),
      status: "Sent",
      simulated: true,
    };
  }

  verifyWebhook(rawBody, headers) {
    assertNotProductionMock();
    if (!this.secret) throw new Error("SMS_WEBHOOK_SECRET is not configured.");
    const signature = String(headers["x-krammer-signature"] || "");
    const expected = mockWebhookSignature(rawBody, this.secret);
    if (!signature || signature.toLowerCase() !== expected.toLowerCase()) {
      throw new Error("Webhook signature is invalid.");
    }
    return true;
  }

  parseIncomingReply(rawBody) {
    assertNotProductionMock();
    let data;
    try {
      data = JSON.parse(rawBody.toString("utf8"));
    } catch {
      throw new Error("Mock webhook body must be JSON.");
    }
    if (!data || typeof data !== "object") throw new Error("Mock webhook body must be an object.");
    return {
      providerMessageId: String(data.providerMessageId || data.messageId || data.id || ""),
      sim: normalizeSim(data.sim || data.from),
      correlationId: String(data.correlationId || data.providerCorrelationId || ""),
      success: data.success === true,
      reply: String(data.reply || data.text || ""),
      raw: rawBody.toString("utf8"),
      simulated: true,
    };
  }
}

export class AirtelSmsProvider {
  async sendCommand() {
    throw new Error("Airtel SMS adapter pending provider documents. No Airtel request format is configured.");
  }

  verifyWebhook() {
    throw new Error("Airtel webhook verification pending provider documents. No Airtel signature format is configured.");
  }

  parseIncomingReply() {
    throw new Error("Airtel incoming reply parser pending provider documents. No Airtel request format is configured.");
  }
}

export function getSmsProvider() {
  const configured = (process.env.SMS_PROVIDER || "").trim().toLowerCase();
  const provider = configured || (isProduction() ? "" : "mock");
  if (provider === "airtel") return new AirtelSmsProvider();
  if (provider === "mock") {
    assertNotProductionMock();
    return new MockSmsProvider();
  }
  if (isProduction()) {
    const error = new Error("Production requires SMS_PROVIDER=airtel. Mock SMS provider is disabled in production.");
    error.code = "MOCK_PROVIDER_DISABLED";
    throw error;
  }
  throw new Error("SMS_PROVIDER must be mock or airtel.");
}

export { normalizeSim, mockWebhookSignature, isProduction };
