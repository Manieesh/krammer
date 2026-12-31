import { formatDeviceDate, formatCommandStatus, getCommandStatusClass } from "../utils/commandFormatting.js";

export default function CommandHistoryPage({ historyRows }) {
  return (
    <section className="manage-devices-page">
      <header className="dashboard-header"><div className="dashboard-heading"><h1>Command History</h1><p>Organisation command audit · simulated operations only.</p></div></header>
      <section className="content dashboard-content">
        <div className="manage-table-card"><div className="table-scroll">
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
        </div></div>
      </section>
    </section>
  );
}
