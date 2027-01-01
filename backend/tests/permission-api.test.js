import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

import "./test-database.js";

const baseUrl = "http://127.0.0.1";
const password = "PermissionTest123!";
const suffix = `${process.pid}-${Date.now()}`;
const userEmail = `permission-user-${suffix}@example.test`;
const adminEmail = `permission-admin-${suffix}@example.test`;
const targetEmail = `target-user-${suffix}@example.test`;
const otherEmail = `other-user-${suffix}@example.test`;
const createdEmail = `created-user-${suffix}@example.test`;
let server;
let baseApi;
let app;
let connectDatabase;
let Organisation;
let User;
let Device;
let organisation;
let otherOrganisation;
let device;
let otherDevice;
let targetUser;

function extractSid(setCookie) {
  return setCookie.match(/krammer\.sid=([^;]+)/)?.[1] || "";
}
function cookieHeader(sid) {
  return sid ? `krammer.sid=${sid}` : "";
}
async function csrfToken(sid = "") {
  const response = await fetch(`${baseApi}/auth/csrf-token`, {
    headers: sid ? { Cookie: cookieHeader(sid) } : {},
  });
  const data = await response.json();
  assert.equal(response.ok, true, data.message);
  const nextSid = extractSid(response.headers.getSetCookie?.().join(",") || response.headers.get("set-cookie") || "") || sid;
  return { token: data.csrfToken, sid: nextSid };
}
async function login(email) {
  const token = await csrfToken();
  const response = await fetch(`${baseApi}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": token.token,
      Cookie: cookieHeader(token.sid),
    },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json();
  assert.equal(response.ok, true, data.message);
  return extractSid(response.headers.getSetCookie?.().join(",") || response.headers.get("set-cookie") || "") || token.sid;
}
async function api(sid, path, { method = "GET", body } = {}) {
  const token = await csrfToken(sid);
  const headers = {
    Cookie: cookieHeader(token.sid),
    ...(method !== "GET" && method !== "HEAD" ? { "X-CSRF-Token": token.token } : {}),
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${baseApi}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  return { status: response.status, data };
}

before(async () => {
  ([{ default: app }, { default: connectDatabase }, { default: Organisation }, { default: User }, { default: Device }] = await Promise.all([
    import("../app.js"),
    import("../config/database.js"),
    import("../models/Organisation.js"),
    import("../models/User.js"),
    import("../models/Device.js"),
  ]));
  await connectDatabase();
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseApi = `${baseUrl}:${server.address().port}/api`;

  const organisationInsert = await Organisation.collection.insertOne({
    name: `Permission Org ${suffix}`,
    status: "active",
    userAccountCount: 0,
    apiKeyFingerprint: `permission-${suffix}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const otherOrganisationInsert = await Organisation.collection.insertOne({
    name: `Other Org ${suffix}`,
    status: "active",
    userAccountCount: 0,
    apiKeyFingerprint: `other-${suffix}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  organisation = await Organisation.findById(organisationInsert.insertedId);
  otherOrganisation = await Organisation.findById(otherOrganisationInsert.insertedId);
  const passwordHash = await bcrypt.hash(password, 12);
  await User.create({
    name: "Permission User",
    email: userEmail,
    passwordHash,
    role: "user",
    organisationId: organisation._id,
    accountStatus: "active",
  });
  await User.create({
    name: "Permission Admin",
    email: adminEmail,
    passwordHash,
    role: "admin",
    organisationId: organisation._id,
    accountStatus: "active",
  });
  targetUser = await User.create({
    name: "Target User",
    email: targetEmail,
    passwordHash,
    role: "user",
    organisationId: organisation._id,
    accountStatus: "disabled",
  });
  await User.create({
    name: "Other User",
    email: otherEmail,
    passwordHash,
    role: "user",
    organisationId: otherOrganisation._id,
    accountStatus: "active",
  });
  device = await Device.create({
    organisationId: organisation._id,
    name: "Permission Device",
    hardwareId: "PERM123456",
    sim: "+919876543210",
  });
  otherDevice = await Device.create({
    organisationId: otherOrganisation._id,
    name: "Other Device",
    hardwareId: "OTH1234567",
    sim: "+919876543211",
    alarms: [{ alarmNumber: 1, enabled: true, valveState: 1, hour: 12, minute: 0 }],
  });
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    const orgIds = [organisation?._id, otherOrganisation?._id].filter(Boolean);
    if (User) await User.deleteMany({ email: { $in: [userEmail, adminEmail, targetEmail, otherEmail, createdEmail] } });
    if (Device && orgIds.length) await Device.deleteMany({ organisationId: { $in: orgIds } });
    if (Organisation && orgIds.length) await Organisation.deleteMany({ _id: { $in: orgIds } });
    await mongoose.disconnect();
  }
  if (server) {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("User gets 403 from every restricted API", async () => {
  const sid = await login(userEmail);
  const cases = [
    { path: "/devices", method: "POST", body: { name: "New Device", hardwareId: "NEW1234567", sim: "+919876543212" } },
    { path: `/devices/${device._id}`, method: "PATCH", body: { name: "Changed Device" } },
    { path: `/devices/${device._id}`, method: "DELETE" },
    { path: `/devices/${device._id}/valve-limits`, method: "PATCH", body: { open: 3, close: 3 } },
    { path: "/gateway", method: "GET" },
    { path: "/gateway", method: "PUT", body: { apiKey: "test-api-key" } },
    { path: "/gateway", method: "DELETE" },
    { path: "/management/users", method: "GET" },
    { path: "/management/users", method: "POST", body: { name: "Created User", email: createdEmail, password: "Created123!" } },
    { path: `/management/users/${targetUser._id}/status`, method: "PATCH", body: { status: "active" } },
    { path: `/management/users/${targetUser._id}/reset-access`, method: "POST", body: {} },
    { path: `/devices/${device._id}/commands`, method: "POST", body: { commandType: "SERIAL_UPDATE", parameters: { serialNumber: "SER1234567" } } },
    { path: `/devices/${device._id}/commands`, method: "POST", body: { commandType: "FLASH_ERASE", parameters: {} } },
    { path: `/devices/${device._id}/night-mode`, method: "PATCH", body: { enabled: false } },
    { path: `/devices/${device._id}/commands`, method: "POST", body: { commandType: "CLEAR_MESSAGES", parameters: {} } },
  ];
  for (const item of cases) {
    const response = await api(sid, item.path, item);
    assert.equal(response.status, 403, `${item.method} ${item.path}: ${response.data.message}`);
  }
});

test("Admin succeeds on every restricted API", async () => {
  const sid = await login(adminEmail);
  const create = await api(sid, "/devices", {
    method: "POST",
    body: { name: "Admin Device", hardwareId: "ADM1234567", sim: "+919876543213" },
  });
  assert.equal(create.status, 201, create.data.message);
  const createdDeviceId = create.data.device._id;
  const patch = await api(sid, `/devices/${createdDeviceId}`, {
    method: "PATCH",
    body: { name: "Admin Device Changed" },
  });
  assert.equal(patch.status, 200, patch.data.message);
  const limits = await api(sid, `/devices/${device._id}/valve-limits`, {
    method: "PATCH",
    body: { open: 3, close: 3 },
  });
  assert.equal(limits.status, 200, limits.data.message);
  const gatewayGet = await api(sid, "/gateway");
  assert.equal(gatewayGet.status, 200, gatewayGet.data.message);
  const gatewayPut = await api(sid, "/gateway", {
    method: "PUT",
    body: { apiKey: "test-api-key" },
  });
  assert.equal(gatewayPut.status, 200, gatewayPut.data.message);
  const gatewayDelete = await api(sid, "/gateway", { method: "DELETE" });
  assert.equal(gatewayDelete.status, 200, gatewayDelete.data.message);
  const usersGet = await api(sid, "/management/users");
  assert.equal(usersGet.status, 200, usersGet.data.message);
  const usersPost = await api(sid, "/management/users", {
    method: "POST",
    body: { name: "Created User", email: createdEmail, password: "Created123!" },
  });
  assert.equal(usersPost.status, 201, usersPost.data.message);
  const status = await api(sid, `/management/users/${targetUser._id}/status`, {
    method: "PATCH",
    body: { status: "active" },
  });
  assert.equal(status.status, 200, status.data.message);
  const reset = await api(sid, `/management/users/${targetUser._id}/reset-access`, {
    method: "POST",
    body: {},
  });
  assert.equal(reset.status, 200, reset.data.message);
  const serial = await api(sid, `/devices/${device._id}/commands`, {
    method: "POST",
    body: { commandType: "SERIAL_UPDATE", parameters: { serialNumber: "SER1234567" } },
  });
  assert.equal(serial.status, 201, serial.data.message);
  const erase = await api(sid, `/devices/${device._id}/commands`, {
    method: "POST",
    body: { commandType: "FLASH_ERASE", parameters: {} },
  });
  assert.equal(erase.status, 201, erase.data.message);
  const night = await api(sid, `/devices/${device._id}/night-mode`, {
    method: "PATCH",
    body: { enabled: false },
  });
  assert.equal(night.status, 200, night.data.message);
  const clear = await api(sid, `/devices/${device._id}/commands`, {
    method: "POST",
    body: { commandType: "CLEAR_MESSAGES", parameters: {} },
  });
  assert.equal(clear.status, 201, clear.data.message);
  const deleteDevice = await api(sid, `/devices/${createdDeviceId}`, { method: "DELETE" });
  assert.equal(deleteDevice.status, 200, deleteDevice.data.message);
});

test("User alarm add/edit/remove stays available only within the own organisation", async () => {
  const sid = await login(userEmail);
  const alarm = {
    alarmNumber: 2,
    enabled: true,
    valveState: 1,
    hour: 12,
    minute: 30,
    weekdayEnabled: 0,
    weekday: 0,
  };
  const add = await api(sid, `/devices/${device._id}/commands`, {
    method: "POST",
    body: { commandType: "ALARM_UPDATE", parameters: alarm },
  });
  assert.equal(add.status, 201, add.data.message);
  const edit = await api(sid, `/devices/${device._id}/commands`, {
    method: "POST",
    body: { commandType: "ALARM_UPDATE", parameters: { ...alarm, minute: 45 } },
  });
  assert.equal(edit.status, 201, edit.data.message);
  const remove = await api(sid, `/devices/${device._id}/alarms/2`, { method: "DELETE" });
  assert.equal(remove.status, 200, remove.data.message);
  const otherRemove = await api(sid, `/devices/${otherDevice._id}/alarms/1`, { method: "DELETE" });
  assert.equal(otherRemove.status, 404, otherRemove.data.message);
  const otherUpdate = await api(sid, `/devices/${otherDevice._id}/commands`, {
    method: "POST",
    body: { commandType: "ALARM_UPDATE", parameters: alarm },
  });
  assert.equal(otherUpdate.status, 404, otherUpdate.data.message);
});
