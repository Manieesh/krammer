import { useEffect, useMemo, useRef, useState } from "react";
import "../styles/IoTDashboard.css";
import { apiRequest } from "../api.js";

const formatDeviceDate = (value) => value ? new Date(value).toLocaleString() : "Not yet communicated";
const getLocalDateKey = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return values.year + "-" + values.month + "-" + values.day;
};
const mapApiDevice = (device) => ({
  ...device,
  id: device._id || device.id,
  lastCommunication: formatDeviceDate(device.lastCommunication),
  activity: device.activity || [],
});



const tabs = [
  ["configuration", "⚙", "Configuration"],
  ["alarm", "◷", "Alarm Management"],
  ["controller", "⌘", "Controller Actions"],
  ["firmware", "⇧", "Firmware Update"],
];
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function Input({ label, value, onChange, type = "text", ...props }) {
  return (
    <label>
      {label}
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} {...props} />
    </label>
  );
}
function Select({ label, value, onChange, options }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}
function DeviceForm({ device, onSave, onClose }) {
  const dialogRef = useRef(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const focusable = () =>
      Array.from(dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'));
    focusable()[0]?.focus();
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
    dialog.addEventListener("keydown", handleKeyDown);
    return () => dialog.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);
  const [deployments, setDeployments] = useState([]);
  const [deploymentLoading, setDeploymentLoading] = useState(false);
  useEffect(() => {
    if (tab !== "firmware" || !isAdmin) return;
    let active = true;
    setDeploymentLoading(true);
    apiRequest("/devices/" + device.id + "/firmware-deployments")
      .then((data) => { if (active) setDeployments(data.deployments || []); })
      .catch((error) => { if (active) onNotify?.(error.message || "Unable to load firmware history.", "error"); })
      .finally(() => { if (active) setDeploymentLoading(false); });
    return () => { active = false; };
  }, [tab, isAdmin, device.id]);
  const [v, setV] = useState({
    name: device?.name || "",
    hardwareId: device?.hardwareId || "",
    sim: device?.sim || "",
    online: String(device?.online ?? false),
    open: String(device?.open ?? false),
  });
  const set = (k, x) => setV((s) => ({ ...s, [k]: x }));
  return (
    <div className="dialog-backdrop">
      <dialog ref={dialogRef} open aria-modal="true" aria-labelledby="device-dialog-title" tabIndex="-1" className="device-dialog react-dialog">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave({ ...v, online: v.online === "true", open: v.open === "true" });
          }}
        >
          <div className="dialog-heading">
            <div>
              <h2 id="device-dialog-title">{device ? "Edit Device" : "Add Device"}</h2>
              <p>Enter the device and SIM details.</p>
            </div>
            <button type="button" className="dialog-close" onClick={onClose}>
              ×
            </button>
          </div>
          <Input
            label="Device name"
            value={v.name}
            onChange={(x) => set("name", x)}
            required
            maxLength="40"
          />
          <Input
            label="Serial ID"
            value={v.hardwareId}
            onChange={(x) => set("hardwareId", x.replace(/[^A-Za-z0-9]/g, "").slice(0, 10).toUpperCase())}
            required
            maxLength="10"
            minLength="10"
            pattern="[A-Za-z0-9]{10}"
            title="Enter exactly 10 letters and numbers."
          />
          <Input
            label="SIM number"
            value={v.sim}
            onChange={(x) => set("sim", x.replace(/[^0-9+]/g, "").replace(/(?!^)\+/g, "").slice(0, 16))}
            required
            maxLength="16"
            pattern="\+?[1-9][0-9]{7,14}"
            title="Enter 8 to 15 digits, optionally starting with +."
            placeholder="Enter controller SIM number"
          />
          <Select
            label="Simulated connection status"
            value={v.online}
            onChange={(x) => set("online", x)}
            options={[
              ["false", "Offline"],
              ["true", "Online"],
            ]}
          />
          <Select
            label="Simulated valve status"
            value={v.open}
            onChange={(x) => set("open", x)}
            options={[
              ["false", "CLOSED"],
              ["true", "OPEN"],
            ]}
          />
          <div className="dialog-actions">
            <button type="button" className="dialog-cancel" onClick={onClose}>
              Cancel
            </button>
            <button className="add-device-btn">Save Device</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

function Controller({ device, label, onExecute, onNightModeToggle, onNotify, nightModeSaving, isAdmin }) {
  const [tab, setTab] = useState(isAdmin ? "configuration" : "operations"),
    [preview, setPreview] = useState(""),
    [notice, setNotice] = useState("Generate a command for this device to preview it here.");
  const [v, setV] = useState({
    serial: "",
    date: "",
    time: "",
    weekday: "0",
    alarm: "1",
    enabled: "1",
    valve: "1",
    alarmTime: "",
    weekdayEnabled: "0",
    alarmWeekday: "0",
    shutdown: "1",
    slot: "1",
    mobile: "",
    firmwareUrl: "",
    firmwareVersion: "",
    firmwareSha256: "",
    firmwareNotes: "",
  });
  const set = (k, x) => setV((s) => ({ ...s, [k]: x })),
    inp = (l, k, t = "text", p = {}) => (
      <Input label={l} value={v[k]} onChange={(x) => set(k, x)} type={t} {...p} />
    ),
    sel = (l, k, o) => <Select label={l} value={v[k]} onChange={(x) => set(k, x)} options={o} />;
  const dayOpts = days.map((d, i) => [String(i), d]);
  async function run(feature, e) {
    e.preventDefault();
    const reject = (message) => {
      setPreview("");
      setNotice("Not generated · " + message);
      onNotify?.(message, "error");
    };
    if (feature === "serial" && !/^[A-Za-z0-9]{10}$/.test(v.serial.trim())) {
      reject("Serial number must contain exactly 10 letters and numbers.");
      return;
    }
    const dateParts = v.date.split("-").map(Number);
    const dateIsValid =
      /^\d{4}-\d{2}-\d{2}$/.test(v.date) &&
      dateParts[0] >= 1 &&
      (() => {
        const parsedDate = new Date(Date.UTC(dateParts[0], dateParts[1] - 1, dateParts[2]));
        return (
          parsedDate.getUTCFullYear() === dateParts[0] &&
          parsedDate.getUTCMonth() === dateParts[1] - 1 &&
          parsedDate.getUTCDate() === dateParts[2]
        );
      })();
    if (feature === "time" && (!dateIsValid || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time))) {
      reject("Enter a real calendar date and valid time before generating the clock command.");
      return;
    }
    if (feature === "alarm" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.alarmTime)) {
      reject("Enter a valid alarm time before generating the command.");
      return;
    }
    if (feature === "fota") {
      let firmware;
      try {
        firmware = new URL(v.firmwareUrl);
      } catch {
        reject("Enter a valid HTTPS firmware URL.");
        return;
      }
      if (firmware.protocol !== "https:" || firmware.username || firmware.password) {
        reject("Firmware URL must use HTTPS and must not contain embedded credentials.");
        return;
      }
      if (!v.firmwareVersion.trim()) {
        reject("Enter the firmware version.");
        return;
      }
      if (!/^[a-fA-F0-9]{64}$/.test(v.firmwareSha256.trim())) {
        reject("Enter the 64-character SHA-256 checksum for the firmware file.");
        return;
      }
    }
    let c = "";
    if (feature === "serial") c = "*SL," + v.serial.trim() + ",$";
    if (feature === "time") {
      let d = v.date.split("-"),
        t = v.time.split(":");
      c =
        "*SETTIME," +
        t[0] +
        "," +
        t[1] +
        "," +
        (t[2] || "00") +
        "," +
        d[2] +
        "," +
        d[1] +
        "," +
        d[0] +
        "," +
        v.weekday +
        ",$";
    }
    if (feature === "alarm") {
      let t = v.alarmTime.split(":");
      c =
        "*SETALARM," +
        v.alarm +
        "," +
        v.enabled +
        "," +
        v.valve +
        "," +
        t[0] +
        "," +
        t[1] +
        "," +
        v.weekdayEnabled +
        "," +
        v.alarmWeekday +
        ",$";
    }
    if (feature === "shutdown") c = "*SHUTDOWN," + v.shutdown + ",$";
    if (feature === "clear") c = "*CLEARMSG$";
    if (feature === "add") c = "*ADDCTRL," + v.slot + "," + v.mobile + ",$";
    if (feature === "delete") c = "*DELCTRL," + v.slot + ",$";
    if (feature === "alarminfo") c = "*ALARMINFO$";
    if (feature === "info") c = "*CTRLINFO$";
    if (feature === "fota") c = "FOTA deployment plan";
    setPreview("Command payload is generated and validated by the backend.");
    setNotice("Submitting for backend validation. No SMS is sent in simulation mode.");
    await onExecute?.(c, feature, { ...v });
  }
  function card(n, title, desc, feature, fields) {
    const names = {
      serial: "Set Serial Number",
      time: "Update Clock",
      alarm: "Save Alarm",
      shutdown: "Apply Setting",
      clear: "Clear Messages",
      add: "Add Number",
      delete: "Remove Number",
      alarminfo: "Request Alarm Details",
      info: "Request Controller Details",
      fota: "Prepare Firmware Update",
    };
    return (
      <article className="feature-card" key={feature}>
        <div className="feature-title">
          <span>{n}</span>
          <h3>{title}</h3>
        </div>
        <p>{desc}</p>
        <form onSubmit={(e) => run(feature, e)}>
          {fields}
          <button className="feature-submit">{names[feature]}</button>
        </form>
      </article>
    );
  }
  return (
    <section className="controller-management">
      <div className="management-heading">
        <div>
          <h2>Controller Management</h2>
          <p>Monitor controller information and manage its configuration.</p>
        </div>
        <span className="management-device">{label}</span>
      </div>
      {isAdmin && <nav className="controller-tabs" aria-label="Controller function categories">
        {tabs.map(([id, ic, t]) => (
          <button
            type="button"
            key={id}
            className={"controller-tab " + (tab === id ? "active" : "")}
            onClick={() => setTab(id)}
          >
            {ic} <span>{t}</span>
          </button>
        ))}
      </nav>}
      {tab === "configuration" && isAdmin && (
        <section className="controller-panel">
          <div className="panel-heading">
            <h3>Configuration</h3>
            <p>Set the controller identity and internal clock.</p>
          </div>
          <div className="feature-grid">
            {card(
              "01",
              "Set Serial Number",
              "Assign the controller serial number.",
              "serial",
              inp("Serial number", "serial", "text", {
                required: true,
                maxLength: 10,
                placeholder: "e.g. PMV00004",
              })
            )}
            {card(
              "02",
              "Set Date & Time",
              "Configure the controller real-time clock.",
              "time",
              <>
                {inp("Date", "date", "date", { required: true })}
                {inp("Time", "time", "time", { required: true })}
                {sel("Weekday", "weekday", dayOpts)}
              </>
            )}
          </div>
        </section>
      )}
      {(tab === "alarm" || tab === "operations") && (
        <section className="controller-panel">
          <div className="panel-heading">
            <h3>Alarm Management</h3>
            <p>Configure scheduled alarms or review their settings.</p>
          </div>
          <div className="feature-grid">
            {!isAdmin && (
              <div className="feature-column">
                {card(
                  "04",
                  "Shutdown Controller",
                  "Enable or disable shutdown mode.",
                  "shutdown",
                  sel("Shutdown mode", "shutdown", [
                    ["1", "Enable shutdown"],
                    ["0", "Disable shutdown"],
                  ])
                )}
                {card(
                  "08",
                  "Get Alarm Information",
                  "Request configured alarm details.",
                  "alarminfo",
                  <p className="feature-note">
                    The controller response will be displayed after backend integration.
                  </p>
                )}
              </div>
            )}
            {card(
              "03",
              "Alarm Configuration",
              isAdmin ? "Administrator access: configure Alarm 1 to Alarm 4." : "User access: configure Alarm 1 or Alarm 2 only.",
              "alarm",
              <>
                {sel("Alarm number", "alarm", Array.from({ length: isAdmin ? 4 : 2 }, (_, i) => [String(i + 1), "Alarm " + (i + 1)]))}
                {sel("Alarm status", "enabled", [["1", "Enable"], ["0", "Disable"]])}
                {sel("Valve state", "valve", [["1", "OPEN"], ["0", "CLOSE"]])}
                {inp("Alarm time", "alarmTime", "time", { required: true })}
                {sel("Weekday schedule", "weekdayEnabled", [["0", "Disabled"], ["1", "Enabled"]])}
                {sel("Weekday", "alarmWeekday", dayOpts)}
              </>
            )}
            {isAdmin && card(
              "08",
              "Get Alarm Information",
              "Request configured alarm details.",
              "alarminfo",
              <p className="feature-note">
                The controller response will be displayed after backend integration.
              </p>
            )}
          </div>
        </section>
      )}
      {tab === "controller" && isAdmin && (
        <section className="controller-panel">
          <div className="panel-heading">
            <h3>Controller Actions</h3>
            <p>Manage controller operation and authorised mobile users.</p>
          </div>
          <div className="night-mode-card">
            <div className="night-mode-copy">
              <div className="night-mode-title-row">
                <span className="night-mode-icon" aria-hidden="true">☾</span>
                <div>
                  <h4>Night Mode</h4>
                  <p>Scheduled window: 10:00 PM – 4:00 AM (IST).</p>
                </div>
              </div>
              <p className="night-mode-description">Night Mode is enabled by default for every new device. Admins can override this setting per device.</p>
              <small>Controller message reception is not connected in this software version.</small>
            </div>
            <div className="night-mode-control">
              <span className={"night-mode-status " + (device.nightModeEnabled !== false ? "enabled" : "disabled")}>
                {device.nightModeEnabled !== false ? "ENABLED" : "DISABLED"}
              </span>
              <button type="button" className={"night-mode-toggle " + (device.nightModeEnabled !== false ? "is-enabled" : "")}
                role="switch" aria-checked={device.nightModeEnabled !== false} disabled={nightModeSaving}
                onClick={() => onNightModeToggle(device.nightModeEnabled === false)}>
                {nightModeSaving ? "Saving..." : device.nightModeEnabled !== false ? "Disable" : "Enable"}
              </button>
            </div>
          </div>
          <div className="feature-grid">
            {card(
              "04",
              "Shutdown Controller",
              "Enable or disable shutdown mode.",
              "shutdown",
              sel("Shutdown mode", "shutdown", [
                ["1", "Enable shutdown"],
                ["0", "Disable shutdown"],
              ])
            )}
            {card(
              "05",
              "Clear All Messages",
              "Clear SMS messages stored by the controller.",
              "clear",
              <label className="confirm-line">
                <input type="checkbox" required /> I confirm clearing stored messages.
              </label>
            )}
            {card(
              "06",
              "Add Mobile Number",
              "Add an authorised controller mobile number.",
              "add",
              <>
                {sel("User slot", "slot", [
                  ["1", "User 1"],
                  ["2", "User 2"],
                  ["3", "User 3"],
                  ["4", "User 4"],
                  ["5", "User 5"],
                ])}
                {inp("Mobile number", "mobile", "tel", {
                  required: true,
                  inputMode: "numeric",
                  pattern: "[0-9]{10}",
                  maxLength: 10,
                  placeholder: "10-digit number",
                })}
              </>
            )}
            {card(
              "07",
              "Delete Mobile Number",
              "Remove a registered controller user.",
              "delete",
              <>
                {sel("User slot", "slot", [
                  ["1", "User 1"],
                  ["2", "User 2"],
                  ["3", "User 3"],
                  ["4", "User 4"],
                  ["5", "User 5"],
                ])}
                <label className="confirm-line">
                  <input type="checkbox" required /> I confirm deleting this user.
                </label>
              </>
            )}
            {card(
              "09",
              "Get Controller Information",
              "Retrieve serial number and registered mobile numbers.",
              "info",
              <p className="feature-note">
                The controller response will be displayed after backend integration.
              </p>
            )}
          </div>
        </section>
      )}
      {tab === "firmware" && isAdmin && (
        <section className="controller-panel">
          <div className="panel-heading">
            <h3>Firmware Update</h3>
            <p>Prepare a firmware-over-the-air update request.</p>
          </div>
          <div className="feature-grid">
            {card(
              "10",
              "FOTA Firmware Update",
              "Prepare a firmware update request.",
              "fota",
              <>
                {inp("Firmware version", "firmwareVersion", "text", { required: true, maxLength: 40, placeholder: "e.g. 2.5.0" })}
                {inp("Firmware HTTPS download URL", "firmwareUrl", "url", { required: true, placeholder: "https://your-host/firmware.bin" })}
                {inp("SHA-256 checksum", "firmwareSha256", "text", { required: true, minLength: 64, maxLength: 64, pattern: "[A-Fa-f0-9]{64}", placeholder: "64 hexadecimal characters" })}
                <label>Notes<textarea value={v.firmwareNotes} maxLength={500} onChange={(event) => set("firmwareNotes", event.target.value)} placeholder="Optional release notes" /></label>
                <label className="confirm-line">
                  <input type="checkbox" required /> I confirm saving this firmware deployment plan. No firmware will be sent.
                </label>
              </>
            )}
          </div>
          <div className="firmware-deployment-history">
            <h3>Deployment Plans</h3>
            {deploymentLoading ? <p>Loading deployment history...</p> : deployments.length ? deployments.map((item) => (
              <article className="feature-card" key={item._id}>
                <strong>Version {item.firmwareVersion}</strong>
                <p>Status: Pending hardware integration</p>
                <p>SHA-256: <code>{item.sha256}</code></p>
                <p>Saved: {new Date(item.createdAt).toLocaleString()}</p>
              </article>
            )) : <p>No firmware deployment plans saved for this controller.</p>}
          </div>
        </section>
      )}
      <div className="sms-preview">
        <h3>Controller Command Preview</h3>
        <p>{notice}</p>
        <code className="sms-command-output">{preview || "No command generated"}</code>
        <p className="sms-safety-note">
          Preview only. Hardware communication is not connected; no command has been sent.
        </p>
      </div>
    </section>
  );
}

