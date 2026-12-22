import { useId } from "react";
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
  disabled = false,
}) {
  const generatedId = useId();
  const inputId = `input-${generatedId}`;
  const errorId = `${inputId}-error`;
  const isPassword = type === "password";

  return (
    <div className="form-group">
      <label className="input-label" htmlFor={inputId}>{label}</label>

      <div className={`input-wrapper ${error ? "input-error" : ""}`}>
        <input
          id={inputId}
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
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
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

      {error && <span id={errorId} className="field-error">{error}</span>}
    </div>
  );
}

export default InputField;
