
import { Eye, EyeOff } from "lucide-react";

function InputField({
  label,
  type = "text",
  placeholder,
  value,
  onChange,
  error,
  showPassword,
  onTogglePassword,
  autoComplete,
}) {
  const isPassword = type === "password";

  return (
    <div className="form-group">
      <label className="input-label">{label}</label>

      <div className={`input-wrapper ${error ? "input-error" : ""}`}>
        <input
          type={
            isPassword
              ? showPassword
                ? "text"
                : "password"
              : type
          }
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
        />

        {isPassword && (
          <button
            type="button"
            className="password-toggle"
            onClick={onTogglePassword}
            aria-label={
              showPassword ? "Hide password" : "Show password"
            }
          >
            {showPassword ? (
              <EyeOff size={18} />
            ) : (
              <Eye size={18} />
            )}
          </button>
        )}
      </div>

      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

export default InputField;
