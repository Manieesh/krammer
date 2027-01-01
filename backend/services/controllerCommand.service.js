const fixedCommands = Object.freeze({
  VALVE_OPEN: "*OPEN_VALVE,$",
  VALVE_CLOSE: "*CLOSE_VALVE,$",
  VALVE_STATUS: "*GET_STATUS,$",
  ALARM_INFO: "*ALARMINFO$",
  CONTROLLER_INFO: "*GET_STATUS,$",
  SHUTDOWN_UPDATE: "*SHUTDOWN,$",
  CLEAR_MESSAGES: "*CLEARMSG,$",
  FOTA_UPDATE: "*FOTA_START,$",
  FLASH_ERASE: "*FMC_ERASE,$",
  EXTERNAL_FLASH_ERASE: "*SPI_FLASH_ERASE",
});

export const COMMAND_PERMISSIONS = Object.freeze({
  VALVE_OPEN: ["admin", "user"],
  VALVE_CLOSE: ["admin", "user"],
  VALVE_STATUS: ["superadmin", "admin", "user"],
  CONTROLLER_INFO: ["superadmin", "admin", "user"],
  ALARM_INFO: ["admin", "user"],
  ALARM_UPDATE: ["admin", "user"],
  CLOCK_UPDATE: ["admin", "user"],
  SHUTDOWN_UPDATE: ["admin", "user"],
  SERIAL_UPDATE: ["superadmin", "admin"],
  NIGHT_MODE_UPDATE: ["superadmin", "admin"],
  CLEAR_MESSAGES: ["superadmin", "admin"],
  FOTA_UPDATE: ["superadmin"],
  CLIENT_KEY_UPDATE: ["superadmin"],
  FLASH_ERASE: ["admin"],
  EXTERNAL_FLASH_ERASE: ["superadmin"],
});

export function isCommandAllowedForRole(commandType, role) {
  const allowed = COMMAND_PERMISSIONS[commandType];
  return Array.isArray(allowed) && allowed.includes(role);
}

export function buildControllerCommand(commandType, parameters = {}) {
  if (commandType === "SERIAL_UPDATE") {
    const serial = String(parameters.serialNumber || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{10}$/.test(serial)) {
      throw new Error("Serial number must contain exactly 10 letters and numbers.");
    }
    return "*SL," + serial + ",$";
  }

  if (commandType === "CLOCK_UPDATE") {
    const { hour, minute, second, day, month, year, weekday } = parameters;
    const values = [hour, minute, second, day, month, year, weekday];
    if (
      !values.every(Number.isInteger) ||
      hour < 0 || hour > 23 ||
      minute < 0 || minute > 59 ||
      second < 0 || second > 59 ||
      year < 2000 || year > 2099 ||
      month < 1 || month > 12 ||
      weekday < 0 || weekday > 6
    ) {
      throw new Error("Clock parameters are invalid.");
    }
    const date = new Date(Date.UTC(year, month - 1, day));
    if (!Number.isInteger(day) || date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      throw new Error("Enter a valid calendar date.");
    }
    return "*SETTIME," + [
      String(hour).padStart(2, "0"),
      String(minute).padStart(2, "0"),
      String(second).padStart(2, "0"),
      String(day).padStart(2, "0"),
      String(month).padStart(2, "0"),
      year,
      weekday,
    ].join(",") + ",$";
  }

  if (commandType === "ALARM_UPDATE") {
    const alarmNumber = Number(parameters.alarmNumber);
    const enabled = parameters.enabled;
    const valveState = Number(parameters.valveState);
    const hour = Number(parameters.hour);
    const minute = Number(parameters.minute);
    const weekdayEnabled = Number(parameters.weekdayEnabled);
    const weekday = Number(parameters.weekday);
    if (!Number.isInteger(alarmNumber) || alarmNumber < 1 || alarmNumber > 4) {
      throw new Error("Alarm number must be between 1 and 4.");
    }
    if (typeof enabled !== "boolean") {
      throw new Error("Alarm status must be enabled or disabled.");
    }
    if (![0, 1].includes(valveState) || !Number.isInteger(hour) || hour < 0 || hour > 23 ||
        !Number.isInteger(minute) || minute < 0 || minute > 59 ||
        ![0, 1].includes(weekdayEnabled) || !Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
      throw new Error("Alarm time, valve state, or weekday settings are invalid.");
    }
    return "*SETALARM," + alarmNumber + "," + (enabled ? 1 : 0) + "," + valveState + "," +
      String(hour).padStart(2, "0") + "," + String(minute).padStart(2, "0") + "," +
      weekdayEnabled + "," + weekday + ",$";
  }

  if (commandType === "NIGHT_MODE_UPDATE") {
    if (typeof parameters.enabled !== "boolean") {
      throw new Error("Night Mode requires an enabled boolean.");
    }
    return parameters.enabled ? "*NIGHT_MODE,1,$" : "*NIGHT_MODE,0,$";
  }

  if (commandType === "CLIENT_KEY_UPDATE") {
    const key = String(parameters.clientKey || "").trim();
    if (!/^[A-Za-z0-9]{6}$/.test(key)) {
      throw new Error("Client key must contain exactly six letters and numbers.");
    }
    return "*KEY," + key + ",$";
  }

  const payload = fixedCommands[commandType];
  if (typeof payload === "string") return payload;
  throw new Error("Unsupported or not-yet-verified controller command.");
}

export function getSimulationResponse(commandType) {
  return "SIMULATION ONLY: " + commandType + " was validated. No SMS was sent and no physical controller action occurred.";
}
