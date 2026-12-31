export function navigate(path, { replace = false, state = {} } = {}) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) {
    throw new Error("Krammer navigation requires an internal path.");
  }
  const nextState = { ...(window.history.state || {}), ...state, krammerRoute: true };
  if (replace) window.history.replaceState(nextState, "", path);
  else window.history.pushState(nextState, "", path);
  window.dispatchEvent(new PopStateEvent("popstate", { state: nextState }));
}
