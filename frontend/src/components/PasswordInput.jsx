import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function PasswordInput({ label, value, onChange, className = "", ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className={`password-field ${className}`.trim()}>
      {label}
      <span className="password-field-control">
        <input
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          {...props}
        />
        <button
          type="button"
          className="password-field-toggle"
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
