import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import "./test-database.js";

process.env.SMS_PROVIDER = "mock";
process.env.SMS_WEBHOOK_SECRET = "safety-test-secret";
process.env.COMMAND_TIMEOUT_MS = "500";

let app;
let server;
let baseApi;
let Organisation;
let Device;
let DeviceCommand;
let IncomingReply;
let organisation;
let device;

function sign(rawBody) {
  return crypto.createHmac("sha256", process.env.SMS_WEBHOOK_SECRET).update(rawBody).digest("hex");
}

async function sendWebhook({ providerMessageId, sim, correlationId, success, reply }) {
  const rawBody = Buffer.from(JSON.stringify({ providerMessageId, sim, correlationId, success, reply }));
  return fetch(`${baseApi}/webhooks/incoming-sms`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Krammer-Signature": sign(rawBody),
    },
    body: rawBody,
  });
}

before(async () => {
  const [
    { default: appImport },
    { default: OrganisationImport },
    { default: DeviceImport },
    { default: DeviceCommandImport },
    { default: IncomingReplyImport },
  ] = await Promise.all([
    import("../app.js"),
    import("../models/Organisation.js"),
    import("../models/Device.js"),
    import("../models/DeviceCommand.js"),
    import("../models/IncomingReply.js"),
  ]);
  app = appImport;
  Organisation = OrganisationImport;
  Device = DeviceImport;
  DeviceCommand = DeviceCommandImport;
  IncomingReply = IncomingReplyImport;

  await mongoose.connect(process.env.MONGODB_URI);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseApi = `http://127.0.0.1:${server.address().port}/api`;

  const orgInsert = await Organisation.collection.insertOne({
    name: `Safety Test Org ${Date.now()}`,
    status: "active",
    userAccountCount: 0,
    apiKeyFingerprint: `safety-test-${Date.now()}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  organisation = await Organisation.findById(orgInsert.insertedId);
  device = await Device.create({
    organisationId: organisation._id,
    name: "Safety Valve",
    hardwareId: "SAF1234567",
    sim: "+919876500001",
    open: false,
    online: true,
    valveLimits: { open: 4, close: 4 },
  });
});

after(async () => {
  process.env.NODE_ENV = "test";
  process.env.SMS_PROVIDER = "mock";
  if (mongoose.connection.readyState === 1) {
    if (IncomingReply) await IncomingReply.deleteMany({ sim: "919876500001" });
    if (DeviceCommand && organisation?._id) await DeviceCommand.deleteMany({ organisationId: organisation._id });
    if (Device && organisation?._id) await Device.deleteMany({ organisationId: organisation._id });
    if (Organisation && organisation?._id) await Organisation.deleteMany({ _id: organisation._id });
    await mongoose.disconnect();
  }
  if (server) {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("mock provider and mock webhook are blocked in production", async () => {
  const { MockSmsProvider, getSmsProvider } = await import("../services/smsProvider.adapter.js");
  const prevEnv = process.env.NODE_ENV;
  const prevProvider = process.env.SMS_PROVIDER;
  try {
    process.env.NODE_ENV = "production";
    process.env.SMS_PROVIDER = "mock";
    assert.throws(() => new MockSmsProvider("secret"), /disabled in production/i);
    assert.throws(() => getSmsProvider(), /disabled in production/i);

    process.env.SMS_PROVIDER = "";
    assert.throws(() => getSmsProvider(), /disabled in production/i);

    process.env.SMS_PROVIDER = "mock";
    const response = await sendWebhook({
      providerMessageId: "prod-blocked-1",
      sim: "+919876500001",
      correlationId: "prod-corr",
      success: true,
      reply: "OK",
    });
    assert.equal(response.status, 403);
    const body = await response.json();
    assert.equal(body.code, "MOCK_WEBHOOK_DISABLED");
  } finally {
    process.env.NODE_ENV = prevEnv;
    process.env.SMS_PROVIDER = prevProvider;
  }
});

test("Night Mode is on by default and blocks 11 PM to 4 AM IST including alarms", async () => {
  const {
    isNightModeWindow,
    isAlarmInNightModeWindow,
    shouldBlockValveCommand,
    shouldBlockAlarmUpdate,
  } = await import("../services/nightMode.service.js");

  assert.equal(device.nightModeEnabled, true);

  // IST is UTC+5:30.
  // 22:59 IST = 17:29 UTC (allowed)
  assert.equal(isNightModeWindow(new Date("2026-12-31T17:29:00Z")), false);
  // 23:00 IST = 17:30 UTC (blocked)
  assert.equal(isNightModeWindow(new Date("2026-12-31T17:30:00Z")), true);
  // 00:00 IST = 18:30 UTC (blocked)
  assert.equal(isNightModeWindow(new Date("2026-12-31T18:30:00Z")), true);
  // 03:59 IST = 22:29 UTC (blocked)
  assert.equal(isNightModeWindow(new Date("2026-12-31T22:29:00Z")), true);
  // 04:00 IST = 22:30 UTC (allowed)
  assert.equal(isNightModeWindow(new Date("2026-12-31T22:30:00Z")), false);

  assert.equal(shouldBlockValveCommand({ nightModeEnabled: true }, "VALVE_OPEN", new Date("2026-12-31T17:30:00Z")), true);
  assert.equal(shouldBlockValveCommand({ nightModeEnabled: true }, "VALVE_CLOSE", new Date("2026-12-31T22:29:00Z")), true);
  assert.equal(shouldBlockValveCommand({ nightModeEnabled: true }, "VALVE_OPEN", new Date("2026-12-31T22:30:00Z")), false);
  assert.equal(shouldBlockValveCommand({ nightModeEnabled: false }, "VALVE_OPEN", new Date("2026-12-31T17:30:00Z")), false);

  assert.equal(isAlarmInNightModeWindow(22, 59), false);
  assert.equal(isAlarmInNightModeWindow(23, 0), true);
  assert.equal(isAlarmInNightModeWindow(2, 30), true);
  assert.equal(isAlarmInNightModeWindow(3, 59), true);
  assert.equal(isAlarmInNightModeWindow(4, 0), false);

  assert.equal(shouldBlockAlarmUpdate({ nightModeEnabled: true }, { enabled: true, hour: 23, minute: 0 }), true);
  assert.equal(shouldBlockAlarmUpdate({ nightModeEnabled: true }, { enabled: true, hour: 3, minute: 59 }), true);
  assert.equal(shouldBlockAlarmUpdate({ nightModeEnabled: true }, { enabled: false, hour: 23, minute: 0 }), false);
  assert.equal(shouldBlockAlarmUpdate({ nightModeEnabled: true }, { enabled: true, hour: 4, minute: 0 }), false);
  assert.equal(shouldBlockAlarmUpdate({ nightModeEnabled: false }, { enabled: true, hour: 1, minute: 0 }), false);
});

test("unanswered command times out, keeps quota, and late success does not double-count", async () => {
  const { expireTimedOutCommands } = await import("../services/commandLifecycle.service.js");
  const { getIndiaDateKey } = await import("../services/nightMode.service.js");
  const today = getIndiaDateKey();

  await Device.updateOne(
    { _id: device._id },
    { $set: { open: false, valveUsage: { date: today, openCount: 1, closeCount: 0 } } }
  );

  const oldSentAt = new Date(Date.now() - 10_000);
  const cmd = await DeviceCommand.create({
    organisationId: organisation._id,
    deviceId: device._id,
    deviceName: device.name,
    hardwareId: device.hardwareId,
    userName: "Safety Test",
    commandType: "VALVE_OPEN",
    commandPayload: "*OPEN_VALVE,$",
    status: "Sent",
    providerCorrelationId: "timeout-corr-1",
    providerSource: "mock",
    simulated: true,
    valveQuotaReserved: true,
    sentAt: oldSentAt,
  });

  const expiredCount = await expireTimedOutCommands({ organisationId: organisation._id, deviceId: device._id });
  assert.equal(expiredCount, 1);

  const afterTimeout = await DeviceCommand.findById(cmd._id).lean();
  assert.equal(afterTimeout.status, "Timed out");
  assert.equal(afterTimeout.valveQuotaReserved, true);

  const deviceAfterTimeout = await Device.findById(device._id).lean();
  assert.equal(deviceAfterTimeout.valveUsage.openCount, 1);

  // Late successful reply arrives after timeout
  const replyRes = await sendWebhook({
    providerMessageId: "late-reply-1",
    sim: "+919876500001",
    correlationId: "timeout-corr-1",
    success: true,
    reply: "VALVE_OPEN_OK",
  });
  assert.equal(replyRes.status, 200);
  const replyJson = await replyRes.json();
  assert.equal(replyJson.matched, true);
  assert.equal(replyJson.lateReply, true);
  assert.equal(replyJson.status, "Replied");

  const deviceAfterLate = await Device.findById(device._id).lean();
  assert.equal(deviceAfterLate.open, true);
  assert.equal(deviceAfterLate.valveUsage.openCount, 1);

  const cmdAfterLate = await DeviceCommand.findById(cmd._id).lean();
  assert.equal(cmdAfterLate.status, "Replied");
  assert.equal(cmdAfterLate.valveQuotaReserved, true);
});

test("failed reply releases reserved valve quota without going negative", async () => {
  const { getIndiaDateKey } = await import("../services/nightMode.service.js");
  const today = getIndiaDateKey();

  await Device.updateOne(
    { _id: device._id },
    { $set: { open: false, valveUsage: { date: today, openCount: 1, closeCount: 0 } } }
  );

  const cmd = await DeviceCommand.create({
    organisationId: organisation._id,
    deviceId: device._id,
    deviceName: device.name,
    hardwareId: device.hardwareId,
    userName: "Safety Test",
    commandType: "VALVE_OPEN",
    commandPayload: "*OPEN_VALVE,$",
    status: "Sent",
    providerCorrelationId: "fail-quota-corr-1",
    providerSource: "mock",
    simulated: true,
    valveQuotaReserved: true,
    sentAt: new Date(),
  });

  const replyRes = await sendWebhook({
    providerMessageId: "fail-quota-reply-1",
    sim: "+919876500001",
    correlationId: "fail-quota-corr-1",
    success: false,
    reply: "VALVE_OPEN_FAILED",
  });
  assert.equal(replyRes.status, 200);

  const updatedCmd = await DeviceCommand.findById(cmd._id).lean();
  assert.equal(updatedCmd.status, "Failed");
  assert.equal(updatedCmd.valveQuotaReserved, false);

  const updatedDevice = await Device.findById(device._id).lean();
  assert.equal(updatedDevice.valveUsage.openCount, 0);
  assert.equal(updatedDevice.open, false);
});
