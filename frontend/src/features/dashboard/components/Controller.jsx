import { useEffect, useState } from "react";
import { apiRequest } from "../../../api.js";
import FeatureStatus from "./FeatureStatus.jsx";
import PasswordInput from "../../../components/PasswordInput.jsx";

const tabs = [
  ["configuration", "⚙", "Configuration"],
  ["alarm", "◷", "Alarm Management"],
  ["controller", "⌘", "Controller Actions"],
  ["firmware", "⇧", "Firmware Update"],
  ["status", "✓", "Feature Status"],
];
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function Input({ label, value, onChange, type = "text", ...props }) {
  if (type === "password") return <PasswordInput label={label} value={value} onChange={(event) => onChange(event.target.value)} {...props} />;
  return <label>{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} {...props} /></label>;
}
function Select({ label, value, onChange, options }) {
  return <label>{label}<select value={value} onChange={(event) => onChange(event.target.value)}>{options.map(([valueOption, title]) => <option key={valueOption} value={valueOption}>{title}</option>)}</select></label>;
}

export default function Controller({ device, label, onExecute, onRemoveAlarm, onNightModeToggle, onNotify, nightModeSaving, isAdmin, role, activeTab, onTabChange }) {
  const isSuperAdmin = role === "superadmin";
  const isPureAdmin = role === "admin";
  const isCustomerRole = role === "admin" || role === "user";
  const tab = isAdmin ? (activeTab === "firmware" && !isSuperAdmin ? "controller" : activeTab) : "operations";
  const setTab = (id) => onTabChange?.(id);
  const [preview, setPreview] = useState(""),
    [notice, setNotice] = useState("Generate a command for this device to preview it here.");
  const deploymentKey = `${device.id}:${tab}:${isSuperAdmin}`;
  const [deploymentResult, setDeploymentResult] = useState({ key: null, deployments: [] });
  const deployments = deploymentResult.key === deploymentKey ? deploymentResult.deployments : [];
  const deploymentLoading = tab === "firmware" && isSuperAdmin && deploymentResult.key !== deploymentKey;
  useEffect(() => {
    if (tab !== "firmware" || !isSuperAdmin) return;
    let active = true;
    apiRequest("/devices/" + device.id + "/firmware-deployments")
      .then((data) => { if (active) setDeploymentResult({ key: deploymentKey, deployments: data.deployments || [] }); })
      .catch((error) => {
        if (active) {
          setDeploymentResult({ key: deploymentKey, deployments: [] });
          onNotify?.(error.message || "Unable to load firmware history.", "error");
        }
      });
    return () => { active = false; };
  }, [tab, isSuperAdmin, device.id, deploymentKey, onNotify]);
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
    firmwareUrl: "",
    firmwareVersion: "",
    firmwareSha256: "",
    firmwareNotes: "",
    clientKey: "",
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
    if (feature === "shutdown") c = "*SHUTDOWN,$";
    if (feature === "clear") c = "*CLEARMSG,$";
    if (feature === "alarminfo") c = "*ALARMINFO$";
    if (feature === "info") c = "*GET_STATUS,$";
    if (feature === "fota") c = "*FOTA_START,$";
    if (feature === "clientkey") c = "*KEY,[REDACTED],$";
    if (feature === "flasherase") c = "*FMC_ERASE,$";
    if (feature === "externalflasherase") c = "*SPI_FLASH_ERASE";
    setPreview("Command payload is generated and validated by the backend.");
    setNotice("Submitting for backend validation. No SMS is sent in simulation mode.");
    await onExecute?.(c, feature, { ...v });
  }
  function card(n, title, desc, feature, fields) {
    const names = {
      serial: "Set Serial Number",
      time: "Update Clock",
      alarm: "Save Alarm",
      shutdown: "Shutdown Controller",
      clear: "Clear Messages",
      alarminfo: "Request Alarm Details",
      info: "Request Controller Status",
      fota: "Prepare Firmware Update",
      clientkey: "Set Client Key",
      flasherase: "Erase Flash",
      externalflasherase: "Erase External Flash",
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
        {tabs.filter(([id]) => id !== "firmware" || isSuperAdmin).map(([id, ic, t]) => (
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
            {isOrganisationAdmin && card(
              "01",
              "Set Serial Number",
              "Assign the controller serial number.",
              "serial",
              inp("Serial number", "serial", "text", {
                required: true,
                maxLength: 10,
                placeholder: "e.g. PMV0000004",
              })
            )}
            {isCustomerRole && card(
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
            <article className="feature-card saved-alarm-list">
              <h3>Saved Alarm Schedules</h3>
              {(device.alarms || []).length ? device.alarms.map((alarm) => <div className="saved-alarm-row" key={alarm.alarmNumber}>
                <div><strong>Alarm {alarm.alarmNumber} · {alarm.enabled ? "Enabled" : "Disabled"}</strong><span>{String(alarm.hour).padStart(2, "0")}:{String(alarm.minute).padStart(2, "0")} · {alarm.weekdayEnabled ? days[alarm.weekday] : "Every day"} · Valve {alarm.valveState ? "open" : "closed"}</span></div>
                <div className="saved-alarm-actions"><button type="button" onClick={() => { set("alarm", String(alarm.alarmNumber)); set("enabled", alarm.enabled ? "1" : "0"); set("valve", String(alarm.valveState)); set("alarmTime", String(alarm.hour).padStart(2, "0") + ":" + String(alarm.minute).padStart(2, "0")); set("weekdayEnabled", String(alarm.weekdayEnabled)); set("alarmWeekday", String(alarm.weekday)); }}>Edit</button><button type="button" onClick={() => onExecute?.("", "alarm", { alarm: String(alarm.alarmNumber), enabled: alarm.enabled ? "0" : "1", valve: String(alarm.valveState), alarmTime: String(alarm.hour).padStart(2, "0") + ":" + String(alarm.minute).padStart(2, "0"), weekdayEnabled: String(alarm.weekdayEnabled), alarmWeekday: String(alarm.weekday) })}>{alarm.enabled ? "Disable" : "Enable"}</button><button type="button" className="danger" onClick={() => onRemoveAlarm?.(alarm)}>Remove</button></div>
              </div>) : <p className="feature-note">No saved alarms. Add one below; up to four are supported.</p>}
            </article>

            {isCustomerRole && card(
              "04",
              "Get Alarm Information",
              "Request configured alarm timings, days and valve operations.",
              "alarminfo",
              <p className="feature-note">The request is validated and recorded in simulation mode.</p>
            )}
            {!isAdmin && isCustomerRole && card(
              "02",
              "Set Date & Time",
              "Synchronise the controller real-time clock.",
              "time",
              <>
                {inp("Date", "date", "date", { required: true })}
                {inp("Time", "time", "time", { required: true })}
                {sel("Weekday", "weekday", dayOpts)}
              </>
            )}
            {isCustomerRole && card(
              "08",
              "Shutdown Controller",
              "Request remote controller shutdown. This is a one-way shutdown command.",
              "shutdown",
              <label className="confirm-line"><input type="checkbox" required /> I confirm the shutdown request.</label>
            )}
            {card(
              "07",
              "Get Controller Status",
              "Retrieve valve status, serial number, alarms and firmware details.",
              "info",
              <p className="feature-note">The status request is validated and recorded in simulation mode.</p>
            )}
            {isCustomerRole && card(
              "03",
              "Alarm Configuration",
              "Admin and User accounts can configure up to four alarms.",
              "alarm",
              <>
                {sel("Alarm number", "alarm", Array.from({ length: 4 }, (_, i) => [String(i + 1), "Alarm " + (i + 1)]))}
                {sel("Alarm status", "enabled", [["1", "Enable"], ["0", "Disable"]])}
                {sel("Valve state", "valve", [["1", "OPEN"], ["0", "CLOSE"]])}
                {inp("Alarm time", "alarmTime", "time", { required: true })}
                {sel("Weekday schedule", "weekdayEnabled", [["0", "Disabled"], ["1", "Enabled"]])}
                {sel("Weekday", "alarmWeekday", dayOpts)}
              </>
            )}

          </div>
        </section>
      )}
      {tab === "controller" && isAdmin && (
        <section className="controller-panel">
          <div className="panel-heading">
            <h3>Controller Actions</h3>
            <p>Manage controller operation and scheduled shutdown.</p>
          </div>
          <div className="night-mode-card">
            <div className="night-mode-copy">
              <div className="night-mode-title-row">
                <span className="night-mode-icon" aria-hidden="true">☾</span>
                <div>
                  <h4>Night Mode</h4>
                  <p>Scheduled window: 11:00 PM – 4:00 AM (IST).</p>
                </div>
              </div>
              <p className="night-mode-description">Night Mode is enabled by default. The controller is scheduled to remain OFF from 11:00 PM to 4:00 AM IST, and valve operations are blocked during this window.</p>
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
              "05",
              "Clear All Messages",
              "Clear SMS messages stored by the controller.",
              "clear",
              <label className="confirm-line">
                <input type="checkbox" required /> I confirm clearing stored messages.
              </label>
            )}
            {isPureAdmin && card(
              "12",
              "Flash Erase",
              "Erase old data stored in the controller flash memory. Admin access only.",
              "flasherase",
              <label className="confirm-line"><input type="checkbox" required /> I understand this is a destructive controller operation.</label>
            )}
            {isSuperAdmin && card(
              "11",
              "Set Client Key",
              "Configure the six-character client authentication key.",
              "clientkey",
              <>
                {inp("Client key (6 alphanumeric characters)", "clientKey", "password", { required: true, minLength: 6, maxLength: 6, pattern: "[A-Za-z0-9]{6}", autoComplete: "off" })}
                <label className="confirm-line"><input type="checkbox" required /> I confirm updating the client authentication key.</label>
              </>
            )}
            {isSuperAdmin && card(
              "13",
              "External Flash Erase",
              "Erase the downloaded FOTA file stored in the controller SPI flash.",
              "externalflasherase",
              <label className="confirm-line"><input type="checkbox" required /> I understand this is a destructive operation.</label>
            )}
          </div>
        </section>
      )}
      {tab === "status" && isAdmin && <FeatureStatus />}
      {tab === "firmware" && isSuperAdmin && (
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
