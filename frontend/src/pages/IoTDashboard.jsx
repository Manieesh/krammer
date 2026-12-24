import { useMemo, useState } from "react";
import "../styles/IoTDashboard.css";

const seed = []; // Live devices must come from the connected backend; do not display invented hardware records.\nconst read = () => {\n  try {\n    const stored = JSON.parse(localStorage.getItem("iotDashboardDevices"));\n    return Array.isArray(stored) ? stored : [];\n  } catch {\n    return [];\n  }\n};\n\n/* Legacy sample data removed from the production-facing dashboard. */\nconst legacySeed = Array.from({ length: 28 }, (_, i) => ({
  id: i + 1,
  hardwareId: "HW-" + String(i + 1).padStart(3, "0"),
  sim: "•••• " + (2301 + i),
  online: ![4, 9, 18, 25].includes(i + 1),
  open: ![3, 6, 10, 13, 17, 21, 25, 28].includes(i + 1),
  lastCommunication:
    new Date().toISOString().slice(0, 10) + " " +
    String(8 + (i % 12)).padStart(2, "0") +
    ":" +
    String((i * 7) % 60).padStart(2, "0"),
}));
const tabs = [
  ["configuration", "⚙", "Configuration"],
  ["alarms", "♧", "Alarm Management"],
  ["actions", "☷", "Controller Actions"],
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
      <dialog open className="device-dialog react-dialog">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave({ ...v, online: v.online === "true", open: v.open === "true" });
          }}
        >
          <div className="dialog-heading">
            <div>
              <h2>{device ? "Edit Device" : "Add Device"}</h2>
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
            label="Hardware ID"
            value={v.hardwareId}
            onChange={(x) => set("hardwareId", x)}
            required
            maxLength="40"
          />
          <Input
            label="SIM number"
            value={v.sim}
            onChange={(x) => set("sim", x)}
            required
            maxLength="20"
          />
          <Select
            label="Initial connection status"
            value={v.online}
            onChange={(x) => set("online", x)}
            options={[
              ["false", "Offline"],
              ["true", "Online"],
            ]}
          />
          <Select
            label="Initial valve status"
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

