import { useState } from "react";
import Controller from "./Controller.jsx";

const getCommandStatusClass = (entry) => {
  const status = String(entry?.status || "").toLowerCase().replace(/[^a-z]+/g, "-");
  if (status.includes("fail")) return "failed";
  if (status.includes("timeout") || status.includes("timed-out")) return "timed-out";
  if (status.includes("reply") || status.includes("deliver")) return "success";
  if (status.includes("sent")) return "sent";
  if (status.includes("pending")) return "pending";
  if (status.includes("simulated-success")) return "simulated";
  return "unknown";
};
const getLocalDateKey = () => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return values.year + "-" + values.month + "-" + values.day;
};

export default function DeviceDetails({ device, label, onCommand, onControllerCommand, onRemoveAlarm, onUpdateLimits, onNightModeToggle, onNotify, nightModeSaving, busy, result, isAdmin, role, controllerTab, onControllerTabChange }) {
  const [showAllActivity, setShowAllActivity] = useState(false);
  const today = getLocalDateKey();
  const usage = device.valveUsage?.date === today ? device.valveUsage : { openCount: 0, closeCount: 0 };
  const openLimit = device.valveLimits?.open ?? 4;
  const closeLimit = device.valveLimits?.close ?? 4;
  const limitsKey = `${device.id}:${openLimit}:${closeLimit}`;
  const [limitDraft, setLimitDraft] = useState({ key: limitsKey, open: String(openLimit), close: String(closeLimit) });
  const limitOpen = limitDraft.key === limitsKey ? limitDraft.open : String(openLimit);
  const limitClose = limitDraft.key === limitsKey ? limitDraft.close : String(closeLimit);
  return (
    <section className="detail-page">
      <div className="detail-header">
        <h1>{label}</h1>
        <span className={"status " + (device.online ? "" : "offline")}>
          {device.online ? "SIMULATED ONLINE" : "SIMULATED OFFLINE"}
        </span>
      </div>
      <div className="detail-grid">
        <article className="detail-card">
          <h2>Information</h2>
          <dl>
            <div>
              <dt>Serial ID</dt>
              <dd>{device.hardwareId}</dd>
            </div>
            <div>
              <dt>SIM identifier</dt>
              <dd>{device.sim}</dd>
            </div>
            <div>
              <dt>Configured connection state</dt>
              <dd>{device.online ? "SIMULATED ONLINE" : "SIMULATED OFFLINE"}</dd>
            </div>
            <div>
              <dt>Hardware communication</dt>
              <dd>Not connected</dd>
            </div>
            <div><dt>Signal strength</dt><dd>Unavailable · No live telemetry</dd></div>
            <div><dt>Firmware</dt><dd>{device.firmware || "v2.4.1"}</dd></div>
          </dl>
        </article>
        <article className="detail-card valve-card">
          <div className="scada-card-heading">
            <div>
              <h2>Industrial Valve Control</h2>
            </div>
            <span className={"scada-state " + (device.open ? "open" : "closed")}>
              {device.open ? "SIMULATED OPEN" : "SIMULATED CLOSED"}
            </span>
          </div>
          <div className={"pipeline-assembly " + (device.open ? "is-open" : "is-closed")}>
            <div className="pipeline-label pipeline-in">INLET</div>
            <div className="pipe pipe-left" />
            <div className="valve-body">
              <div className="valve-neck" />
              <div className="valve-wheel">
                <span />
              </div>
              <div className="valve-bonnet" />
            </div>
            <div className="pipe pipe-right" />
            <div className="water-flow-track" aria-hidden="true">
              <div className="water-flow-stream" />
              <span className="water-flow-bubble bubble-one" />
              <span className="water-flow-bubble bubble-two" />
              <span className="water-flow-bubble bubble-three" />
            </div>
            <div className="pipeline-label pipeline-out">OUTLET</div>
          </div>
          <div className="valve-daily-usage">
            <div><span>Opens left: {Math.max(0, openLimit - (usage.openCount || 0))}/{openLimit}, Closes left: {Math.max(0, closeLimit - (usage.closeCount || 0))}/{closeLimit} (simulated)</span></div>
            {isAdmin && <form className="valve-limit-editor" onSubmit={(event) => { event.preventDefault(); onUpdateLimits({ open: Number(limitOpen), close: Number(limitClose) }); }}>
              <label>Daily open limit<input type="number" min="0" max="1000" step="1" value={limitOpen} onChange={(event) => setLimitDraft({ key: limitsKey, open: event.target.value, close: limitClose })} required /></label>
              <label>Daily close limit<input type="number" min="0" max="1000" step="1" value={limitClose} onChange={(event) => setLimitDraft({ key: limitsKey, open: limitOpen, close: event.target.value })} required /></label>
              <button type="submit">Update Limits</button>
            </form>}
          </div>
          {busy && <div className="valve-processing">Processing command...</div>}
          <div className="control-buttons">
            <button
              className="command-btn open-command"
              disabled={!device.online || busy || device.open || (usage.openCount || 0) >= openLimit}
              onClick={() => onCommand("open")}
            >
              + <span>OPEN VALVE</span>
            </button>
            <button
              className="command-btn close-command"
              disabled={!device.online || busy || !device.open || (usage.closeCount || 0) >= closeLimit}
              onClick={() => onCommand("close")}
            >
              × <span>CLOSE VALVE</span>
            </button>
          </div>
        </article>
      </div>
      <Controller device={device} label={label} onExecute={onControllerCommand} onRemoveAlarm={onRemoveAlarm} onNightModeToggle={onNightModeToggle} onNotify={onNotify} nightModeSaving={nightModeSaving} isAdmin={isAdmin} role={role} activeTab={controllerTab} onTabChange={onControllerTabChange} />
      <article className="detail-card command-response">
        <div className="response-heading">
          <h2>Command Simulation Result</h2>
          {result && <span className="response-tag">Software only · No hardware contact</span>}
        </div>
        <div className="response-grid">
          {[
            ["↻", "Command Validation", result?.processing || "Not started"],
            ["SMS", "SMS Transport", result?.outgoingSms || "Not connected"],
            ["✓", "Physical Controller Acknowledgement", result?.acknowledgement || "Not available · No hardware connection"],
          ].map(([ic, t, val]) => (
            <div className={"response-indicator " + (result ? "" : "neutral")} key={t}>
              <span className="response-icon">{ic}</span>
              <div>
                <small>{t}</small>
                <b>{val}</b>
                {t === "Command Transport" && (
                  <span className="response-detail">
                    Software simulation output: {result?.incomingSms || "No simulation result"}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </article>
      <article className="detail-card activity-card">
        <div className="response-heading">
          <h2>Command History · Simulation Only</h2>
        </div>
        <div className="iot-message-list">
          {(device.activity || []).length ? (
            <>
              {(showAllActivity ? device.activity : device.activity.slice(0, 3)).map((entry) => (
                <div className="iot-message-row" key={entry.id}>
                  <span className={entry.direction === "INCOMING" ? "incoming" : "outgoing"}>{entry.direction}</span>
                  <code>{entry.command}</code><small>{entry.time}</small><span className={"command-status-badge " + getCommandStatusClass({ status: entry.status })}>{entry.status}</span><small>{entry.reply || "No reply yet."}</small>
                </div>
              ))}
              {device.activity.length > 3 && (
                <button type="button" className="activity-view-more" onClick={() => setShowAllActivity((value) => !value)}>
                  {showAllActivity ? "View less" : "View more (" + (device.activity.length - 3) + " more)"}
                </button>
              )}
            </>
          ) : <p className="activity-empty">No command history yet.</p>}
        </div>
      </article>
    </section>
  );
}
