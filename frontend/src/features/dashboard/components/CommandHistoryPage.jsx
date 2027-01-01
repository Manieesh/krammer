import { formatDeviceDate, formatCommandStatus, getCommandStatusClass } from "../utils/commandFormatting.js";

function exportCsv(rows) {
  const escape = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
  const header = ["When", "Who", "Device", "Serial ID", "Action", "Status", "Reply"];
  const lines = [
    header.map(escape).join(","),
    ...rows.map((item) =>
      [
        formatDeviceDate(item.createdAt),
        item.userName || "Unknown",
        item.deviceName || "",
        item.hardwareId || "",
        item.commandType || "",
        formatCommandStatus(item),
        item.response || item.rawControllerResponse || "",
      ].map(escape).join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `krammer-command-history-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function CommandHistoryPage({ historyRows }) {
  return (
    <section className="manage-devices-page">
      <header className="dashboard-header">
        <div className="dashboard-heading">
          <h1>Command History</h1>
          <p>Organisation command audit · simulated operations only.</p>
        </div>
        {historyRows.length > 0 && (
          <div className="dashboard-header-actions">
            <button type="button" className="admin-manage-devices-btn" onClick={() => exportCsv(historyRows)}>
              Export CSV
            </button>
          </div>
        )}
      </header>
      <section className="content dashboard-content"><div className="manage-table-card"><div className="table-scroll">
        <table className="manage-table">
          <thead><tr><th>When</th><th>Who</th><th>Device</th><th>Action</th><th>Status</th><th>Reply</th></tr></thead>
          <tbody>
            {historyRows.map((item) => <tr key={item._id}>
              <td>{formatDeviceDate(item.createdAt)}</td><td>{item.userName || "Unknown"}</td><td>{item.deviceName} · {item.hardwareId}</td><td>{item.commandType}</td>
              <td><span className={"command-status-badge " + getCommandStatusClass(item)}>{formatCommandStatus(item)}</span></td>
              <td>{item.response || item.rawControllerResponse || "—"}</td>
            </tr>)}
            {!historyRows.length && <tr><td colSpan="6">No command history yet.</td></tr>}
          </tbody>
        </table>
      </div></div></section>
    </section>
  );
}
