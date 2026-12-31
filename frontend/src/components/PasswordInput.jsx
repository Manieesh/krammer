import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function PasswordInput({ label, value, onChange, className = "", ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className={`password-field ${className}`.trim()}>
      {label}
      <span className="password-field-control" style={{ position: "relative", display: "flex", alignItems: "center", width: "100%" }}>
        <input
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          {...props}
          style={{ width: "100%", paddingRight: "44px", boxSizing: "border-box", ...props.style }}
        />
        <button
          type="button"
          className="password-field-toggle"
          style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", display: "inline-flex", alignItems: "center", justifyContent: "center", width: "32px", height: "32px", padding: 0, border: 0, borderRadius: "6px", background: "transparent", color: "#10069F", cursor: "pointer" }}
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          title={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  );
}
