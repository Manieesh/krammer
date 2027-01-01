// import { useCallback } from "react"; // unused

const toastContainerId = "krammer-toast-container";

function createContainer() {
  let container = document.getElementById(toastContainerId);
  if (!container) {
    container = document.createElement("div");
    container.id = toastContainerId;
    container.className = "toast-container";
    document.body.appendChild(container);
  }
  return container;
}

let toastId = 0;
const toasts = new Map();

function notify(toast) {
  const container = createContainer();
  const id = ++toastId;
  const element = document.createElement("div");
  element.className = `toast toast-${toast.type || "info"}`;
  element.setAttribute("role", "alert");
  element.setAttribute("aria-live", "polite");
  element.innerHTML = `
    <div class="toast-icon" aria-hidden="true">
      ${getIcon(toast.type)}
    </div>
    <div class="toast-content">
      ${toast.title ? `<div class="toast-title">${escapeHtml(toast.title)}</div>` : ""}
      <div class="toast-message">${escapeHtml(toast.message)}</div>
    </div>
    <button type="button" class="toast-close" aria-label="Dismiss notification">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
  `;
  element.querySelector(".toast-close").addEventListener("click", () => dismiss(id));
  container.appendChild(element);
  toasts.set(id, { element, timeout: null });
  if (toast.duration !== 0) {
    const duration = toast.duration ?? 4000;
    const timeout = setTimeout(() => dismiss(id), duration);
    toasts.set(id, { element, timeout });
  }
  return id;
}

function dismiss(id) {
  const toast = toasts.get(id);
  if (!toast) return;
  if (toast.timeout) clearTimeout(toast.timeout);
  toast.element.style.animation = "slideOutRight 0.2s ease forwards";
  setTimeout(() => {
    toast.element.remove();
    toasts.delete(id);
  }, 200);
}

function getIcon(type) {
  switch (type) {
    case "success":
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    case "error":
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>';
    case "warning":
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>';
    default:
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>';
  }
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

export const toast = {
  success: (message, options = {}) => notify({ type: "success", message, ...options }),
  error: (message, options = {}) => notify({ type: "error", message, ...options }),
  warning: (message, options = {}) => notify({ type: "warning", message, ...options }),
  info: (message, options = {}) => notify({ type: "info", message, ...options }),
};

export function useToast() {
  return toast;
}

// Add slideOutRight animation to document if not present
if (typeof document !== "undefined" && !document.getElementById("toast-animations")) {
  const style = document.createElement("style");
  style.id = "toast-animations";
  style.textContent = `
    @keyframes slideOutRight {
      from { opacity: 1; transform: translateX(0); }
      to { opacity: 0; transform: translateX(100%); }
    }
  `;
  document.head.appendChild(style);
}