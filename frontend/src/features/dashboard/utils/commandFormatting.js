export const formatDeviceDate = (value) => value ? new Date(value).toLocaleString() : "Not yet communicated";
export const formatCommandStatus = (entry) => {
  const status = String(entry?.status || "Unknown");
  const labels = { Pending: "Pending", Sent: "Sent", Delivered: "Delivered", Replied: "Replied", Failed: "Failed", "Timed out": "Timed out", simulated_success: "Simulated · No reply", simulated_failure: "Simulated · Failed" };
  const label = labels[status] || status.replaceAll("_", " ");
  return entry?.simulated && ["Pending", "Sent", "Delivered", "Replied"].includes(status) ? label + " · Simulated" : label;
};
export const getCommandStatusClass = (entry) => {
  const status = String(entry?.status || "").toLowerCase().replace(/[^a-z]+/g, "-");
  if (status.includes("fail")) return "failed";
  if (status.includes("timeout") || status.includes("timed-out")) return "timed-out";
  if (status.includes("reply") || status.includes("deliver")) return "success";
  if (status.includes("sent")) return "sent";
  if (status.includes("pending")) return "pending";
  if (status.includes("simulated-success")) return "simulated";
  return "unknown";
};
