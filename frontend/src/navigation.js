export function navigate(path, { replace = false } = {}) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) {
    throw new Error("Krammer navigation requires an internal path.");
  }
  if (replace) window.history.replaceState({ ...(window.history.state || {}), krammerRoute: true }, "", path);
  else window.history.pushState({ ...(window.history.state || {}), krammerRoute: true }, "", path);
  window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
}