function Controller({ device, label }) {
  const [tab, setTab] = useState("configuration"),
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
  });
  const set = (k, x) => setV((s) => ({ ...s, [k]: x })),
    inp = (l, k, t = "text", p = {}) => (
      <Input label={l} value={v[k]} onChange={(x) => set(k, x)} type={t} {...p} />
    ),
    sel = (l, k, o) => <Select label={l} value={v[k]} onChange={(x) => set(k, x)} options={o} />;
  const dayOpts = days.map((d, i) => [String(i), d]);
  function run(feature, e) {
    e.preventDefault();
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
    if (feature === "fota")
      c = v.firmwareUrl ? "*FOTA_START," + v.firmwareUrl + ",$" : "*FOTA_START$";
    setPreview(c);
    setNotice("Command prepared for " + label + ". Review before backend integration.");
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
      <div className="controller-overview">
        <div className="controller-illustration" aria-hidden="true">
          <div className="controller-halo">
            <div className="controller-unit">
              <span className="controller-unit-brand">K</span>
              <span className="controller-unit-name">SMART CONTROLLER</span>
              <div className="controller-leds">
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        </div>
        <div className="controller-details">
          <h3>Controller status</h3>
          <dl>
            <div>
              <dt>Connection</dt>
              <dd>{device.online ? "Online" : "Offline"}</dd>
            </div>
            <div>
              <dt>Hardware ID</dt>
              <dd>{device.hardwareId}</dd>
            </div>
            <div>
              <dt>SIM number</dt>
              <dd>{device.sim}</dd>
            </div>
            <div>
              <dt>Last communication</dt>
              <dd>{device.lastCommunication || "Not available"}</dd>
            </div>
          </dl>
        </div>
        <div className="controller-metrics">
          <div>
            <span className="metric-symbol">⌘</span>
            <b>10</b>
            <small>Available functions</small>
          </div>
          <div>
            <span className="metric-symbol">SMS</span>
            <b>Preview</b>
            <small>Command mode</small>
          </div>
          <div>
            <span className="metric-symbol">↔</span>
            <b>{device.open ? "OPEN" : "CLOSED"}</b>
            <small>Valve state</small>
          </div>
        </div>
      </div>
      <nav className="controller-tabs" aria-label="Controller function categories">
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
      </nav>
      {tab === "configuration" && (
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
      {tab === "alarms" && (
        <section className="controller-panel">
          <div className="panel-heading">
            <h3>Alarm Management</h3>
            <p>Configure scheduled alarms or review their settings.</p>
          </div>
          <div className="feature-grid">
            {card(
              "03",
              "Configure Alarm",
              "Configure one of the six supported alarms.",
              "alarm",
              <>
                {sel(
                  "Alarm number",
                  "alarm",
                  Array.from({ length: 6 }, (_, i) => [String(i + 1), String(i + 1)])
                )}
                {sel("Alarm state", "enabled", [
                  ["1", "Enabled"],
                  ["0", "Disabled"],
                ])}
                {sel("Valve state", "valve", [
                  ["1", "OPEN"],
                  ["0", "CLOSE"],
                ])}
                {inp("Time", "alarmTime", "time", { required: true })}
                {sel("Weekday scheduling", "weekdayEnabled", [
                  ["0", "Disabled"],
                  ["1", "Enabled"],
                ])}
                {sel("Weekday", "alarmWeekday", dayOpts)}
              </>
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
        </section>
      )}
      {tab === "actions" && (
        <section className="controller-panel">
          <div className="panel-heading">
            <h3>Controller Actions</h3>
            <p>Manage controller operation and authorised mobile users.</p>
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
      {tab === "firmware" && (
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
                {inp("Firmware URL", "firmwareUrl", "url", { placeholder: "https://..." })}
                <label className="confirm-line">
                  <input type="checkbox" required /> I confirm this firmware update request.
                </label>
              </>
            )}
          </div>
        </section>
      )}
      <div className="sms-preview">
        <h3>SMS Command Preview</h3>
        <p>{notice}</p>
        <code className="sms-command-output">{preview || "No command generated"}</code>
        <p className="sms-safety-note">
          Preview only. SMS sending is not connected; no command has been sent.
        </p>
      </div>
    </section>
  );
}

function Details({ device, label, onBack, onCommand, busy, result }) {
  return (
    <section className="detail-page">
      <button className="back-btn" onClick={onBack}>
        ← Back to Dashboard
      </button>
      <div className="detail-header">
        <h1>{label}</h1>
        <span className={"status " + (device.online ? "" : "offline")}>
          {device.online ? "Online" : "Offline"}
        </span>
      </div>
      <div className="detail-grid">
        <article className="detail-card">
          <h2>Information</h2>
          <dl>
            <div>
              <dt>Hardware ID</dt>
              <dd>{device.hardwareId}</dd>
            </div>
            <div>
              <dt>SIM identifier</dt>
              <dd>{device.sim}</dd>
            </div>
            <div>
              <dt>Connection status</dt>
              <dd>{device.online ? "Online" : "Offline"}</dd>
            </div>
            <div>
              <dt>Last communication</dt>
              <dd>{device.lastCommunication}</dd>
            </div>
          </dl>
        </article>
        <article className="detail-card valve-card">
          <div className="scada-card-heading">
            <div>
              <h2>Industrial Valve Control</h2>
              <p>Valve V{String(device.id).padStart(2, "0")}</p>
            </div>
            <span className={"scada-state " + (device.open ? "open" : "closed")}>
              {device.open ? "OPEN" : "CLOSED"}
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
            <div className="pipeline-label pipeline-out">OUTLET</div>
          </div>
          {busy && <div className="valve-processing">Processing command...</div>}
          <div className="control-buttons">
            <button
              className="command-btn open-command"
              disabled={!device.online || busy}
              onClick={() => onCommand("open")}
            >
              ＋ <span>OPEN VALVE</span>
            </button>
            <button
              className="command-btn close-command"
              disabled={!device.online || busy}
              onClick={() => onCommand("close")}
            >
              × <span>CLOSE VALVE</span>
            </button>
          </div>
        </article>
      </div>
      <Controller device={device} label={label} />
      <article className="detail-card command-response">
        <div className="response-heading">
          <h2>Command Response</h2>
          {result && <span className="response-tag">Latest command</span>}
        </div>
        <div className="response-grid">
          {[
            ["↻", "Command Processing", result?.processing || "Not started"],
            ["SMS", "SMS Delivery", result?.outgoingSms || "No command sent"],
            ["✓", "Hardware Acknowledgement", result?.acknowledgement || "Not received"],
          ].map(([ic, t, val]) => (
            <div className={"response-indicator " + (result ? "" : "neutral")} key={t}>
              <span className="response-icon">{ic}</span>
              <div>
                <small>{t}</small>
                <b>{val}</b>
                {t === "SMS Delivery" && (
                  <span className="response-detail">
                    Incoming: {result?.incomingSms || "No response"}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </article>
      <article className="detail-card activity-card">
        <div className="response-heading">
          <h2>Recent Activity</h2>
        </div>
        <p className="activity-empty">
          {device.lastCommunication || "No recent activity data available."}
        </p>
      </article>
    </section>
  );
}

export default function IoTDashboard({ onExit }) {
  const [devices, setDevices] = useState(read),
    [page, setPage] = useState("dashboard"),
    [selectedId, setSelectedId] = useState(null),
    [filter, setFilter] = useState("all"),
    [search, setSearch] = useState(""),
    [manageSearch, setManageSearch] = useState(""),
    [editing, setEditing] = useState(null),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState(null);
  const selected = devices.find((d) => d.id === selectedId),
    label = (d) => d.name || "Device " + String(d.id).padStart(2, "0");
  function persist(next) {
    try {
      localStorage.setItem("iotDashboardDevices", JSON.stringify(next));
      setDevices(next);
      return true;
    } catch {
      alert(
        "Changes could not be saved in this browser. Check available storage and privacy settings."
      );
      return false;
    }
  }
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
  function saveDevice(v) {
    if (!v.name.trim() || !v.hardwareId.trim() || !v.sim.trim()) {
      alert("Please complete all device fields.");
      return;
    }
    if (
      devices.some(
        (d) =>
          d.id !== editing?.id &&
          (d.hardwareId.toLowerCase() === v.hardwareId.trim().toLowerCase() ||
            d.sim.toLowerCase() === v.sim.trim().toLowerCase())
      )
    ) {
      alert("A device with this Hardware ID or SIM number already exists.");
      return;
    }
    const next = editing?.id
      ? devices.map((d) => (d.id === editing.id ? { ...d, ...v } : d))
      : [
          ...devices,
          {
            id: Math.max(0, ...devices.map((d) => d.id)) + 1,
            ...v,
            lastCommunication: "Not yet communicated",
          },
        ];
    if (persist(next)) setEditing(null);
  }
  function openDevice(id) {
    setSelectedId(id);
    setResult(null);
    setBusy(false);
    setPage("device");
    scrollTo(0, 0);
  }
  async function sendCommand(action) {
    if (!selected || !selected.online || busy) return;
    setBusy(true);
    setResult({
      processing: "Processing...",
      outgoingSms: "Pending",
      incomingSms: "Waiting",
      acknowledgement: "Waiting",
    });
    try {
      const response = await fetch(
        (import.meta.env.VITE_IOT_API_BASE || "") + "/api/devices/" + selected.id + "/command",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId: selected.id, action }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Command failed");
      const raw = String(data.hardwareAcknowledgement).toLowerCase(),
        ack =
          data.hardwareAcknowledgement === true ||
          ["acknowledged", "ack", "success", "successful", "true"].includes(raw);
      setResult({
        processing: ack ? "Completed" : "Failed",
        outgoingSms: data.outgoingSmsStatus || "Unknown",
        incomingSms: data.incomingSmsResponse || "No response",
        acknowledgement: ack ? "Acknowledged" : "Not acknowledged",
      });
      if (ack && data.success !== false)
        persist(
          devices.map((d) =>
            d.id === selected.id
              ? {
                  ...d,
                  open: String(data.valveStatus || action).toLowerCase() === "open",
                  lastCommunication: new Date().toISOString().slice(0, 16).replace("T", " "),
                }
              : d
          )
        );
    } catch (error) {
      setResult({
        processing: "Failed",
        outgoingSms: "Not delivered",
        incomingSms: error.message || "No response",
        acknowledgement: "Not acknowledged",
      });
    } finally {
      setBusy(false);
    }
  }
  function remove(id) {
    const d = devices.find((x) => x.id === id);
    if (d && confirm("Delete " + label(d) + " from this browser's device inventory?"))
      persist(devices.filter((x) => x.id !== id));
  }
  return (
    <div className="iot-dashboard">
      <div className="iot-demo-banner" role="note">
        <strong>Demo data</strong>
        <span>Device records are stored in this browser. Live telemetry and controller commands require a connected IoT backend.</span>
      </div>
      <aside className="sidebar">
        <button type="button" className="iot-exit" onClick={onExit}>← Back to Krammer</button>
        <nav className="side-navigation" aria-label="IoT device navigation">
          <a
            href="#dashboard"
            className={page === "dashboard" ? "active" : ""}
            onClick={(e) => {
              e.preventDefault();
              setPage("dashboard");
              setSelectedId(null);
            }}
          >
            ▦ <span>IoT Dashboard</span>
          </a>
          <a
            href="#manage-devices"
            className={page === "manage" ? "active" : ""}
            onClick={(e) => {
              e.preventDefault();
              setPage("manage");
              setSelectedId(null);
            }}
          >
            ▣ <span>Manage Devices</span>
          </a>
        </nav>
      </aside>
      <main>
        {page === "dashboard" && (
          <div id="dashboard">
            <header className="dashboard-header">
              <div className="dashboard-heading">
                <h1>Device Overview</h1>
                <p>Monitor connected hardware and valve status across the fleet.</p>
              </div>
              <div className="dashboard-search">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search device or SIM"
                />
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
                  <small>Online Devices</small>
                  <b>{devices.filter((d) => d.online).length}</b>
                  <span>Currently connected</span>
                </article>
                <article>
                  <small>Offline Devices</small>
                  <b>{devices.filter((d) => !d.online).length}</b>
                  <span>Not currently connected</span>
                </article>
              </div>
              <div className="devices-toolbar">
                <div>
                  <h2>Connected Devices</h2>
                  <p>Select a device to view details and controls.</p>
                </div>
                <div className="toolbar-actions">
                  <div className="device-filters">
                    {[
                      ["all", "All Devices"],
                      ["online", "Online"],
                      ["offline", "Offline"],
                      ["open", "Valve Open"],
                      ["closed", "Valve Closed"],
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
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && openDevice(d.id)}
                  >
                    <div className="device-top">
                      <div className="device-name">{label(d)}</div>
                      <span className={"status " + (d.online ? "" : "offline")}>
                        {d.online ? "Online" : "Offline"}
                      </span>
                    </div>
                    <div className="device-sim">
                      SIM <span>{d.sim}</span>
                    </div>
                    <div className="device-bottom">
                      <span className="valve-label">Valve status</span>
                      <span className={"valve-state " + (d.open ? "" : "closed")}>
                        {d.open ? "OPEN" : "CLOSED"}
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
              <button className="add-device-btn" onClick={() => setEditing({})}>
                ＋ Add Device
              </button>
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
                    placeholder="Search name, hardware ID or SIM"
                  />
                </div>
                <div className="table-scroll">
                  <table className="manage-table">
                    <thead>
                      <tr>
                        <th>Device</th>
                        <th>Hardware ID</th>
                        <th>SIM Number</th>
                        <th>Connection</th>
                        <th>Valve</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {managed.map((d) => (
                        <tr key={d.id}>
                          <td>
                            <strong>{label(d)}</strong>
                          </td>
                          <td>{d.hardwareId}</td>
                          <td>{d.sim}</td>
                          <td>
                            <span className={"status " + (d.online ? "" : "offline")}>
                              {d.online ? "Online" : "Offline"}
                            </span>
                          </td>
                          <td>
                            <span className={"valve-state " + (d.open ? "" : "closed")}>
                              {d.open ? "OPEN" : "CLOSED"}
                            </span>
                          </td>
                          <td>
                            <button className="table-action" onClick={() => setEditing(d)}>
                              Edit
                            </button>
                            <button className="table-action danger" onClick={() => remove(d.id)}>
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
              setPage("dashboard");
              setSelectedId(null);
            }}
            onCommand={sendCommand}
            busy={busy}
            result={result}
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
    </div>
  );
}
