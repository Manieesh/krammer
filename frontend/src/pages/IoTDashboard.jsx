import { useEffect, useMemo, useRef, useState } from "react";
import "../styles/IoTDashboard.css";

const EMPTY_DEVICES = [];


const read = () => {
  try {
    const stored = JSON.parse(localStorage.getItem("iotDashboardDevices"));
    if (!Array.isArray(stored)) return EMPTY_DEVICES;

    // Ignore malformed records before they reach dashboard filters and actions.
    const validDevices = stored.filter((device) =>
      device &&
      typeof device === "object" &&
      Number.isSafeInteger(device.id) &&
      device.id > 0 &&
      typeof device.name === "string" &&
      typeof device.hardwareId === "string" &&
      typeof device.sim === "string" &&
      typeof device.online === "boolean" &&
      typeof device.open === "boolean"
    ).map((device) => ({
      ...device,
      activity: Array.isArray(device.activity)
        ? device.activity.filter((entry) =>
            entry &&
            typeof entry === "object" &&
            typeof entry.command === "string" &&
            typeof entry.time === "string"
          ).slice(0, 30)
        : [],
    }));

    if (validDevices.length !== stored.length) {
      try {
        localStorage.setItem("iotDashboardDevices", JSON.stringify(validDevices));
      } catch {
        // Keep the validated records usable in memory if storage is unavailable.
      }
    }
    return validDevices;
  } catch {
    // Remove malformed saved data so the next page load starts cleanly.
    try {
      localStorage.removeItem("iotDashboardDevices");
    } catch {
      // Storage may be unavailable; keep the dashboard usable in memory.
    }
    return EMPTY_DEVICES;
  }
};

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

