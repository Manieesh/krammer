import assert from "node:assert/strict";
import { test } from "node:test";
import requireAdminAccess from "../middleware/requireAdminAccess.js";
import requireOrganisationContext from "../middleware/requireOrganisationContext.js";
import { buildControllerCommand, isCommandAllowedForRole } from "../services/controllerCommand.service.js";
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

test("requireAdminAccess rejects missing authentication with 401 (no permissive fallback)", () => {
  const resMissing = createMockRes();
  let nextCalled = false;
  requireAdminAccess({}, resMissing, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(resMissing.statusCode, 401);
  assert.equal(resMissing.body.code, "AUTH_REQUIRED");
});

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

test("requireOrganisationContext rejects superadmin without activeOrganisationId (409) and user without org (403)", async () => {
  const resSuper = createMockRes();
  let nextCalled = false;
  await requireOrganisationContext(
    { user: { role: "superadmin", organisationId: null }, session: {} },
    resSuper,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, false);
  assert.equal(resSuper.statusCode, 409);
  assert.equal(resSuper.body.code, "ORGANISATION_NOT_SELECTED");

  const resUser = createMockRes();
  await requireOrganisationContext(
    { user: { role: "user", organisationId: null }, session: {} },
    resUser,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, false);
  assert.equal(resUser.statusCode, 403);
  assert.equal(resUser.body.code, "ORGANISATION_SETUP_REQUIRED");
});

test("controllerCommand builds expected command strings for all documented commands", () => {
  assert.equal(buildControllerCommand("VALVE_OPEN"), "*OPEN_VALVE,$");
  assert.equal(buildControllerCommand("VALVE_CLOSE"), "*CLOSE_VALVE,$");
  assert.equal(buildControllerCommand("VALVE_STATUS"), "*GET_STATUS,$");
  assert.equal(buildControllerCommand("ALARM_INFO"), "*ALARMINFO$");
  assert.equal(buildControllerCommand("SHUTDOWN_UPDATE"), "*SHUTDOWN,$");
  assert.equal(buildControllerCommand("CLEAR_MESSAGES"), "*CLEARMSG,$");
  assert.equal(buildControllerCommand("FOTA_UPDATE"), "*FOTA_START,$");
  assert.equal(buildControllerCommand("FLASH_ERASE"), "*FMC_ERASE,$");
  assert.equal(buildControllerCommand("EXTERNAL_FLASH_ERASE"), "*SPI_FLASH_ERASE");
  assert.equal(buildControllerCommand("SERIAL_UPDATE", { serialNumber: "ABC1234567" }), "*SL,ABC1234567,$");
  assert.equal(buildControllerCommand("CLIENT_KEY_UPDATE", { clientKey: "A1B2C3" }), "*KEY,A1B2C3,$");
  assert.equal(buildControllerCommand("NIGHT_MODE_UPDATE", { enabled: true }), "*NIGHT_MODE,1,$");
  assert.throws(() => buildControllerCommand("SERIAL_UPDATE", { serialNumber: "BAD" }));
});

test("authoritative controller command permissions match Khandapada spec", () => {
  // Flash Erase: Admin only
  assert.equal(isCommandAllowedForRole("FLASH_ERASE", "admin"), true);
  assert.equal(isCommandAllowedForRole("FLASH_ERASE", "superadmin"), false);
  assert.equal(isCommandAllowedForRole("FLASH_ERASE", "user"), false);

  // Super Admin only: FOTA, Client Key, External Flash Erase
  for (const cmd of ["FOTA_UPDATE", "CLIENT_KEY_UPDATE", "EXTERNAL_FLASH_ERASE"]) {
    assert.equal(isCommandAllowedForRole(cmd, "superadmin"), true);
    assert.equal(isCommandAllowedForRole(cmd, "admin"), false);
    assert.equal(isCommandAllowedForRole(cmd, "user"), false);
  }

  // Super Admin + Admin: Serial, Night Mode, Clear Messages
  for (const cmd of ["SERIAL_UPDATE", "NIGHT_MODE_UPDATE", "CLEAR_MESSAGES"]) {
    assert.equal(isCommandAllowedForRole(cmd, "superadmin"), true);
    assert.equal(isCommandAllowedForRole(cmd, "admin"), true);
    assert.equal(isCommandAllowedForRole(cmd, "user"), false);
  }

  // Admin + User: Valve ON/OFF, Set Date & Time, Set Alarm, Alarm Info, Shutdown
  for (const cmd of ["VALVE_OPEN", "VALVE_CLOSE", "CLOCK_UPDATE", "ALARM_UPDATE", "ALARM_INFO", "SHUTDOWN_UPDATE"]) {
    assert.equal(isCommandAllowedForRole(cmd, "admin"), true);
    assert.equal(isCommandAllowedForRole(cmd, "user"), true);
    assert.equal(isCommandAllowedForRole(cmd, "superadmin"), false);
  }

  // All roles: Get Controller Status
  assert.equal(isCommandAllowedForRole("VALVE_STATUS", "superadmin"), true);
  assert.equal(isCommandAllowedForRole("VALVE_STATUS", "admin"), true);
  assert.equal(isCommandAllowedForRole("VALVE_STATUS", "user"), true);
});

test("nightMode enforces 23:00-03:59 IST boundaries", () => {
  // 22:59 IST = 17:29 UTC
  assert.equal(isNightModeWindow(new Date("2026-01-01T17:29:00Z")), false);
  // 23:00 IST = 17:30 UTC
  assert.equal(isNightModeWindow(new Date("2026-01-01T17:30:00Z")), true);
  assert.equal(shouldBlockValveCommand({ nightModeEnabled: true }, "VALVE_OPEN", new Date("2026-01-01T17:30:00Z")), true);
  // 03:59 IST = 22:29 UTC (previous day)
  assert.equal(isNightModeWindow(new Date("2025-12-31T22:29:00Z")), true);
  // 04:00 IST = 22:30 UTC (previous day)
  assert.equal(isNightModeWindow(new Date("2025-12-31T22:30:00Z")), false);
  assert.equal(shouldBlockAlarmUpdate({ nightModeEnabled: true }, { enabled: true, hour: 23, minute: 30 }), true);
});