function Details({ device, label, onBack, onCommand, onControllerCommand, onUpdateLimits, onNightModeToggle, onNotify, nightModeSaving, busy, result, isAdmin }) {
  const [showAllActivity, setShowAllActivity] = useState(false);
  const today = getLocalDateKey();
  const usage = device.valveUsage?.date === today ? device.valveUsage : { openCount: 0, closeCount: 0 };
  const openLimit = device.valveLimits?.open ?? 4;
  const closeLimit = device.valveLimits?.close ?? 4;
  const [limitOpen, setLimitOpen] = useState(String(openLimit));
  const [limitClose, setLimitClose] = useState(String(closeLimit));
  useEffect(() => { setLimitOpen(String(openLimit)); setLimitClose(String(closeLimit)); }, [openLimit, closeLimit]);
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
              <p>Valve V{String(device.id).padStart(2, "0")}</p>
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
            <div><strong>Configured daily command limits · Simulation only</strong><span>These are configured limits, not verified physical valve usage.</span><span>Live hardware usage tracking is not connected.</span><span>Opening allowance: {Math.max(0, openLimit - (usage.openCount || 0))} / {openLimit}</span><span>Closing allowance: {Math.max(0, closeLimit - (usage.closeCount || 0))} / {closeLimit}</span></div>
            {isAdmin && <form className="valve-limit-editor" onSubmit={(event) => { event.preventDefault(); onUpdateLimits({ open: Number(limitOpen), close: Number(limitClose) }); }}>
              <label>Daily open limit<input type="number" min="0" max="1000" step="1" value={limitOpen} onChange={(event) => setLimitOpen(event.target.value)} required /></label>
              <label>Daily close limit<input type="number" min="0" max="1000" step="1" value={limitClose} onChange={(event) => setLimitClose(event.target.value)} required /></label>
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
              ＋ <span>OPEN VALVE</span>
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
      <Controller device={device} label={label} onExecute={onControllerCommand} onNightModeToggle={onNightModeToggle} onNotify={onNotify} nightModeSaving={nightModeSaving} isAdmin={isAdmin} />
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
                  <code>{entry.command}</code><small>{entry.time}</small><b>{entry.status}</b>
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

export default function IoTDashboard({ user, onLogout }) {
  const initialDeviceId = (() => {
    const match = window.location.pathname.match(/^\/dashboard\/devices\/([^/]+)$/);
    return match ? decodeURIComponent(match[1]) : null;
  })();
  const [devices, setDevices] = useState([]),
    [page, setPage] = useState(initialDeviceId ? "device" : "dashboard"),
    [deviceReturnPage, setDeviceReturnPage] = useState("dashboard"),
    [selectedId, setSelectedId] = useState(initialDeviceId),
    [filter, setFilter] = useState("all"),
    [search, setSearch] = useState(""),
    [manageSearch, setManageSearch] = useState(""),
    [editing, setEditing] = useState(null),
    [busy, setBusy] = useState(false),
    [nightModeSaving, setNightModeSaving] = useState(false),
    [result, setResult] = useState(null),
    [accountOpen, setAccountOpen] = useState(false),
    [gatewayOpen, setGatewayOpen] = useState(false),
    [gatewayLoading, setGatewayLoading] = useState(false),
    [gatewaySaving, setGatewaySaving] = useState(false),
    [gatewayConfigured, setGatewayConfigured] = useState(false),
    [gatewayApiKey, setGatewayApiKey] = useState(""),
    [gatewayApiSecret, setGatewayApiSecret] = useState(""),
    [gatewaySenderId, setGatewaySenderId] = useState(""),
    [gatewayEndpoint, setGatewayEndpoint] = useState(""),
    [gatewayMessage, setGatewayMessage] = useState(""),
    [adminPinConfigured, setAdminPinConfigured] = useState(Boolean(user?.adminPinConfigured)),
    [adminAccessExpiresAt, setAdminAccessExpiresAt] = useState(0),
    [adminPinModalOpen, setAdminPinModalOpen] = useState(false),
    [adminPin, setAdminPin] = useState(""),
    [currentPassword, setCurrentPassword] = useState(""),
    [adminPinError, setAdminPinError] = useState(""),
    [adminPinBusy, setAdminPinBusy] = useState(false),
    [userSwitchConfirmOpen, setUserSwitchConfirmOpen] = useState(false),
    [userSwitchBusy, setUserSwitchBusy] = useState(false),
    [userSwitchError, setUserSwitchError] = useState(""),
    [changePinOpen, setChangePinOpen] = useState(false),
    [changePinCurrent, setChangePinCurrent] = useState(""),
    [changePinNew, setChangePinNew] = useState(""),
    [changePinConfirm, setChangePinConfirm] = useState(""),
    [changePinError, setChangePinError] = useState(""),
    [changePinBusy, setChangePinBusy] = useState(false),
    [operationConfirmation, setOperationConfirmation] = useState(null),
    [siteNotification, setSiteNotification] = useState(null);
  const confirmationResolverRef = useRef(null);

  async function openGatewaySettings() {
    setAccountOpen(false);
    setGatewayOpen(true);
    setGatewayLoading(true);
    setGatewayMessage("");
    try {
      const data = await apiRequest("/auth/sms-gateway");
      setGatewayConfigured(Boolean(data.configured));
      setGatewayApiKey("");
      setGatewayApiSecret("");
      setGatewaySenderId(data.credentials?.senderId || "");
      setGatewayEndpoint(data.credentials?.endpoint || "");
    } catch (error) {
      setGatewayMessage(error.message || "Unable to load SMS gateway settings.");
    } finally {
      setGatewayLoading(false);
    }
  }

  async function saveGatewaySettings(event) {
    event.preventDefault();
    if (gatewaySaving) return;
    setGatewaySaving(true);
    setGatewayMessage("");
    try {
      await apiRequest("/auth/sms-gateway", {
        method: "PUT",
        body: JSON.stringify({
          apiKey: gatewayApiKey,
          apiSecret: gatewayApiSecret,
          senderId: gatewaySenderId,
          endpoint: gatewayEndpoint,
        }),
      });
      setGatewayConfigured(true);
      setGatewayApiKey("");
      setGatewayApiSecret("");
      setGatewayMessage("Airtel IQ API key saved securely. It will remain linked to your account until you change it.");
      setGatewayOpen(false);
      notify("Organisation Airtel IQ API key saved.");
    } catch (error) {
      setGatewayMessage(error.message || "Unable to save Airtel IQ credentials.");
    } finally {
      setGatewaySaving(false);
    }
  }

  // Require each new customer account to register its own Airtel IQ API key before using the dashboard.
  useEffect(() => {
    let active = true;
    setGatewayLoading(true);
    apiRequest("/auth/sms-gateway")
      .then((data) => {
        if (!active) return;
        const configured = Boolean(data.configured);
        setGatewayConfigured(configured);
        if (!configured) {
          setGatewayOpen(true);
          setGatewayMessage("Add your organisation Airtel IQ API key to continue.");
        }
      })
      .catch((error) => {
        if (!active) return;
        setGatewayOpen(true);
        setGatewayMessage(error.message || "Unable to check Airtel IQ settings. Please retry.");
      })
      .finally(() => { if (active) setGatewayLoading(false); });
    return () => { active = false; };
  }, []);
  function notify(message, type = "success") {
    setSiteNotification({ id: Date.now(), message, type });
  }

  useEffect(() => {
    if (!siteNotification) return undefined;
    const timer = window.setTimeout(() => setSiteNotification(null), 3000);
    return () => window.clearTimeout(timer);
  }, [siteNotification]);


  function confirmOperation(title, message, confirmLabel = "OK") {
    return new Promise((resolve) => {
      confirmationResolverRef.current = resolve;
      setOperationConfirmation({ title, message, confirmLabel });
    });
  }

  function finishOperationConfirmation(accepted) {
    const resolve = confirmationResolverRef.current;
    confirmationResolverRef.current = null;
    setOperationConfirmation(null);
    resolve?.(accepted);
  }

  // Always start in User mode after a page reload and revoke any
  // administrator unlock that was stored in the server-side session.
  useEffect(() => {
    let active = true;
    apiRequest("/auth/admin-pin/lock", { method: "POST" })
      .catch(() => {
        // Local state remains locked if the server request fails.
      })
      .finally(() => {
        if (active) setAdminAccessExpiresAt(0);
      });
    return () => {
      active = false;
    };
  }, []);

  // Keep the visible mode synchronized with the server-side 10-minute PIN window.
  useEffect(() => {
    if (!adminAccessExpiresAt) return undefined;
    const remaining = adminAccessExpiresAt - Date.now();
    if (remaining <= 0) {
      setAdminAccessExpiresAt(0);
      setPage("dashboard");
      setSelectedId(null);
      setAdminPinModalOpen(false);
      setChangePinOpen(false);
      apiRequest("/auth/admin-pin/lock", { method: "POST" }).catch(() => {});
      notify("Administrator access expired. Switched to User mode.");
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setAdminAccessExpiresAt(0);
      setPage("dashboard");
      setSelectedId(null);
      setAdminPinModalOpen(false);
      setChangePinOpen(false);
      apiRequest("/auth/admin-pin/lock", { method: "POST" }).catch(() => {});
      notify("Administrator access expired. Switched to User mode.");
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [adminAccessExpiresAt]);

  const hasAdminAccess = adminAccessExpiresAt > Date.now();

  function requestAdminAccess() {
    if (hasAdminAccess) {
      setPage("admin");
      setSelectedId(null);
      notify("Switched to Admin mode.");
      return;
    }
    setAdminPin("");
    setCurrentPassword("");
    setAdminPinError("");
    setAdminPinModalOpen(true);
  }

  async function submitAdminPin(event) {
    event.preventDefault();
    if (adminPinBusy) return;
    setAdminPinBusy(true);
    setAdminPinError("");
    try {
      const endpoint = adminPinConfigured ? "/auth/admin-pin/verify" : "/auth/admin-pin/setup";
      const body = adminPinConfigured ? { pin: adminPin } : { pin: adminPin, currentPassword };
      await apiRequest(endpoint, { method: "POST", body: JSON.stringify(body) });
      if (!adminPinConfigured) setAdminPinConfigured(true);
      setAdminAccessExpiresAt(Date.now() + 10 * 60 * 1000);
      setAdminPinModalOpen(false);
      setPage("admin");
      setSelectedId(null);
      setAccountOpen(false);
      notify("Switched to Admin mode successfully.");
    } catch (error) {
      const message = error.message || "Unable to verify administrator PIN.";
      setAdminPinError(message);
      notify(message, "error");
    } finally {
      setAdminPinBusy(false);
    }
  }


  async function submitChangeAdminPin(event) {
    event.preventDefault();
    if (changePinBusy) return;
    setChangePinError("");
    if (changePinNew !== changePinConfirm) {
      const message = "The new PIN and confirmation do not match.";
      setChangePinError(message);
      notify(message, "error");
      return;
    }
    if (changePinNew === changePinCurrent) {
      const message = "Your new PIN must be different from your current PIN.";
      setChangePinError(message);
      notify(message, "error");
      return;
    }
    const accepted = await confirmOperation("Change Administrator PIN?", "Your current Admin PIN will be replaced with the new PIN. Continue?");
    if (!accepted) return;
    setChangePinBusy(true);
    try {
      await apiRequest("/auth/admin-pin/change", {
        method: "POST",
        body: JSON.stringify({ currentPin: changePinCurrent, newPin: changePinNew }),
      });
      setChangePinOpen(false);
      setChangePinCurrent("");
      setChangePinNew("");
      setChangePinConfirm("");
      setAdminAccessExpiresAt(0);
      setPage("dashboard");
      setSelectedId(null);
      notify("Admin PIN changed successfully. Please select Admin and verify your new PIN.");
    } catch (error) {
      const message = error.message || "Unable to change Admin PIN.";
      setChangePinError(message);
      notify(message, "error");
    } finally {
      setChangePinBusy(false);
    }
  }

  useEffect(() => {
    if (!accountOpen) return undefined;
    const closeAccountMenu = (event) => {
      if (event.type === "keydown" && event.key === "Escape") {
        setAccountOpen(false);
        return;
      }
      if (event.type === "pointerdown" && !event.target.closest(".iot-account-wrap")) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeAccountMenu);
    document.addEventListener("keydown", closeAccountMenu);
    return () => {
      document.removeEventListener("pointerdown", closeAccountMenu);
      document.removeEventListener("keydown", closeAccountMenu);
    };
  }, [accountOpen]);

  useEffect(() => {
    setAccountOpen(false);
  }, [page]);

  const editingTriggerRef = useRef(null);
  const openDeviceForm = (device, event) => {
    editingTriggerRef.current = event.currentTarget;
    setEditing(device);
  };
  useEffect(() => {
    if (editing === null && editingTriggerRef.current?.isConnected) {
      editingTriggerRef.current.focus();
      editingTriggerRef.current = null;
    }
  }, [editing]);


  const selected = devices.find((d) => d.id === selectedId),
    label = (d) => d.name || "Device " + String(d.id).slice(-6);
  useEffect(() => {
    let active = true;
    apiRequest("/devices")
      .then((data) => {
        if (!active) return;
        setDevices((data.devices || []).map(mapApiDevice));
      })
      .catch((error) => {
        if (active) setDeviceLoadError(error.message || "Unable to load devices from MongoDB.");
      });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    apiRequest("/devices/" + selectedId + "/commands?limit=50").then((data) => {
      if (!active) return;
      const activity = (data.commands || []).flatMap((entry) => {
        const time = formatDeviceDate(entry.createdAt);
        const rows = [{ id: entry._id + "-out", time, direction: "SIMULATION", command: entry.commandPayload, status: entry.status === "simulated_success" ? "Validated · Simulation only" : entry.status }];
        
        return rows;
      });
      setDevices((current) => current.map((device) => device.id === selectedId ? { ...device, activity } : device));
    }).catch((error) => { if (active) setDeviceLoadError(error.message || "Unable to load command history."); });
    return () => { active = false; };
  }, [selectedId]);
  const visible = useMemo(
    () =>
      devices.filter((d) => {
        const q = search.toLowerCase(),
          ok =
            filter === "online"
              ? d.online
              : filter === "offline"
                ? !d.online
                : filter === "open"
                  ? d.open
                  : filter === "closed"
                    ? !d.open
                    : true;
        return ok && (label(d) + " " + d.hardwareId + " " + d.sim).toLowerCase().includes(q);
      }),
    [devices, filter, search]
  );
  const managed = useMemo(
    () =>
      devices.filter((d) =>
        (label(d) + " " + d.hardwareId + " " + d.sim)
          .toLowerCase()
          .includes(manageSearch.toLowerCase())
      ),
    [devices, manageSearch]
  );
  async function saveDevice(v) {
    if (!v.name.trim() || !v.hardwareId.trim() || !v.sim.trim()) { notify("Please complete all device fields.", "error"); return; }
    const existing = Boolean(editing?._id || editing?.id);
    const accepted = await confirmOperation(existing ? "Save Device Changes?" : "Add New Device?", existing ? "Save the updated device details?" : "Add this device to your Krammer device inventory?");
    if (!accepted) return;
    try {
      const data = await apiRequest(existing ? "/devices/" + (editing._id || editing.id) : "/devices", {
        method: existing ? "PATCH" : "POST", body: JSON.stringify(v),
      });
      const saved = mapApiDevice(data.device);
      setDevices((current) => existing ? current.map((d) => d.id === saved.id ? saved : d) : [saved, ...current]);
      setEditing(null);
      notify(existing ? "Device details updated successfully." : "Device added successfully.");
    } catch (error) { notify(error.message || "Unable to save device.", "error"); }
  }
  useEffect(() => {
    const syncDeviceRoute = (event) => {
      const match = window.location.pathname.match(/^\/dashboard\/devices\/([^/]+)$/);
      if (match) {
        setSelectedId(decodeURIComponent(match[1]));
        setPage("device");
      } else if (window.location.pathname === "/dashboard") {
        setSelectedId(null);
        const returnPage = event.state?.krammerReturnPage === "admin" ? "admin" : "dashboard";
        setPage(returnPage);
        setDeviceReturnPage(returnPage);
      }
    };
    window.addEventListener("popstate", syncDeviceRoute);
    return () => window.removeEventListener("popstate", syncDeviceRoute);
  }, []);

  function openDevice(id) {
    const returnPage = page === "admin" || page === "manage" ? "admin" : "dashboard";
    setDeviceReturnPage(returnPage);
    window.history.replaceState({ ...(window.history.state || {}), krammerReturnPage: returnPage }, "", "/dashboard");
    window.history.pushState({ krammerDevice: true }, "", "/dashboard/devices/" + encodeURIComponent(id));
    setSelectedId(id);
    setResult(null);
    setBusy(false);
    setPage("device");
    scrollTo(0, 0);
  }
  async function updateValveLimits(limits) {
    if (!selected) return;
    const accepted = await confirmOperation("Update Valve Limits?", "Apply the new daily valve opening and closing limits for " + label(selected) + "?");
    if (!accepted) return;
    try {
      const data = await apiRequest("/devices/" + selected.id + "/valve-limits", {
        method: "PATCH",
        body: JSON.stringify(limits),
      });
      const saved = mapApiDevice(data.device);
      setDevices((current) => current.map((d) => d.id === saved.id ? saved : d));
      notify("Daily valve limits updated.");
    } catch (error) { notify(error.message || "Unable to update valve limits.", "error"); }
  }
  async function updateNightMode(enabled) {
    if (!selected) return;
    const message = enabled
      ? "Enable Night Mode for " + label(selected) + "?"
      : "Disable Night Mode for " + label(selected) + "? This may increase overnight battery consumption and reduce battery life.";
    const accepted = await confirmOperation(enabled ? "Enable Night Mode?" : "Disable Night Mode?", message);
    if (!accepted) return;
    setNightModeSaving(true);
    try {
      const data = await apiRequest("/devices/" + selected.id + "/night-mode", {
        method: "PATCH",
        body: JSON.stringify({ enabled }),
      });
      const saved = mapApiDevice(data.device);
      setDevices((current) => current.map((d) => d.id === saved.id ? saved : d));
      notify("Night Mode " + (enabled ? "enabled" : "disabled") + " successfully.");
    } catch (error) {
      notify(error.message || "Unable to update Night Mode.", "error");
    } finally {
      setNightModeSaving(false);
    }
  }

  async function sendCommand(action) {
    if (!selected || busy) return;
    const accepted = await confirmOperation(action === "open" ? "Open Valve?" : "Close Valve?", "Confirm " + (action === "open" ? "opening" : "closing") + " the valve on " + label(selected) + "?");
    if (!accepted) return;
    setBusy(true);
    try {
      const data = await apiRequest("/devices/" + selected.id + "/commands", {
        method: "POST",
        body: JSON.stringify({ commandType: action === "open" ? "VALVE_OPEN" : "VALVE_CLOSE", parameters: {} }),
      });
      const command = data.command.commandPayload;
      setResult({
        processing: "Validated · Simulation only",
        outgoingSms: "Not transmitted · simulation only",
        incomingSms: data.command.response,
        acknowledgement: "Not received · Hardware not contacted",
        command,
        timestamp: formatDeviceDate(data.command.createdAt),
      });
      const history = await apiRequest("/devices/" + selected.id + "/commands?limit=50");
      const activity = (history.commands || []).map((entry) => ({
        id: entry._id,
        time: formatDeviceDate(entry.createdAt),
        direction: "SIMULATION",
        command: entry.commandPayload,
        status: entry.status === "simulated_success" ? "Validated · Simulation only" : entry.status,
      }));
      setDevices((current) => current.map((d) => d.id === selected.id ? { ...d, activity } : d));
      notify(action === "open" ? "Valve OPEN command validated (simulation only)." : "Valve CLOSE command validated (simulation only).");
    } catch (error) {
      setResult({ processing: "Rejected", outgoingSms: "Not sent", incomingSms: error.message || "Command request failed.", acknowledgement: "Not received", command: "Not generated", timestamp: new Date().toLocaleString() });
      notify(error.message || "Valve command could not be processed.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function simulateControllerCommand(_previewCommand, feature, values = {}) {
    if (!selected) return;
    const customerFeatures = new Set(["alarminfo", "shutdown", "alarm"]);
    if (!customerFeatures.has(feature) && adminAccessExpiresAt <= Date.now()) {
      setAdminPin("");
      setCurrentPassword("");
      setAdminPinError("");
      setAdminPinModalOpen(true);
      return;
    }
    if (feature === "fota") {
      const accepted = await confirmOperation(
        "Save firmware deployment plan?",
        "This will save the version, HTTPS URL and checksum for " + label(selected) + ". It will not transfer firmware or update the physical controller."
      );
      if (!accepted) return;
      try {
        const data = await apiRequest("/devices/" + selected.id + "/firmware-deployments", {
          method: "POST",
          body: JSON.stringify({
            firmwareVersion: values.firmwareVersion,
            firmwareUrl: values.firmwareUrl,
            sha256: values.firmwareSha256,
            notes: values.firmwareNotes,
          }),
        });
        setResult({
          processing: "Deployment plan saved",
          outgoingSms: "Not sent · Hardware protocol not configured",
          incomingSms: data.message,
          acknowledgement: "Not applicable · No controller contact",
          command: "No FOTA command generated",
          timestamp: new Date().toLocaleString(),
        });
        notify(data.message || "Firmware deployment plan saved.");
        return;
      } catch (error) {
        notify(error.message || "Unable to save firmware deployment plan.", "error");
        setResult({
          processing: "Rejected",
          outgoingSms: "Not sent",
          incomingSms: error.message || "Firmware plan could not be saved.",
          acknowledgement: "Not received",
          command: "No FOTA command generated",
          timestamp: new Date().toLocaleString(),
        });
        return;
      }
    }
    const types = {
      serial: "SERIAL_UPDATE",
      time: "CLOCK_UPDATE",
      alarm: "ALARM_UPDATE",
      shutdown: "SHUTDOWN_UPDATE",
      clear: "CLEAR_MESSAGES",
      add: "ADD_AUTHORIZED_NUMBER",
      delete: "DELETE_AUTHORIZED_NUMBER",
      alarminfo: "ALARM_INFO",
      info: "CONTROLLER_INFO",
    };
    const commandType = types[feature];
    if (!commandType) {
      const message = "This controller function is unavailable until its protocol is verified.";
      setResult({ processing: "Unavailable", outgoingSms: "Not sent", incomingSms: message, acknowledgement: "Not received", command: "Not generated", timestamp: new Date().toLocaleString() });
      notify(message, "error");
      return;
    }
    const parameters = feature === "serial"
      ? { serialNumber: values.serial }
      : feature === "time"
        ? (() => {
            const [year, month, day] = values.date.split("-").map(Number);
            const [hour, minute] = values.time.split(":").map(Number);
            return { year, month, day, hour, minute, second: 0, weekday: Number(values.weekday) };
          })()
        : feature === "alarm"
          ? {
              alarmNumber: Number(values.alarm),
              enabled: values.enabled === "1",
              valveState: values.valve === "1" ? 1 : 0,
              hour: Number(values.alarmTime.split(":")[0]),
              minute: Number(values.alarmTime.split(":")[1]),
              weekdayEnabled: values.weekdayEnabled === "1" ? 1 : 0,
              weekday: Number(values.alarmWeekday),
            }
          : feature === "shutdown"
            ? { enabled: values.shutdown === "1" }
            : feature === "add"
            ? { mobileNumber: values.mobile, slot: Number(values.slot) }
            : feature === "delete"
              ? { slot: Number(values.slot) }
              : {};
    const featureLabels = {
      serial: "Update Serial Number", time: "Update Controller Clock", alarm: "Save Alarm Settings",
      shutdown: "Update Shutdown Setting", clear: "Clear Controller Messages",
      add: "Add Authorized Mobile Number", delete: "Delete Authorized Mobile Number",
      alarminfo: "Request Alarm Information", info: "Request Controller Information",
    };
    const extra = feature === "add"
      ? " This may overwrite the currently registered number in User " + values.slot + "."
      : feature === "delete"
        ? " This removes the authorized number assigned to User " + values.slot + "."
        : "";
    const accepted = await confirmOperation(featureLabels[feature] || "Confirm Controller Operation?", "Proceed with " + (featureLabels[feature] || "this controller operation").toLowerCase() + " for " + label(selected) + "?" + extra);
    if (!accepted) return;
    try {
      const data = await apiRequest("/devices/" + selected.id + "/commands", {
        method: "POST",
        body: JSON.stringify({ commandType, parameters }),
      });
      const command = data.command.commandPayload;
      setResult({
        processing: "Validated · Simulation only",
        outgoingSms: "Not transmitted · simulation only",
        incomingSms: data.command.response,
        acknowledgement: "Not received · Hardware not contacted",
        command,
        timestamp: formatDeviceDate(data.command.createdAt),
      });
      const history = await apiRequest("/devices/" + selected.id + "/commands?limit=50");
      const activity = (history.commands || []).map((entry) => ({
        id: entry._id,
        time: formatDeviceDate(entry.createdAt),
        direction: "OUTGOING",
        command: entry.commandPayload,
        status: entry.status === "simulated_success" ? "Validated · Simulation only" : entry.status,
      }));
      setDevices((current) => current.map((d) => d.id === selected.id ? { ...d, activity } : d));
      notify((featureLabels[feature] || "Controller operation") + " validated (simulation only).");
    } catch (error) {
      notify(error.message || "Controller operation could not be processed.", "error");
      setResult({
        processing: "Rejected",
        outgoingSms: "Not sent",
        incomingSms: error.message || "Command request failed.",
        acknowledgement: "Not received",
        command: "Not generated",
        timestamp: new Date().toLocaleString(),
      });
    }
  }

  async function remove(id) {
    const device = devices.find((item) => item.id === id);
    if (!device) return;
    const accepted = await confirmOperation("Delete Device?", "Delete " + label(device) + " from Krammer? Its command history will be retained.");
    if (!accepted) return;
    try {
      await apiRequest("/devices/" + id, { method: "DELETE" });
      setDevices((current) => current.filter((item) => item.id !== id));
      if (selectedId === id) { setSelectedId(null); setPage("dashboard"); }
      notify("Device deleted successfully.");
    } catch (error) { notify(error.message || "Unable to delete device.", "error"); }
  }

  return (
    <div className="iot-dashboard">
      {siteNotification && (
        <div className={`site-notification site-notification-${siteNotification.type}`} role="status" aria-live="polite">
          <span className="site-notification-icon" aria-hidden="true">{siteNotification.type === "error" ? "!" : "✓"}</span>
          <span className="site-notification-message">{siteNotification.message}</span>
        </div>
      )}
      <header className="krammer-role-header">
        <div className="iot-sidebar-brand">
          <img src="/krammer-k-logo.webp" alt="Krammer" />
          <div><strong>KRAMMER</strong><span>DEVICE MANAGEMENT</span></div>
        </div>
        <nav className="krammer-role-navigation" aria-label="Account mode">
          {page === "device" && (
            <button
              type="button"
              className="back-dashboard-nav"
              onClick={() => {
                if (window.history.state?.krammerDevice) {
                  window.history.back();
                } else {
                  window.history.pushState({}, "", "/dashboard");
                  setPage(deviceReturnPage);
                  setSelectedId(null);
                }
              }}
            >
              ← Back to Dashboard
            </button>
          )}
          {page === "manage" && (
            <button
              type="button"
              className="back-dashboard-nav"
              onClick={() => {
                setPage("admin");
                setAccountOpen(false);
              }}
            >
              ← Back to Admin Dashboard
            </button>
          )}
          <button type="button" className={page === "dashboard" || (page === "device" && deviceReturnPage === "dashboard") ? "active" : ""} onClick={() => {
            const isAdminMode = page === "admin" || page === "manage" || (page === "device" && deviceReturnPage === "admin");
            if (isAdminMode) {
              setUserSwitchError("");
              setUserSwitchConfirmOpen(true);
            }
          }}>User</button>
          <button type="button" className={page === "admin" || page === "manage" || (page === "device" && deviceReturnPage === "admin") ? "active" : ""} onClick={requestAdminAccess}>Admin</button>
        </nav>
      </header>
      {operationConfirmation && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) finishOperationConfirmation(false);
        }}>
          <dialog open aria-modal="true" aria-labelledby="operation-confirm-title" className="device-dialog react-dialog operation-confirm-dialog">
            <div className="operation-confirm-mark"><img src="/krammer-symbol.svg" alt="Krammer logo" /></div>
            <div className="operation-confirm-content">
              <span className="operation-confirm-eyebrow">KRAMMER CONFIRMATION</span>
              <h2 id="operation-confirm-title">{operationConfirmation.title}</h2>
              <p>{operationConfirmation.message}</p>
            </div>
            <div className="dialog-actions operation-confirm-actions">
              <button type="button" className="dialog-cancel" onClick={() => finishOperationConfirmation(false)}>Cancel</button>
              <button type="button" className="add-device-btn" onClick={() => finishOperationConfirmation(true)}>{operationConfirmation.confirmLabel}</button>
            </div>
          </dialog>
        </div>
      )}
      {userSwitchConfirmOpen && (
        <div className="dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !userSwitchBusy) setUserSwitchConfirmOpen(false);
        }}>
          <dialog open aria-modal="true" aria-labelledby="user-switch-title" className="device-dialog react-dialog">
            <div className="dialog-heading">
              <div>
                <h2 id="user-switch-title">Switch to User Mode?</h2>
                <p>Are you sure you want to leave Admin mode? Your administrator access will be locked, and you will need to enter your Admin PIN again to access it.</p>
              </div>
            </div>
            {userSwitchError && <p className="form-error" role="alert">{userSwitchError}</p>}
            <div className="dialog-actions">
              <button type="button" className="dialog-cancel" disabled={userSwitchBusy} onClick={() => setUserSwitchConfirmOpen(false)}>Cancel</button>
              <button type="button" className="add-device-btn" disabled={userSwitchBusy} onClick={async () => {
                if (userSwitchBusy) return;
                setUserSwitchBusy(true);
                setUserSwitchError("");
                try {
                  await apiRequest("/auth/admin-pin/lock", { method: "POST" });
                  setAdminAccessExpiresAt(0);
                  setPage("dashboard");
                  setSelectedId(null);
                  setUserSwitchConfirmOpen(false);
                  notify("Switched to User mode successfully.");
                } catch (error) {
                  const message = error.message || "Unable to lock Admin access. Please try again.";
                  setUserSwitchError(message);
                  notify(message, "error");
                } finally {
                  setUserSwitchBusy(false);
                }
              }}>{userSwitchBusy ? "Locking..." : "Yes, Switch to User"}</button>
            </div>
          </dialog>
        </div>
      )}
      <main>
        {page === "dashboard" && (
          <div id="dashboard">
            <header className="dashboard-header">
              <div className="dashboard-heading">
                <h1>Device Overview</h1>
                <p>Monitor simulated devices, telemetry and valve status across the fleet.</p>
              </div>
              <div className="dashboard-header-actions">
                
                <div className="dashboard-search">
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search device or SIM"
                  />
                </div>
                <div className="iot-account-wrap">
                  <button
                    type="button"
                    className="iot-account-trigger"
                    aria-expanded={accountOpen}
                    onClick={() => setAccountOpen((open) => !open)}
                  >
                    <span className="iot-account-avatar">{(user?.name || "U").trim().charAt(0).toUpperCase()}</span>
                    <span className="iot-account-trigger-text"><strong>{user?.name || "Account"}</strong><small>Account</small></span>
                    <span className="iot-account-chevron">⌄</span>
                  </button>
                  {accountOpen && (
                    <div className="iot-account-menu">
                      <div className="iot-account-details">
                        <strong>{user?.name || "Krammer user"}</strong>
                        <span>{user?.email || ""}</span>
                        <small>Signed in to Krammer</small>
                      </div>
                      <button type="button" onClick={async () => {
                        const accepted = await confirmOperation("Sign Out?", "Are you sure you want to sign out of Krammer?");
                        if (accepted) { notify("Signing out of Krammer."); onLogout(); }
                      }}>Sign out</button>
                    </div>
                  )}
                </div>
              </div>
            </header>
            <section className="content dashboard-content">
              <div className="summary">
                <article>
                  <small>Total Devices</small>
                  <b>{devices.length}</b>
                  <span>Registered units</span>
                </article>
                <article>
                  <small>Simulated Online</small>
                  <b>{devices.filter((d) => d.online).length}</b>
                  <span>Simulated online</span>
                </article>
                <article>
                  <small>Simulated Offline</small>
                  <b>{devices.filter((d) => !d.online).length}</b>
                  <span>Simulated offline</span>
                </article>
              </div>
              <div className="devices-toolbar">
                <div>
                  <h2>Connected Devices</h2>
                  <p>Select a simulated device to view telemetry, controller tools and command history.</p>
                </div>
                <div className="toolbar-actions">
                  <div className="device-filters">
                    {[
                      ["all", "All Devices"],
                      ["online", "Simulated Online"],
                      ["offline", "Simulated Offline"],
                      ["open", "Simulated Valve Open"],
                      ["closed", "Simulated Valve Closed"],
                    ].map(([k, t]) => (
                      <button
                        key={k}
                        className={"filter-btn " + (filter === k ? "active" : "")}
                        onClick={() => setFilter(k)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="devices">
                {visible.map((d) => (
                  <article
                    className="device"
                    key={d.id}
                    role="button"
                    tabIndex="0"
                    onClick={() => openDevice(d.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openDevice(d.id);
                      }
                    }}
                  >
                    <div className="device-top">
                      <div className="device-name">{label(d)}</div>
                      <span className={"status " + (d.online ? "" : "offline")}>
                        {d.online ? "Simulated online" : "Simulated offline"}
                      </span>
                    </div>
                    <div className="device-sim">
                      SIM <span>{d.sim}</span>
                    </div>
                    <div className="device-bottom">
                      <span className="valve-label">Simulated valve state</span>
                      <span className={"valve-state " + (d.open ? "" : "closed")}>
                        {d.open ? "SIMULATED OPEN" : "SIMULATED CLOSED"}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}
        {page === "admin" && (
          <div id="dashboard">
            <header className="dashboard-header">
              <div className="dashboard-heading">
                <h1>Device Overview</h1>
                <p>Monitor simulated devices, telemetry and valve status across the fleet.</p>
              </div>
              <div className="dashboard-header-actions">                <button type="button" className="admin-manage-devices-btn" onClick={() => { setPage("manage"); setAccountOpen(false); }}>Manage Devices</button>
                <div className="dashboard-search">
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search device or SIM"
                  />
                </div>
                <div className="iot-account-wrap">
                  <button
                    type="button"
                    className="iot-account-trigger"
                    aria-expanded={accountOpen}
                    onClick={() => setAccountOpen((open) => !open)}
                  >
                    <span className="iot-account-avatar">{(user?.name || "U").trim().charAt(0).toUpperCase()}</span>
                    <span className="iot-account-trigger-text"><strong>{user?.name || "Account"}</strong><small>Administrator</small></span>
                    <span className="iot-account-chevron">⌄</span>
                  </button>
                  {accountOpen && (
                    <div className="iot-account-menu">
                      <div className="iot-account-details">
                        <strong>{user?.name || "Krammer user"}</strong>
                        <span>{user?.email || ""}</span>
                        <small>Administrator access active</small>
                      </div>
                      <button type="button" onClick={() => { setAccountOpen(false); setChangePinError(""); setChangePinOpen(true); }}>Change Admin PIN</button>
                      <button type="button" onClick={async () => {
                        const accepted = await confirmOperation("Sign Out?", "Are you sure you want to sign out of Krammer?");
                        if (accepted) { notify("Signing out of Krammer."); onLogout(); }
                      }}>Sign out</button>
                    </div>
                  )}
                </div>
              </div>
            </header>
            <section className="content dashboard-content">
              <div className="summary">
                <article>
                  <small>Total Devices</small>
                  <b>{devices.length}</b>
                  <span>Registered units</span>
                </article>
                <article>
                  <small>Simulated Online</small>
                  <b>{devices.filter((d) => d.online).length}</b>
                  <span>Simulated online</span>
                </article>
                <article>
                  <small>Simulated Offline</small>
                  <b>{devices.filter((d) => !d.online).length}</b>
                  <span>Simulated offline</span>
                </article>
              </div>
              <div className="devices-toolbar">
                <div>
                  <h2>Connected Devices</h2>
                  <p>Select a simulated device to view telemetry, controller tools and command history.</p>
                </div>
                <div className="toolbar-actions">
                  <div className="device-filters">
                    {[
                      ["all", "All Devices"],
                      ["online", "Simulated Online"],
                      ["offline", "Simulated Offline"],
                      ["open", "Simulated Valve Open"],
                      ["closed", "Simulated Valve Closed"],
                    ].map(([k, t]) => (
                      <button
                        key={k}
                        className={"filter-btn " + (filter === k ? "active" : "")}
                        onClick={() => setFilter(k)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="devices">
                {visible.map((d) => (
                  <article
                    className="device"
                    key={d.id}
                    role="button"
                    tabIndex="0"
                    onClick={() => openDevice(d.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openDevice(d.id);
                      }
                    }}
                  >
                    <div className="device-top">
                      <div className="device-name">{label(d)}</div>
                      <span className={"status " + (d.online ? "" : "offline")}>
                        {d.online ? "Simulated online" : "Simulated offline"}
                      </span>
                    </div>
                    <div className="device-sim">
                      SIM <span>{d.sim}</span>
                    </div>
                    <div className="device-bottom">
                      <span className="valve-label">Simulated valve state</span>
                      <span className={"valve-state " + (d.open ? "" : "closed")}>
                        {d.open ? "SIMULATED OPEN" : "SIMULATED CLOSED"}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}
        {page === "manage" && (
          <section className="manage-devices-page">
            <header className="dashboard-header">
              <div className="dashboard-heading">
                <h1>Manage Devices</h1>
                <p>Add, edit, remove and review registered IoT devices.</p>
              </div>
              <div className="dashboard-header-actions">
                <button type="button" className="add-device-btn" onClick={(event) => openDeviceForm({}, event)}>
                  ＋ Add Device
                </button>
                <div className="iot-account-wrap">
                  <button
                    type="button"
                    className="iot-account-trigger"
                    aria-expanded={accountOpen}
                    aria-haspopup="true"
                    onClick={() => setAccountOpen((open) => !open)}
                  >
                    <span className="iot-account-avatar">{(user?.name || "U").trim().charAt(0).toUpperCase()}</span>
                    <span className="iot-account-trigger-text"><strong>{user?.name || "Account"}</strong><small>Account</small></span>
                    <span className="iot-account-chevron">⌄</span>
                  </button>
                  {accountOpen && (
                    <div className="iot-account-menu" role="menu">
                      <div className="iot-account-details">
                        <strong>{user?.name || "Krammer user"}</strong>
                        <span>{user?.email || ""}</span>
                        <small>Signed in to Krammer</small>
                      </div>
                      {hasAdminAccess && <button type="button" role="menuitem" onClick={() => { setAccountOpen(false); setChangePinError(""); setChangePinOpen(true); }}>Change Admin PIN</button>}
                      <button type="button" role="menuitem" onClick={openGatewaySettings}>SMS Gateway Settings</button>
                      <button type="button" role="menuitem" onClick={async () => {
                        const accepted = await confirmOperation("Sign Out?", "Are you sure you want to sign out of Krammer?");
                        if (accepted) { notify("Signing out of Krammer."); onLogout(); }
                      }}>Sign out</button>
                    </div>
                  )}
                </div>
              </div>
            </header>
            <section className="content dashboard-content">
              <div className="manage-table-card">
                <div className="manage-table-heading">
                  <div>
                    <h2>Device Inventory</h2>
                    <p>
                      {managed.length} of {devices.length} registered devices
                    </p>
                  </div>
                  <input
                    type="search"
                    value={manageSearch}
                    onChange={(e) => setManageSearch(e.target.value)}
                    placeholder="Search name, serial ID or SIM"
                  />
                </div>
                <div className="mobile-device-list" aria-label="Device inventory cards">
                  {managed.map((d) => (
                    <article
                      className="mobile-device-card"
                      key={d.id}
                      role="link"
                      tabIndex={0}
                      onClick={() => openDevice(d.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          openDevice(d.id);
                        }
                      }}
                    >
                      <div className="mobile-device-card-heading">
                        <strong>{label(d)}</strong>
                        <span className={"status " + (d.online ? "" : "offline")}>{d.online ? "Simulated online" : "Simulated offline"}</span>
                      </div>
                      <dl>
                        <div><dt>Serial ID</dt><dd>{d.hardwareId}</dd></div>
                        <div><dt>SIM Number</dt><dd>{d.sim}</dd></div>
                        <div><dt>Simulated valve</dt><dd className={d.open ? "mobile-valve-open" : "mobile-valve-closed"}>{d.open ? "SIMULATED OPEN" : "SIMULATED CLOSED"}</dd></div>
                      </dl>
                      <div className="mobile-device-actions">
                        <button type="button" className="table-action" onClick={(event) => { event.stopPropagation(); openDeviceForm(d, event); }}>Edit</button>
                        <button type="button" className="table-action danger" onClick={(event) => { event.stopPropagation(); remove(d.id); }}>Delete</button>
                        <button type="button" className="table-action" onClick={(event) => { event.stopPropagation(); openDevice(d.id); }}>View</button>
                      </div>
                    </article>
                  ))}
                  {!managed.length && <p className="mobile-device-empty">No devices match your search.</p>}
                </div>
                <div className="table-scroll">
                  <table className={`manage-table${managed.length ? "" : " is-empty"}`}>
                    <thead>
                      <tr>
                        <th>Device</th>
                        <th>Serial ID</th>
                        <th>SIM Number</th>
                        <th>Configured connection</th>
                        <th>Simulated valve</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {managed.map((d) => (
                        <tr
                          key={d.id}
                          tabIndex={0}
                          className="manage-device-row"
                          onClick={() => openDevice(d.id)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              openDevice(d.id);
                            }
                          }}
                        >
                          <td>
                            <strong>{label(d)}</strong>
                          </td>
                          <td>{d.hardwareId}</td>
                          <td>{d.sim}</td>
                          <td>
                            <span className={"status " + (d.online ? "" : "offline")}>
                              {d.online ? "Simulated online" : "Simulated offline"}
                            </span>
                          </td>
                          <td>
                            <span className={"valve-state " + (d.open ? "" : "closed")}>
                              {d.open ? "SIMULATED OPEN" : "SIMULATED CLOSED"}
                            </span>
                          </td>
                          <td>
                            <button className="table-action" onClick={(event) => { event.stopPropagation(); openDeviceForm(d, event); }}>
                              Edit
                            </button>
                            <button className="table-action danger" onClick={(event) => { event.stopPropagation(); remove(d.id); }}>
                              Delete
                            </button>
                            <button className="table-action" onClick={() => openDevice(d.id)}>
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                      {!managed.length && (
                        <tr>
                          <td colSpan="6" className="empty-row">
                            No devices match your search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </section>
        )}
        {page === "device" && selected && (
          <Details
            device={selected}
            label={label(selected)}
            onBack={() => {
              if (window.history.state?.krammerDevice) {
                window.history.back();
              } else {
                window.history.pushState({}, "", "/dashboard");
                setPage(deviceReturnPage);
                setSelectedId(null);
              }
            }}
            onCommand={sendCommand}
            onControllerCommand={simulateControllerCommand}
            onUpdateLimits={updateValveLimits}
            onNightModeToggle={updateNightMode}
            nightModeSaving={nightModeSaving}
            busy={busy}
            result={result}
            isAdmin={adminAccessExpiresAt > Date.now()}
            onNotify={notify}
          />
        )}
      </main>
      {editing !== null && (
        <DeviceForm
          device={editing.id ? editing : null}
          onSave={saveDevice}
          onClose={() => setEditing(null)}
        />
      )}
      {adminPinModalOpen && (
        <div className="admin-pin-overlay" role="presentation">
          <section className="admin-pin-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-pin-title">
            <button type="button" className="admin-pin-close" onClick={() => setAdminPinModalOpen(false)} aria-label="Close">×</button>
            <div className="admin-pin-mark"><img src="/krammer-symbol.svg" alt="Krammer logo" /></div>
            <h2 id="admin-pin-title">{adminPinConfigured ? "Administrator Verification" : "Set Administrator PIN"}</h2>
            <p>{adminPinConfigured ? "Enter your six-digit PIN to unlock administrator features for 10 minutes." : "Confirm your account password and create a six-digit PIN for administrator access."}</p>
            {!adminPinConfigured && (
              <label className="admin-pin-field">
                Account password
                <input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
              </label>
            )}
            <form onSubmit={submitAdminPin}>
              <label className="admin-pin-field">
                Six-digit PIN
                <input type="password" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={adminPin} onChange={(event) => setAdminPin(event.target.value.replace(/[^0-9]/g, ""))} required />
              </label>
              {adminPinError && <p className="admin-pin-error" role="alert">{adminPinError}</p>}
              <button type="submit" className="admin-pin-submit" disabled={adminPinBusy || adminPin.length !== 6 || (!adminPinConfigured && !currentPassword)}>
                {adminPinBusy ? "PLEASE WAIT..." : adminPinConfigured ? "VERIFY PIN" : "SAVE PIN & CONTINUE"}
              </button>
            </form>
            <small>Administrator access expires automatically after 10 minutes.</small>
          </section>
        </div>
      )}
 
      {gatewayOpen && (
        <div className="admin-pin-overlay" role="presentation">
          <section className="admin-pin-dialog gateway-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="gateway-settings-title">
            {gatewayConfigured && <button type="button" className="admin-pin-close" onClick={() => setGatewayOpen(false)} aria-label="Close">×</button>}
            <h2 id="gateway-settings-title">{gatewayConfigured ? "SMS Gateway Settings" : "Set Up Your SMS Gateway"}</h2>
            <p>{gatewayConfigured ? "Your API key is saved to your account and stays configured across sign-ins until you replace it here." : "Enter your Airtel IQ API key once. It stays linked to your account across sign-ins. You can replace it any time from Account → SMS Gateway Settings."}</p>
            <div className="gateway-status"><strong>Provider:</strong> Airtel IQ <span>{gatewayConfigured ? "Credentials saved" : "Not configured"}</span></div>
            {gatewayLoading ? <p>Loading settings…</p> : (
              <form onSubmit={saveGatewaySettings}>
                <label className="admin-pin-field">API Key
                  <input type="password" autoComplete="new-password" value={gatewayApiKey} onChange={(event) => setGatewayApiKey(event.target.value)} placeholder={gatewayConfigured ? "Enter new API key to replace the saved key" : "Enter Airtel IQ API key"} required />
                </label>
                {!gatewayConfigured && <button type="button" className="gateway-demo-key" onClick={() => setGatewayApiKey("KRAMMER-DEMO-ONLY-KEY")}>Use Demo API Key</button>}
                {gatewayConfigured && <label className="admin-pin-field">API Secret (if provided)
                  <input type="password" autoComplete="new-password" value={gatewayApiSecret} onChange={(event) => setGatewayApiSecret(event.target.value)} />
                </label>}
                {gatewayConfigured && <label className="admin-pin-field">Sender ID (if required)
                  <input value={gatewaySenderId} onChange={(event) => setGatewaySenderId(event.target.value)} maxLength={40} />
                </label>}
                {gatewayConfigured && <label className="admin-pin-field">API Endpoint (if supplied by Airtel IQ)
                  <input type="url" value={gatewayEndpoint} onChange={(event) => setGatewayEndpoint(event.target.value)} placeholder="https://…" />
                </label>}
                {gatewayMessage && <p className="admin-pin-error" role="status">{gatewayMessage}</p>}
                <button type="submit" className="admin-pin-submit" disabled={gatewaySaving || !gatewayApiKey.trim()}>{gatewaySaving ? "SAVING..." : "SAVE GATEWAY SETTINGS"}</button>
              </form>
            )}
            <small>Your API key is stored encrypted and associated with this Krammer account. Demo key: KRAMMER-DEMO-ONLY-KEY. Demo mode does not connect to Airtel IQ or send SMS.</small>
          </section>
        </div>
      )}
      {changePinOpen && (
        <div className="admin-pin-overlay" role="presentation">
          <section className="admin-pin-dialog" role="dialog" aria-modal="true" aria-labelledby="change-admin-pin-title">
            <button type="button" className="admin-pin-close" onClick={() => { setChangePinOpen(false); setChangePinError(""); }} aria-label="Close">×</button>
            <div className="admin-pin-mark">K</div>
            <h2 id="change-admin-pin-title">Change Admin PIN</h2>
            <p>Enter your current six-digit PIN, then choose a new PIN.</p>
            <form onSubmit={submitChangeAdminPin}>
              <label className="admin-pin-field">Current Admin PIN
                <input type="password" inputMode="numeric" autoComplete="current-password" pattern="[0-9]{6}" maxLength={6} value={changePinCurrent} onChange={(event) => setChangePinCurrent(event.target.value.replace(/[^0-9]/g, ""))} required />
              </label>
              <label className="admin-pin-field">New Admin PIN
                <input type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{6}" maxLength={6} value={changePinNew} onChange={(event) => setChangePinNew(event.target.value.replace(/[^0-9]/g, ""))} required />
              </label>
              <label className="admin-pin-field">Confirm New Admin PIN
                <input type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{6}" maxLength={6} value={changePinConfirm} onChange={(event) => setChangePinConfirm(event.target.value.replace(/[^0-9]/g, ""))} required />
              </label>
              {changePinError && <p className="admin-pin-error" role="alert">{changePinError}</p>}
              <button type="submit" className="admin-pin-submit" disabled={changePinBusy || changePinCurrent.length !== 6 || changePinNew.length !== 6 || changePinConfirm.length !== 6}>
                {changePinBusy ? "UPDATING..." : "CHANGE ADMIN PIN"}
              </button>
            </form>
            <small>For security, you will need to verify the new PIN again after changing it.</small>
          </section>
        </div>
      )}
    </div>
  );
}
