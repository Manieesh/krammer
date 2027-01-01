import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import "./test-database.js";

const baseUrl = "http://127.0.0.1";
const password = "OrganisationAdmin123!";
const suffix = `${process.pid}-${Date.now()}`;
let server;
let baseApi;
let app;
let connectDatabase;
let Organisation;
let User;
let Device;
let organisation;
let otherOrganisation;
let admin;
let otherAdmin;
let targetUser;
let limitOrganisation;
let limitAdmin;
let limitUsers = [];
let createdUserId;
let createdDeviceId;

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

  const passwordHash = await bcrypt.hash(password, 12);
  const orgInsert = await Organisation.collection.insertOne({
    name: `Phase1 Org ${suffix}`,
    status: "active",
    userAccountCount: 0,
    apiKeyFingerprint: `phase1-${suffix}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const otherOrgInsert = await Organisation.collection.insertOne({
    name: `Phase1 Other ${suffix}`,
    status: "active",
    userAccountCount: 0,
    apiKeyFingerprint: `phase1-other-${suffix}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const limitOrgInsert = await Organisation.collection.insertOne({
    name: `Phase1 Limit ${suffix}`,
    status: "active",
    userAccountCount: 4,
    apiKeyFingerprint: `phase1-limit-${suffix}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  organisation = await Organisation.findById(orgInsert.insertedId);
  otherOrganisation = await Organisation.findById(otherOrgInsert.insertedId);
  limitOrganisation = await Organisation.findById(limitOrgInsert.insertedId);
  admin = await User.create({
    name: "Phase1 Admin",
    email: `phase1-admin-${suffix}@example.test`,
    passwordHash,
    role: "admin",
    organisationId: organisation._id,
    accountStatus: "active",
  });
  otherAdmin = await User.create({
    name: "Phase1 Other Admin",
    email: `phase1-other-admin-${suffix}@example.test`,
    passwordHash,
    role: "admin",
    organisationId: otherOrganisation._id,
    accountStatus: "active",
  });
  limitAdmin = await User.create({
    name: "Phase1 Limit Admin",
    email: `phase1-limit-admin-${suffix}@example.test`,
    passwordHash,
    role: "admin",
    organisationId: limitOrganisation._id,
    accountStatus: "active",
  });
  targetUser = await User.create({
    name: "Phase1 Target",
    email: `phase1-target-${suffix}@example.test`,
    passwordHash,
    role: "user",
    organisationId: organisation._id,
    accountStatus: "disabled",
  });
  limitUsers = await User.insertMany(Array.from({ length: 4 }, (_, index) => ({
    name: `Limit User ${index}`,
    email: `phase1-limit-user-${index}-${suffix}@example.test`,
    passwordHash,
    role: "user",
    organisationId: limitOrganisation._id,
    accountStatus: "disabled",
  })));
});

after(async () => {
  if (mongoose.connection.readyState === 1) {
    const emails = [
      admin?.email,
      otherAdmin?.email,
      limitAdmin?.email,
      targetUser?.email,
      `phase1-created-${suffix}@example.test`,
      `phase1-concurrent-a-${suffix}@example.test`,
      `phase1-concurrent-b-${suffix}@example.test`,
      `phase1-sixth-${suffix}@example.test`,
      ...(limitUsers || []).map((user) => user?.email),
    ].filter(Boolean);
    const orgIds = [organisation?._id, otherOrganisation?._id, limitOrganisation?._id].filter(Boolean);
    if (User && emails.length) await User.deleteMany({ email: { $in: emails } });
    if (Device && orgIds.length) await Device.deleteMany({ organisationId: { $in: orgIds } });
    if (Organisation && orgIds.length) await Organisation.deleteMany({ _id: { $in: orgIds } });
    await mongoose.disconnect();
  }
  if (server) {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Admin creates disabled user, lists, activates, deactivates and resets access", async () => {
  const sid = await login(admin.email);
  const create = await api(sid, "/management/users", {
    method: "POST",
    body: {
      name: "Phase1 Created",
      email: `phase1-created-${suffix}@example.test`,
      password: "Temporary123!",
    },
  });
  assert.equal(create.status, 201, create.data.message);
  assert.equal(create.data.temporaryPassword, "Temporary123!");
  createdUserId = create.data.user.id;
  const created = await User.findById(createdUserId);
  assert.equal(created.accountStatus, "disabled");
  const list = await api(sid, "/management/users");
  assert.equal(list.status, 200, list.data.message);
  assert.equal(list.data.users.some((item) => item._id === createdUserId), true);
  const activate = await api(sid, `/management/users/${createdUserId}/status`, {
    method: "PATCH",
    body: { status: "active" },
  });
  assert.equal(activate.status, 200, activate.data.message);
  const deactivate = await api(sid, `/management/users/${createdUserId}/status`, {
    method: "PATCH",
    body: { status: "disabled" },
  });
  assert.equal(deactivate.status, 200, deactivate.data.message);
  const reset = await api(sid, `/management/users/${createdUserId}/reset-access`, {
    method: "POST",
    body: {},
  });
  assert.equal(reset.status, 200, reset.data.message);
  assert.ok(reset.data.temporaryPassword);
});

test("two simultaneous requests can add only one user when four slots are occupied", async () => {
  const sid = await login(limitAdmin.email);
  const requests = [
    api(sid, "/management/users", {
      method: "POST",
      body: { name: "Concurrent A", email: `phase1-concurrent-a-${suffix}@example.test`, password: "Concurrent123!" },
    }),
    api(sid, "/management/users", {
      method: "POST",
      body: { name: "Concurrent B", email: `phase1-concurrent-b-${suffix}@example.test`, password: "Concurrent123!" },
    }),
  ];
  const responses = await Promise.all(requests);
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
  const sixth = await api(sid, "/management/users", {
    method: "POST",
    body: { name: "Sixth User", email: `phase1-sixth-${suffix}@example.test`, password: "SixthUser123!" },
  });
  assert.equal(sixth.status, 409, sixth.data.message);
});

test("Admin device CRUD is organisation-scoped", async () => {
  const sid = await login(admin.email);
  const otherSid = await login(otherAdmin.email);
  const create = await api(sid, "/devices", {
    method: "POST",
    body: { name: "Phase1 Device", hardwareId: "PHA1234567", sim: "+919876543210" },
  });
  assert.equal(create.status, 201, create.data.message);
  createdDeviceId = create.data.device._id;
  const patch = await api(sid, `/devices/${createdDeviceId}`, {
    method: "PATCH",
    body: { name: "Phase1 Device Changed" },
  });
  assert.equal(patch.status, 200, patch.data.message);
  const list = await api(sid, "/devices");
  assert.equal(list.status, 200, list.data.message);
  assert.equal(list.data.devices.some((item) => item._id === createdDeviceId), true);
  const otherDevice = await Device.create({
    organisationId: otherOrganisation._id,
    name: "Other Device",
    hardwareId: "OTH1234567",
    sim: "+919876543211",
  });
  const crossPatch = await api(sid, `/devices/${otherDevice._id}`, {
    method: "PATCH",
    body: { name: "Cross Organisation" },
  });
  assert.equal(crossPatch.status, 404, crossPatch.data.message);
  const crossDelete = await api(sid, `/devices/${otherDevice._id}`, { method: "DELETE" });
  assert.equal(crossDelete.status, 404, crossDelete.data.message);
  const otherList = await api(otherSid, "/devices");
  assert.equal(otherList.status, 200, otherList.data.message);
  assert.equal(otherList.data.devices.some((item) => item._id === createdDeviceId), false);
  const remove = await api(sid, `/devices/${createdDeviceId}`, { method: "DELETE" });
  assert.equal(remove.status, 200, remove.data.message);
});
