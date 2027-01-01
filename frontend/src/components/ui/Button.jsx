import { forwardRef } from "react";

export const Button = forwardRef(function Button({
  variant = "primary",
  size = "md",
  disabled = false,
  loading = false,
  children,
  className = "",
  type = "button",
  onClick,
  ...props
}, ref) {
  const baseClass = "btn";
  const variantClass = `btn-${variant}`;
  const sizeClass = size !== "md" ? `btn-${size}` : "";
  const loadingClass = loading ? "btn-loading" : "";

  return (
    <button
      ref={ref}
      type={type}
      className={`${baseClass} ${variantClass} ${sizeClass} ${loadingClass} ${className}`.trim()}
      disabled={disabled || loading}
      onClick={onClick}
      {...props}
    >
      {loading && <span className="loading-spinner" aria-hidden="true" />}
      <span className={loading ? "btn-loading-text" : ""}>{children}</span>
    </button>
  );
});

Button.displayName = "Button";

export const IconButton = forwardRef(function IconButton({
  variant = "ghost",
  size = "md",
  disabled = false,
  loading = false,
  children,
  className = "",
  "aria-label": ariaLabel,
  ...props
}, ref) {
  const baseClass = "btn";
  const variantClass = `btn-${variant}`;
  const sizeClass = `btn-icon${size === "sm" ? "-sm" : ""}`;

  return (
    <button
      ref={ref}
      type="button"
      className={`${baseClass} ${variantClass} ${sizeClass} ${className}`.trim()}
      disabled={disabled || loading}
      aria-label={ariaLabel}
      {...props}
    >
      {loading ? <span className="loading-spinner-sm" aria-hidden="true" /> : children}
    </button>
  );
});

IconButton.displayName = "IconButton";