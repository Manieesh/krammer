import { forwardRef, useId, useState } from "react";

export const Input = forwardRef(function Input({
  label,
  type = "text",
  placeholder,
  value,
  onChange,
  error,
  disabled = false,
  required = false,
  autoComplete,
  hint,
  className = "",
  showPasswordToggle,
  onTogglePassword,
  showPassword,
  ...props
}, ref) {
  const generatedId = useId();
  const inputId = `input-${generatedId}`;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const [internalShowPassword, setInternalShowPassword] = useState(false);

  const isPassword = type === "password";
  const hasToggle = isPassword && showPasswordToggle !== false;
  const isControlledToggle = typeof showPassword === "boolean" && typeof onTogglePassword === "function";
  const isVisible = isControlledToggle ? showPassword : internalShowPassword;

  const handleToggle = () => {
    if (isControlledToggle) {
      onTogglePassword();
    } else {
      setInternalShowPassword((prev) => !prev);
    }
  };

  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={`form-field ${className}`.trim()}>
      {label && (
        <label className="input-label" htmlFor={inputId}>
          {label}
          {required && <span className="required-indicator" aria-hidden="true">*</span>}
        </label>
      )}
      <div className={`input-wrapper ${error ? "input-error" : ""} ${disabled ? "input-disabled" : ""}`}>
        <input
          ref={ref}
          id={inputId}
          type={hasToggle ? (isVisible ? "text" : "password") : type}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          disabled={disabled}
          required={required}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`input ${hasToggle ? "input-has-toggle" : ""}`.trim()}
          {...props}
        />
        {hasToggle && (
          <button
            type="button"
            className="password-toggle"
            onClick={handleToggle}
            aria-label={isVisible ? "Hide password" : "Show password"}
            aria-pressed={isVisible}
            title={isVisible ? "Hide password" : "Show password"}
          >
            {isVisible ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        )}
      </div>
      {error && <span id={errorId} className="input-error-message" role="alert">{error}</span>}
      {hint && !error && <span id={hintId} className="input-hint">{hint}</span>}
    </div>
  );
});

Input.displayName = "Input";

export const Textarea = forwardRef(function Textarea({
  label,
  placeholder,
  value,
  onChange,
  error,
  disabled = false,
  required = false,
  rows = 4,
  hint,
  className = "",
  ...props
}, ref) {
  const generatedId = useId();
  const textareaId = `textarea-${generatedId}`;
  const errorId = `${textareaId}-error`;
  const hintId = `${textareaId}-hint`;

  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={`form-field ${className}`.trim()}>
      {label && (
        <label className="input-label" htmlFor={textareaId}>
          {label}
          {required && <span className="required-indicator" aria-hidden="true">*</span>}
        </label>
      )}
      <div className={`input-wrapper ${error ? "input-error" : ""} ${disabled ? "input-disabled" : ""}`}>
        <textarea
          ref={ref}
          id={textareaId}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          disabled={disabled}
          required={required}
          rows={rows}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className="input"
          style={{ minHeight: `${rows * 1.5}rem`, resize: "vertical" }}
          {...props}
        />
      </div>
      {error && <span id={errorId} className="input-error-message" role="alert">{error}</span>}
      {hint && !error && <span id={hintId} className="input-hint">{hint}</span>}
    </div>
  );
});

Textarea.displayName = "Textarea";

export const Select = forwardRef(function Select({
  label,
  placeholder,
  value,
  onChange,
  error,
  disabled = false,
  required = false,
  options = [],
  hint,
  className = "",
  ...props
}, ref) {
  const generatedId = useId();
  const selectId = `select-${generatedId}`;
  const errorId = `${selectId}-error`;
  const hintId = `${selectId}-hint`;

  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={`form-field ${className}`.trim()}>
      {label && (
        <label className="input-label" htmlFor={selectId}>
          {label}
          {required && <span className="required-indicator" aria-hidden="true">*</span>}
        </label>
      )}
      <div className={`input-wrapper ${error ? "input-error" : ""} ${disabled ? "input-disabled" : ""}`}>
        <select
          ref={ref}
          id={selectId}
          value={value}
          onChange={onChange}
          disabled={disabled}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className="input select"
          {...props}
        >
          {placeholder && <option value="" disabled>{placeholder}</option>}
          {options.map(([optValue, optLabel]) => (
            <option key={optValue} value={optValue}>{optLabel}</option>
          ))}
        </select>
      </div>
      {error && <span id={errorId} className="input-error-message" role="alert">{error}</span>}
      {hint && !error && <span id={hintId} className="input-hint">{hint}</span>}
    </div>
  );
});

Select.displayName = "Select";

export const Checkbox = forwardRef(function Checkbox({
  label,
  checked,
  onChange,
  disabled = false,
  required = false,
  error,
  className = "",
  ...props
}, ref) {
  const generatedId = useId();
  const checkboxId = `checkbox-${generatedId}`;
  const errorId = `${checkboxId}-error`;

  return (
    <div className={`form-field ${className}`.trim()}>
      <label className="checkbox-wrapper" htmlFor={checkboxId}>
        <input
          ref={ref}
          id={checkboxId}
          type="checkbox"
          checked={checked}
          onChange={onChange}
          disabled={disabled}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className="checkbox-input"
          {...props}
        />
        <span className="checkbox-box" aria-hidden="true" />
        {label && <span className="checkbox-label">{label}</span>}
      </label>
      {error && <span id={errorId} className="input-error-message" role="alert">{error}</span>}
    </div>
  );
});

Checkbox.displayName = "Checkbox";