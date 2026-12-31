const NIGHT_START_MINUTE = 23 * 60; // 11:00 PM IST (1380)
const NIGHT_END_MINUTE = 4 * 60; // 4:00 AM IST (240)

export function getIndiaTimeParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}

export function getIndiaDateKey(date = new Date()) {
  const parts = getIndiaTimeParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function isNightModeWindow(date = new Date()) {
  const parts = getIndiaTimeParts(date);
  const minuteOfDay = Number(parts.hour) * 60 + Number(parts.minute);
  return minuteOfDay >= NIGHT_START_MINUTE || minuteOfDay < NIGHT_END_MINUTE;
}

export function isAlarmInNightModeWindow(hour, minute = 0) {
  const parsedHour = Number(hour);
  const parsedMinute = Number(minute);
  if (!Number.isInteger(parsedHour) || parsedHour < 0 || parsedHour > 23) return false;
  if (!Number.isInteger(parsedMinute) || parsedMinute < 0 || parsedMinute > 59) return false;
  const minuteOfDay = parsedHour * 60 + parsedMinute;
  return minuteOfDay >= NIGHT_START_MINUTE || minuteOfDay < NIGHT_END_MINUTE;
}

export function shouldBlockValveCommand(device, commandType, date = new Date()) {
  if (commandType !== "VALVE_OPEN" && commandType !== "VALVE_CLOSE") return false;
  if (device?.nightModeEnabled === false) return false;
  return isNightModeWindow(date);
}

export function shouldBlockAlarmUpdate(device, parameters = {}) {
  if (device?.nightModeEnabled === false) return false;
  if (parameters?.enabled !== true) return false;
  return isAlarmInNightModeWindow(parameters.hour, parameters.minute ?? 0);
}