function Controller({ device, label, onExecute }) {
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
    const reject = (message) => {
      setPreview("");
      setNotice("Not generated · " + message);
    };
    if (feature === "serial" && !/^[A-Za-z0-9_-]{1,10}$/.test(v.serial.trim())) {
      reject("Serial number must be 1–10 letters, numbers, underscores or hyphens.");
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
      if (
        firmware.protocol !== "https:" ||
        firmware.username ||
        firmware.password ||
        /[,*$]/.test(v.firmwareUrl)
      ) {
        reject("Firmware URL must use HTTPS and must not contain command delimiters.");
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
    if (feature === "fota")
      c = v.firmwareUrl ? "*FOTA_START," + v.firmwareUrl + ",$" : "*FOTA_START$";
    setPreview(c);
    setNotice("Simulated controller executed the command for " + label + ".");
    onExecute?.(c, feature);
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
                {inp("Firmware URL", "firmwareUrl", "url", { required: true, placeholder: "https://..." })}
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

function Details({ device, label, onBack, onCommand, onControllerCommand, busy, result }) {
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
            <div><dt>Temperature</dt><dd>{device.temperature ?? 27.5} °C</dd></div>
            <div><dt>Pressure</dt><dd>{device.pressure ?? 0} bar</dd></div>
            <div><dt>Signal strength</dt><dd>{device.signal ?? 0}%</dd></div>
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
      <Controller device={device} label={label} onExecute={onControllerCommand} />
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
        <div className="iot-message-list">
          {(device.activity || []).length ? device.activity.map((entry) => (
            <div className="iot-message-row" key={entry.id}>
              <span className={entry.direction === "INCOMING" ? "incoming" : "outgoing"}>{entry.direction}</span>
              <code>{entry.command}</code><small>{entry.time}</small><b>{entry.status}</b>
            </div>
          )) : <p className="activity-empty">No commands yet. Use the simulated controller tools to generate activity.</p>}
        </div>
      </article>
    </section>
  );
}

export default function IoTDashboard({ user, onLogout }) {
  const [devices, setDevices] = useState(read),
    [deviceLoadError, setDeviceLoadError] = useState("DEVICE MANAGEMENT · Add a device to get started. Controller responses remain simulated."),
    [page, setPage] = useState("dashboard"),
    [selectedId, setSelectedId] = useState(null),
    [filter, setFilter] = useState("all"),
    [search, setSearch] = useState(""),
    [manageSearch, setManageSearch] = useState(""),
    [editing, setEditing] = useState(null),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState(null),
    [accountOpen, setAccountOpen] = useState(false);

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
    label = (d) => d.name || "Device " + String(d.id).padStart(2, "0");
  function persist(next) {
    try {
      localStorage.setItem("iotDashboardDevices", JSON.stringify(next));
      setDevices(next);
      setDeviceLoadError("DEVICE MANAGEMENT · Changes are saved in this browser. Controller responses remain simulated.");
      return true;
    } catch {
      setDeviceLoadError("Unable to save demo data in this browser. Check storage permissions and available space.");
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
    const nextOpen = action === "open";
    const now = new Date().toLocaleString();
    const command = nextOpen ? "*VALVEOPEN$" : "*VALVECLOSE$";
    const incoming = nextOpen ? "OK: VALVE OPENED" : "OK: VALVE CLOSED";
    const log = { id: Date.now(), time: now, direction: "OUTGOING", command, status: "Delivered (simulated)" };
    const reply = { id: Date.now() + 1, time: now, direction: "INCOMING", command: incoming, status: "Controller reply (simulated)" };
    const updated = devices.map((d) => d.id === selected.id ? {
      ...d, open: nextOpen, lastCommunication: now,
      activity: [log, reply, ...(d.activity || [])].slice(0, 30)
    } : d);
    if (!persist(updated)) {
      setBusy(false);
      setResult({
        processing: "Not saved",
        outgoingSms: "Not sent",
        incomingSms: "No response",
        acknowledgement: "Not acknowledged",
        command,
        timestamp: now,
      });
      return;
    }
    setResult({
      processing: "Completed · Demo",
      outgoingSms: "Delivered · Simulated",
      incomingSms: incoming,
      acknowledgement: "Acknowledged · Simulated",
      command, timestamp: now,
    });
    setTimeout(() => setBusy(false), 350);
  }
  function simulateControllerCommand(command, feature) {
    if (!selected) return;
    const now = new Date().toLocaleString();
    const responseText = {
      serial: "OK: SERIAL NUMBER UPDATED",
      time: "OK: CONTROLLER CLOCK UPDATED",
      alarm: "OK: ALARM CONFIGURATION SAVED",
      shutdown: "OK: SHUTDOWN SETTING UPDATED",
      clear: "OK: MESSAGE QUEUE CLEARED",
      add: "OK: AUTHORISED NUMBER ADDED",
      delete: "OK: AUTHORISED NUMBER REMOVED",
      alarminfo: "ALARM 1: ENABLED · 06:00",
      info: "CONTROLLER ONLINE · FIRMWARE " + (selected.firmware || "v2.4.1"),
      fota: "FOTA REQUEST ACCEPTED · DEMO ONLY",
    }[feature] || "OK: COMMAND PROCESSED";
    const outgoing = { id: Date.now(), time: now, direction: "OUTGOING", command, status: "Sent · Simulated SMS" };
    const incoming = { id: Date.now()+1, time: now, direction: "INCOMING", command: responseText, status: "Received · Simulated controller reply" };
    const saved = persist(devices.map(d => d.id === selected.id ? {...d,lastCommunication:now,activity:[outgoing,incoming,...(d.activity||[])].slice(0,30)} : d));
    if (!saved) {
      setResult({processing:"Not saved",outgoingSms:"Not sent",incomingSms:"No response",acknowledgement:"Not acknowledged",command,timestamp:now});
      return;
    }
    setResult({processing:"Completed · Demo",outgoingSms:"Sent · Simulated",incomingSms:responseText,acknowledgement:"Acknowledged · Simulated",command,timestamp:now});
  }
  function remove(id) {
    const d = devices.find((x) => x.id === id);
    if (d && confirm("Delete " + label(d) + " from this browser's device inventory?"))
      persist(devices.filter((x) => x.id !== id));
  }
  return (
    <div className="iot-dashboard">
      <aside className="sidebar">
        <div className="iot-sidebar-brand">
          <img src="/krammer-logo.png" alt="Krammer" />
          <div><strong>KRAMMER</strong><span>DEVICE MANAGEMENT</span></div>
        </div>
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
                      <button type="button" onClick={onLogout}>Sign out</button>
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
                  <small>Online Devices</small>
                  <b>{devices.filter((d) => d.online).length}</b>
                  <span>Simulated online</span>
                </article>
                <article>
                  <small>Offline Devices</small>
                  <b>{devices.filter((d) => !d.online).length}</b>
                  <span>Simulated offline</span>
                </article>
              </div>
              <div className="iot-demo-actions"><span role="status" aria-live="polite">{deviceLoadError}</span><button type="button" onClick={() => { if (confirm("Clear all devices saved in this browser? This cannot be undone.")) { if (persist([])) { setSelectedId(null); setResult(null); setBusy(false); setPage("dashboard"); } } }}>Clear inventory</button></div>
              <div className="devices-toolbar">
                <div>
                  <h2>Connected Devices</h2>
                  <p>Select a simulated device to view telemetry, controller tools and command history.</p>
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
                      <button type="button" role="menuitem" onClick={onLogout}>Sign out</button>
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
                    placeholder="Search name, hardware ID or SIM"
                  />
                </div>
                <div className="mobile-device-list" aria-label="Device inventory cards">
                  {managed.map((d) => (
                    <article className="mobile-device-card" key={d.id}>
                      <div className="mobile-device-card-heading">
                        <strong>{label(d)}</strong>
                        <span className={"status " + (d.online ? "" : "offline")}>{d.online ? "Online" : "Offline"}</span>
                      </div>
                      <dl>
                        <div><dt>Hardware ID</dt><dd>{d.hardwareId}</dd></div>
                        <div><dt>SIM Number</dt><dd>{d.sim}</dd></div>
                        <div><dt>Valve</dt><dd className={d.open ? "mobile-valve-open" : "mobile-valve-closed"}>{d.open ? "OPEN" : "CLOSED"}</dd></div>
                      </dl>
                      <div className="mobile-device-actions">
                        <button type="button" className="table-action" onClick={(event) => openDeviceForm(d, event)}>Edit</button>
                        <button type="button" className="table-action danger" onClick={() => remove(d.id)}>Delete</button>
                        <button type="button" className="table-action" onClick={() => openDevice(d.id)}>View</button>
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
                            <button className="table-action" onClick={(event) => openDeviceForm(d, event)}>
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
            onControllerCommand={simulateControllerCommand}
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
