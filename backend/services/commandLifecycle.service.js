import Device from "../models/Device.js";
import DeviceCommand from "../models/DeviceCommand.js";
import { getIndiaDateKey } from "./nightMode.service.js";

export const PENDING_COMMAND_STATUSES = Object.freeze(["Pending", "Sent", "Delivered"]);

export function getCommandTimeoutMs() {
  const parsed = Number.parseInt(process.env.COMMAND_TIMEOUT_MS || "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 120000;
}

export async function releaseValveQuotaIfReserved(command) {
  if (!command || (command.commandType !== "VALVE_OPEN" && command.commandType !== "VALVE_CLOSE")) {
    return false;
  }
  const claimed = await DeviceCommand.findOneAndUpdate(
    { _id: command._id, valveQuotaReserved: true },
    { $set: { valveQuotaReserved: false } },
    { returnDocument: "before" }
  ).lean();
  if (!claimed) return false;

  const commandDate = getIndiaDateKey(command.createdAt ? new Date(command.createdAt) : new Date());
  const counter = command.commandType === "VALVE_OPEN" ? "openCount" : "closeCount";

  await Device.updateOne(
    {
      _id: command.deviceId,
      organisationId: command.organisationId,
      "valveUsage.date": commandDate,
    },
    [{
      $set: {
        [`valveUsage.${counter}`]: {
          $max: [0, { $subtract: [{ $ifNull: [`$valveUsage.${counter}`, 0] }, 1] }],
        },
      },
    }],
    { updatePipeline: true }
  );
  return true;
}

export async function reclaimValveQuotaOnLateSuccess(command) {
  if (!command || (command.commandType !== "VALVE_OPEN" && command.commandType !== "VALVE_CLOSE")) {
    return false;
  }
  const reclaimed = await DeviceCommand.findOneAndUpdate(
    { _id: command._id, valveQuotaReserved: false },
    { $set: { valveQuotaReserved: true } },
    { returnDocument: "before" }
  ).lean();
  if (!reclaimed) return false;

  const commandDate = getIndiaDateKey(command.createdAt ? new Date(command.createdAt) : new Date());
  const today = getIndiaDateKey();
  if (commandDate !== today) {
    return true;
  }

  const counter = command.commandType === "VALVE_OPEN" ? "openCount" : "closeCount";
  await Device.updateOne(
    { _id: command.deviceId, organisationId: command.organisationId },
    [{
      $set: {
        valveUsage: {
          date: today,
          openCount: {
            $cond: [
              { $eq: ["$valveUsage.date", today] },
              { $add: [{ $ifNull: ["$valveUsage.openCount", 0] }, counter === "openCount" ? 1 : 0] },
              counter === "openCount" ? 1 : 0,
            ],
          },
          closeCount: {
            $cond: [
              { $eq: ["$valveUsage.date", today] },
              { $add: [{ $ifNull: ["$valveUsage.closeCount", 0] }, counter === "closeCount" ? 1 : 0] },
              counter === "closeCount" ? 1 : 0,
            ],
          },
        },
      },
    }],
    { updatePipeline: true }
  );
  return true;
}

export async function expireTimedOutCommands(filter = {}, now = new Date()) {
  const timeoutMs = getCommandTimeoutMs();
  const cutoff = new Date(now.getTime() - timeoutMs);
  const query = {
    ...filter,
    status: { $in: PENDING_COMMAND_STATUSES },
    $or: [
      { sentAt: { $ne: null, $lte: cutoff } },
      { sentAt: null, createdAt: { $lte: cutoff } },
    ],
  };

  const expired = await DeviceCommand.find(query)
    .select("_id organisationId deviceId commandType createdAt valveQuotaReserved")
    .lean();

  let count = 0;
  for (const command of expired) {
    const updated = await DeviceCommand.findOneAndUpdate(
      { _id: command._id, status: { $in: PENDING_COMMAND_STATUSES } },
      {
        $set: {
          status: "Timed out",
          response: "No reply received before the timeout period expired.",
          processedAt: now,
        },
      },
      { returnDocument: "after" }
    ).lean();
    if (!updated) continue;
    count += 1;
    await releaseValveQuotaIfReserved(updated);
  }
  return count;
}
