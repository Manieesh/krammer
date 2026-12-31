const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function readJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }
  return data;
}

export async function apiRequest(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const headers = { ...(options.headers || {}) };

  if (method !== "GET" && method !== "HEAD") {
    const tokenResponse = await fetch(`${API_URL}/auth/csrf-token`, {
      credentials: "include",
      signal: AbortSignal.timeout(12000),
    });
    const tokenData = await readJson(tokenResponse);
    if (!tokenData.csrfToken) throw new Error("Unable to obtain a security token.");
    headers["X-CSRF-Token"] = tokenData.csrfToken;
  }

  if (options.body !== undefined && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
    ...options,
    method,
    headers,
    credentials: "include",
    signal: options.signal || AbortSignal.timeout(12000),
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new Error(`The Krammer server did not respond to ${path} within 12 seconds. Check the backend terminal and MongoDB connection, then retry.`);
    }
    throw error;
  }

  return readJson(response);
}
