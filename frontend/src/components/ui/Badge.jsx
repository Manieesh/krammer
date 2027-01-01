import { forwardRef } from "react";

export const Badge = forwardRef(function Badge({
  children,
  variant = "neutral",
  className = "",
  ...props
}, ref) {
  const variantClasses = {
    neutral: "badge-neutral",
    success: "badge-success",
    warning: "badge-warning",
    error: "badge-error",
    info: "badge-info",
    brand: "badge-brand",
  };

  return (
    <span
      ref={ref}
      className={`badge ${variantClasses[variant]} ${className}`.trim()}
      {...props}
    >
      {children}
    </span>
  );
});

Badge.displayName = "Badge";

export const StatusIndicator = forwardRef(function StatusIndicator({
  status,
  label,
  className = "",
  ...props
}, ref) {
  const statusConfig = {
    online: { variant: "success", label: "Online", icon: "online" },
    offline: { variant: "error", label: "Offline", icon: "offline" },
    pending: { variant: "warning", label: "Pending", icon: "pending" },
    active: { variant: "success", label: "Active", icon: "online" },
    inactive: { variant: "neutral", label: "Inactive", icon: "offline" },
    suspended: { variant: "error", label: "Suspended", icon: "offline" },
    disabled: { variant: "neutral", label: "Disabled", icon: "offline" },
    enabled: { variant: "success", label: "Enabled", icon: "online" },
    simulated: { variant: "info", label: "Simulated", icon: "info" },
    success: { variant: "success", label: "Success", icon: "success" },
    failed: { variant: "error", label: "Failed", icon: "error" },
    warning: { variant: "warning", label: "Warning", icon: "warning" },
  };

  const config = statusConfig[status] || { variant: "neutral", label: status, icon: "info" };
  const displayLabel = label || config.label;

  return (
    <span
      ref={ref}
      className={`status-indicator status-${config.variant} ${className}`.trim()}
      {...props}
    >
      <span className="status-dot" aria-hidden="true" />
      {displayLabel}
    </span>
  );
});

StatusIndicator.displayName = "StatusIndicator";