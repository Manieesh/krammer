import { useEffect, useRef, useState } from "react";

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
export default function DeviceForm({ device, onSave, onClose }) {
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
  });
  const set = (k, x) => setV((s) => ({ ...s, [k]: x }));
  return (
    <div className="dialog-backdrop">
      <dialog ref={dialogRef} open aria-modal="true" aria-labelledby="device-dialog-title" tabIndex="-1" className="device-dialog react-dialog">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave({ ...v, online: v.online === "true" });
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

