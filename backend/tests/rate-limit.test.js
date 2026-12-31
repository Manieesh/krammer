import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import "./test-database.js";

process.env.API_RATE_LIMIT_WINDOW_MS = "60000";
process.env.API_RATE_LIMIT_MAX = "3";
process.env.LOGIN_RATE_LIMIT_WINDOW_MS = "60000";
process.env.LOGIN_RATE_LIMIT_MAX = "3";

let app;
let server;
let baseApi;

before(async () => {
  ({ default: app } = await import("../app.js"));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseApi = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  await mongoose.disconnect();
  if (server) {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("normal API requests use configurable limit and fourth request is 429", async () => {
  const statuses = [];
  for (let index = 0; index < 4; index += 1) {
    const response = await fetch(`${baseApi}/devices`);
    statuses.push(response.status);
  }
  assert.deepEqual(statuses, [401, 401, 401, 429]);
});

test("auth me and csrf token bypass global API limit", async () => {
  for (let index = 0; index < 4; index += 1) {
    const me = await fetch(`${baseApi}/auth/me`);
    assert.equal(me.status, 401);
    const csrf = await fetch(`${baseApi}/auth/csrf-token`);
    assert.equal(csrf.status, 200);
  }
});

test("failed login keeps strict configurable limit", async () => {
  const statuses = [];
  for (let index = 0; index < 4; index += 1) {
    const response = await fetch(`${baseApi}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": "invalid" },
      body: JSON.stringify({ email: "invalid", password: "x" }),
    });
    statuses.push(response.status);
  }
  assert.deepEqual(statuses, [403, 403, 403, 429]);
});
