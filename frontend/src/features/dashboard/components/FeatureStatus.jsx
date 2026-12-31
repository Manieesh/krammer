import React from "react";

const features = [
  { no: "01", name: "Set Serial Number", access: "Admin, Super Admin", status: "PARTIAL", detail: "10-character alphanumeric validation and database update are implemented. Physical controller update is not connected." },
  { no: "02", name: "Set Date & Time", access: "Admin, User", status: "SIMULATION ONLY", detail: "Date/time validation and command payload generation are implemented. Controller RTC is not synchronized." },
  { no: "03", name: "Set Alarm (up to 4)", access: "Admin, User", status: "PARTIAL", detail: "Four alarm slots, saved schedules, edit, enable/disable and remove are implemented. Hardware scheduling is not connected." },
  { no: "04", name: "View Alarm Information", access: "Admin, User", status: "PARTIAL", detail: "Saved alarm schedules are displayed. Live alarm information is not retrieved from the controller." },
  { no: "05", name: "Valve ON/OFF", access: "Admin, User", status: "SIMULATION ONLY", detail: "Controls, state guards, daily limits and command lifecycle are implemented. SMS transport and physical valve actuation are not integrated." },
  { no: "06", name: "Night Mode", access: "Admin, Super Admin", status: "PARTIAL", detail: "Default enabled state, 11 PM–4 AM IST server-side blocking and settings are implemented. Controller OFF scheduling is not connected." },
  { no: "07", name: "Get Controller Status", access: "Admin, User, Super Admin", status: "SIMULATION ONLY", detail: "Status request command is generated and recorded. Live controller status/telemetry is unavailable." },
  { no: "08", name: "Shutdown Controller", access: "Admin, User", status: "SIMULATION ONLY", detail: "Shutdown request and confirmation are implemented. No physical shutdown is performed." },
  { no: "09", name: "Clear Messages", access: "Admin, Super Admin", status: "SIMULATION ONLY", detail: "Clear-message command is validated and recorded. GSM module messages are not cleared." },
  { no: "10", name: "FOTA Update", access: "Super Admin", status: "PARTIAL", detail: "HTTPS URL, version and SHA-256 validation plus deployment-plan storage are implemented. Firmware is not transferred." },
  { no: "11", name: "Set Client Key", access: "Super Admin", status: "SIMULATION ONLY", detail: "Six-character key validation and redaction in command history are implemented. Controller authentication key is not updated." },
  { no: "12", name: "Flash Erase", access: "Admin (Super Admin also allowed)", status: "SIMULATION ONLY", detail: "Destructive-operation confirmation and command validation are implemented. Controller flash is not erased." },
  { no: "13", name: "External Flash Erase", access: "Super Admin", status: "SIMULATION ONLY", detail: "Confirmation and command validation are implemented. SPI flash is not erased." },
];

export default function FeatureStatus() {
  const counts = features.reduce((acc, item) => ({ ...acc, [item.status]: (acc[item.status] || 0) + 1 }), {});
  return <section className="feature-status-panel">
    <header className="feature-status-heading">
      <div><h3>Feature Implementation Status</h3><p>Based on the approved 13-command Krammer specification and current application code.</p></div>
      <span className="feature-status-note">Code review · Not live hardware verification</span>
    </header>
    <div className="feature-status-summary">
      <div><strong>{features.length}</strong><span>Total features</span></div>
      <div><strong>{counts.PARTIAL || 0}</strong><span>Partially implemented</span></div>
      <div><strong>{counts["SIMULATION ONLY"] || 0}</strong><span>Simulation only</span></div>
    </div>
    <div className="feature-status-table-wrap">
      <table className="feature-status-table">
        <thead><tr><th>No.</th><th>Feature</th><th>Access</th><th>Status</th><th>Implementation details</th></tr></thead>
        <tbody>{features.map((item) => <tr key={item.no}>
          <td>{item.no}</td><td><strong>{item.name}</strong></td><td>{item.access}</td>
          <td><span className={"feature-status-pill " + (item.status === "PARTIAL" ? "partial" : "simulation")}>{item.status}</span></td>
          <td>{item.detail}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="feature-status-blocker"><strong>Major integration blocker:</strong> The Airtel SMS adapter currently contains pending-integration errors for sending, webhook verification and incoming-reply parsing. Therefore, none of the 13 features is verified as operating on a physical controller.</div>
  </section>;
}
