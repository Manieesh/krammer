const fixedCommands = Object.freeze({
  VALVE_OPEN: "*SVC,OPEN_VALVE,$",
  VALVE_CLOSE: "*SVC,CLOSE_VALVE,$",
  VALVE_STATUS: "*GET_STATUS,$",
  ALARM_INFO: "*ALARMINFO$",
  CONTROLLER_INFO: "*CTRLINFO$",
  CLEAR_MESSAGES: "*CLEARMSG$",
});

const customerAllowedCommands = new Set([
  "VALVE_OPEN",
  "VALVE_CLOSE",
  "VALVE_STATUS",
  "ALARM_INFO",
  "ALARM_UPDATE",
  "SHUTDOWN_UPDATE",
]);

export function buildControllerCommand(commandType, parameters = {}) {
  if (commandType === "SHUTDOWN_UPDATE") {
    if (typeof parameters.enabled !== "boolean") {
      throw new Error("Shutdown command requires an enabled boolean.");
    }
    return parameters.enabled ? "*SHUTDOWN,1,$" : "*SHUTDOWN,0,$";
  }

  if (commandType === "SERIAL_UPDATE") {
    const serial = String(parameters.serialNumber || "");
    if (!/^[A-Za-z0-9]{10}$/.test(serial)) {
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
      day < 1 || day > 31 ||
      month < 1 || month > 12 ||
      year < 2000 || year > 2099 ||
      weekday < 0 || weekday > 6
    ) {
      throw new Error("Clock parameters are invalid.");
    }
    return "*SETTIME," + values.join(",") + ",$";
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

  if (commandType === "ADD_AUTHORIZED_NUMBER") {
    const mobile = String(parameters.mobileNumber || "");
    const slot = Number(parameters.slot);
    if (!/^[0-9]{10}$/.test(mobile)) {
      throw new Error("Authorised mobile number must contain exactly 10 digits.");
    }
    if (!Number.isInteger(slot) || slot < 1 || slot > 5) {
      throw new Error("User slot must be a number between 1 and 5.");
    }
    return "*ADDCTRL," + slot + "," + mobile + ",$";
  }

  if (commandType === "DELETE_AUTHORIZED_NUMBER") {
    const slot = Number(parameters.slot);
    if (!Number.isInteger(slot) || slot < 1 || slot > 5) {
      throw new Error("User slot must be a number between 1 and 5.");
    }
    return "*DELCTRL," + slot + ",$";
  }

  const payload = fixedCommands[commandType];
  if (typeof payload === "string") return payload;
  throw new Error("Unsupported or not-yet-verified controller command.");
}

export function isCustomerCommandAllowed(commandType) {
  return customerAllowedCommands.has(commandType);
}

export function getSimulationResponse(commandType) {
  return "SIMULATION ONLY: " + commandType + " was validated. No SMS was sent and no controller action occurred.";
}
