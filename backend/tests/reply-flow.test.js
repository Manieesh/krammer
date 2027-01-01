import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import "./test-database.js";

process.env.SMS_PROVIDER = "mock";
process.env.SMS_WEBHOOK_SECRET = "reply-flow-test-secret";

let app;
let server;
let baseApi;
let Organisation;
let Device;
let DeviceCommand;
let IncomingReply;
let organisation;
let otherOrganisation;
let device;
let otherDevice;
let command;
let failedCommand;
let duplicateCommand;
let duplicateDevice;

function signature(rawBody) {
  return crypto.createHmac("sha256", process.env.SMS_WEBHOOK_SECRET).update(rawBody).digest("hex");
}

async function webhook(body, providerMessageId, sim, correlationId, success = true) {
  const rawBody = Buffer.from(JSON.stringify({
    providerMessageId,
    sim,
    correlationId,
    success,
    reply: success ? "VALVE_OPEN_OK" : "VALVE_OPEN_FAILED",
  }));
  return fetch(`${baseApi}/webhooks/incoming-sms`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Krammer-Signature": signature(rawBody),
    },
    body: rawBody,
  });
}

before(async () => {
  const [{ default: appImport }, { default: OrganisationImport }, { default: DeviceImport }, { default: DeviceCommandImport }, { default: IncomingReplyImport }] = await Promise.all([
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
  await IncomingReply.deleteMany({ providerMessageId: { $in: ["reply-message-1", "reply-message-failed", "reply-message-duplicate", "reply-message-unmatched", "reply-message-ambiguous"] } });
  await Device.deleteMany({ hardwareId: { $in: ["AMB1234567", "SER1234567"] } });
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseApi = `http://127.0.0.1:${server.address().port}/api`;

  const orgInsert = await Organisation.collection.insertOne({
    name: `Reply Flow Org ${Date.now()}`,
    status: "active",
    userAccountCount: 0,
    apiKeyFingerprint: `reply-flow-${Date.now()}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const otherOrgInsert = await Organisation.collection.insertOne({
    name: `Reply Flow Other ${Date.now()}`,
    status: "active",
    userAccountCount: 0,
    apiKeyFingerprint: `reply-flow-other-${Date.now()}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  organisation = await Organisation.findById(orgInsert.insertedId);
  otherOrganisation = await Organisation.findById(otherOrgInsert.insertedId);
  device = await Device.create({
    organisationId: organisation._id,
    name: "Reply Device",
    hardwareId: "REP1234567",
    sim: "+919876543212",
    open: false,
  });
  otherDevice = await Device.create({
    organisationId: otherOrganisation._id,
    name: "Other Reply Device",
    hardwareId: "OTH1234567",
    sim: "+919876543299",
    open: false,
  });
  duplicateDevice = await Device.create({
    organisationId: organisation._id,
    name: "Duplicate Device",
    hardwareId: "DUP1234567",
    sim: "+919876543211",
    open: false,
  });
  command = await DeviceCommand.create({
    organisationId: organisation._id,
    deviceId: device._id,
    deviceName: device.name,
    hardwareId: device.hardwareId,
    userName: "Reply Test",
    commandType: "VALVE_OPEN",
    commandPayload: "*OPEN_VALVE,$",
    parameters: {},
    status: "Sent",
    providerCorrelationId: "reply-correlation-1",
    providerSource: "mock",
    simulated: true,
  });
  duplicateCommand = await DeviceCommand.create({
    organisationId: organisation._id,
    deviceId: duplicateDevice._id,
    deviceName: duplicateDevice.name,
    hardwareId: duplicateDevice.hardwareId,
    userName: "Reply Test",
    commandType: "VALVE_OPEN",
    commandPayload: "*OPEN_VALVE,$",
    parameters: {},
    status: "Sent",
    providerCorrelationId: "reply-correlation-duplicate",
    providerSource: "mock",
    simulated: true,
  });
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    const orgIds = [organisation?._id, otherOrganisation?._id].filter(Boolean);
    if (IncomingReply) await IncomingReply.deleteMany({ providerMessageId: { $in: ["reply-message-1", "reply-message-failed", "reply-message-duplicate", "reply-message-unmatched", "reply-message-ambiguous"] } });
    if (DeviceCommand && orgIds.length) await DeviceCommand.deleteMany({ organisationId: { $in: orgIds } });
    if (Device && orgIds.length) await Device.deleteMany({ organisationId: { $in: orgIds } });
    if (Organisation && orgIds.length) await Organisation.deleteMany({ _id: { $in: orgIds } });
    await mongoose.disconnect();
  }
  if (server) {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("mock provider send returns Sent and simulated", async () => {
  const { MockSmsProvider } = await import("../services/smsProvider.adapter.js");
  const provider = new MockSmsProvider("reply-flow-test-secret");
  const result = await provider.sendCommand({ correlationId: "mock-correlation" });
  assert.equal(result.status, "Sent");
  assert.equal(result.simulated, true);
  assert.equal(result.providerCorrelationId, "mock-correlation");
});

test("webhook rejects unverified request", async () => {
  const rawBody = Buffer.from(JSON.stringify({ providerMessageId: "unverified" }));
  const response = await fetch(`${baseApi}/webhooks/incoming-sms`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Krammer-Signature": "invalid" },
    body: rawBody,
  });
  assert.equal(response.status, 401);
});

test("matched successful reply updates command and valve state", async () => {
  const response = await webhook("{}", "reply-message-1", "+919876543212", "reply-correlation-1", true);
  assert.equal(response.status, 200);
  const responseData = await response.json();
  assert.equal(responseData.matched, true, JSON.stringify(responseData));
  const savedCommand = await DeviceCommand.findById(command._id);
  assert.equal(savedCommand.status, "Replied");
  assert.equal(savedCommand.response, "VALVE_OPEN_OK");
  const savedDevice = await Device.findById(device._id);
  assert.equal(savedDevice.open, true);
});

test("failed reply updates command Failed and leaves valve state unchanged", async () => {
  failedCommand = await DeviceCommand.create({
    organisationId: organisation._id,
    deviceId: device._id,
    deviceName: device.name,
    hardwareId: device.hardwareId,
    userName: "Reply Test",
    commandType: "VALVE_OPEN",
    commandPayload: "*OPEN_VALVE,$",
    parameters: {},
    status: "Sent",
    providerCorrelationId: "reply-correlation-failed",
    providerSource: "mock",
    simulated: true,
  });
  const response = await webhook("{}", "reply-message-failed", "+919876543212", "reply-correlation-failed", false);
  assert.equal(response.status, 200);
  const responseData = await response.json();
  assert.equal(responseData.matched, true, JSON.stringify(responseData));
  const savedCommand = await DeviceCommand.findById(failedCommand._id);
  assert.equal(savedCommand.status, "Failed");
  const savedDevice = await Device.findById(device._id);
  assert.equal(savedDevice.open, true);
});

test("duplicate provider message ID is ignored", async () => {
  const first = await webhook("{}", "reply-message-duplicate", "+919876543211", "reply-correlation-duplicate", true);
  assert.equal(first.status, 200);
  const duplicate = await webhook("{}", "reply-message-duplicate", "+919876543211", "reply-correlation-duplicate", true);
  assert.equal(duplicate.status, 200);
  const data = await duplicate.json();
  assert.equal(data.duplicate, true);
});

test("unmatched reply is kept for review", async () => {
  const response = await webhook("{}", "reply-message-unmatched", "+919876543298", "unknown-correlation", true);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.unmatched, true);
  const stored = await IncomingReply.findOne({ providerMessageId: "reply-message-unmatched" });
  assert.equal(stored.status, "unmatched");
});

test("duplicate SIM across organisations stays unmatched", async () => {
  const ambiguousDevice = await Device.create({
    organisationId: otherOrganisation._id,
    name: "Ambiguous Reply Device",
    hardwareId: "AMB1234567",
    sim: "+919876543210",
    open: false,
  });
  const response = await webhook("{}", "reply-message-ambiguous", "+919876543210", "reply-correlation-1", true);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.unmatched, true, JSON.stringify(data));
  await Device.deleteOne({ _id: ambiguousDevice._id });
});
