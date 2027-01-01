import assert from "node:assert/strict";
import { test } from "node:test";
import requireAdminAccess from "../middleware/requireAdminAccess.js";
import requireOrganisationContext from "../middleware/requireOrganisationContext.js";
import { buildControllerCommand } from "../services/controllerCommand.service.js";
import { isNightModeWindow, shouldBlockValveCommand, shouldBlockAlarmUpdate } from "../services/nightMode.service.js";

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test("requireAdminAccess blocks user role with 403 and allows admin/superadmin", () => {
  const resUser = createMockRes();
  let nextCalled = false;
  requireAdminAccess({ user: { role: "user" } }, resUser, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(resUser.statusCode, 403);
  assert.equal(resUser.body.code, "ADMIN_ROLE_REQUIRED");

  const resAdmin = createMockRes();
  nextCalled = false;
  requireAdminAccess({ user: { role: "admin" } }, resAdmin, () => { nextCalled = true; });
  assert.equal(nextCalled, true);

  const resSuper = createMockRes();
  nextCalled = false;
  requireAdminAccess({ user: { role: "superadmin" } }, resSuper, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});

test("requireOrganisationContext rejects superadmin without activeOrganisationId with 409", async () => {
  const res = createMockRes();
  let nextCalled = false;
  await requireOrganisationContext(
    { user: { role: "superadmin", organisationId: null }, session: {} },
    res,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, "ORGANISATION_NOT_SELECTED");
});

test("controllerCommand builds expected command strings", () => {
  assert.equal(buildControllerCommand("VALVE_OPEN"), "*OPEN_VALVE,$");
  assert.equal(buildControllerCommand("VALVE_CLOSE"), "*CLOSE_VALVE,$");
  assert.equal(buildControllerCommand("VALVE_STATUS"), "*GET_STATUS,$");
  assert.equal(buildControllerCommand("SERIAL_UPDATE", { serialNumber: "ABC1234567" }), "*SL,ABC1234567,$");
  assert.equal(buildControllerCommand("CLIENT_KEY_UPDATE", { clientKey: "A1B2C3" }), "*KEY,A1B2C3,$");
});

test("nightMode blocks 23:00-03:59 IST and allows daytime IST", () => {
  // 23:30 IST = 18:00 UTC
  assert.equal(isNightModeWindow(new Date("2026-01-01T18:00:00Z")), true);
  assert.equal(shouldBlockValveCommand({ nightModeEnabled: true }, "VALVE_OPEN", new Date("2026-01-01T18:00:00Z")), true);
  // 12:00 IST = 06:30 UTC
  assert.equal(isNightModeWindow(new Date("2026-01-01T06:30:00Z")), false);
  assert.equal(shouldBlockAlarmUpdate({ nightModeEnabled: true }, { enabled: true, hour: 23, minute: 30 }), true);
});
