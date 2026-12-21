import { useEffect, useRef, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function ResetPassword() {
  const started = useRef(false);
  const [token] = useState(() => new URLSearchParams(window.location.search).get("token") || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState(token ? "ready" : "error");
  const [message, setMessage] = useState(token ? "" : "Password reset token is missing.");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) return;
    setStatus("ready");
  }, [token]);

  const submit = async (event) => {
    event.preventDefault();
    if (password.length < 8 || password.length > 128) {
      setMessage("Password must be between 8 and 128 characters.");
      setStatus("error");
      return;
    }
    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      setStatus("error");
      return;
    }

    setLoading(true);
    setMessage("");
    try {
      const csrfResponse = await fetch(`${API_URL}/auth/csrf-token`, {
        credentials: "include",
      });
      const csrfData = await csrfResponse.json();
      if (!csrfResponse.ok || !csrfData.csrfToken) {
        throw new Error("Unable to start a secure request. Please try again.");
      }

      const response = await fetch(`${API_URL}/auth/reset-password`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfData.csrfToken,
        },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Password reset failed.");

      setStatus("success");
      setMessage(data.message || "Password reset successfully.");
      setPassword("");
      setConfirmPassword("");
    } catch (error) {
      setStatus("error");
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <h1 style={styles.brand}>Krammer</h1>
        <h2>Reset Password</h2>
        <p style={styles.description}>Choose a new password for your account.</p>
        {status !== "success" && token && (
          <form onSubmit={submit}>
            <label style={styles.label} htmlFor="new-password">New Password</label>
            <div style={styles.passwordField}>
              <input id="new-password" style={styles.input} type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button type="button" style={styles.toggle} onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button>
            </div>
            <label style={styles.label} htmlFor="confirm-password">Confirm New Password</label>
            <div style={styles.passwordField}>
              <input id="confirm-password" style={styles.input} type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
              <button type="button" style={styles.toggle} onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button>
            </div>
            <button style={styles.button} type="submit" disabled={loading}>{loading ? "PLEASE WAIT..." : "RESET PASSWORD"}</button>
          </form>
        )}
        {message && <p role="status" style={{ ...styles.message, color: status === "success" ? "#15803D" : "#B91C1C" }}>{message}</p>}
        <a href="/" style={styles.link}>Return to Login</a>
      </section>
    </main>
  );
}

const styles = {
  page: { minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#10069F", padding: 20, fontFamily: "Arial, sans-serif" },
  card: { width: "100%", maxWidth: 420, padding: "38px 30px", background: "#fff", borderRadius: 16, textAlign: "center", boxShadow: "0 12px 35px rgba(0,0,0,.15)" },
  brand: { color: "#10069F", marginBottom: 20 },
  description: { color: "#777", fontSize: 13, margin: "10px 0 24px" },
  label: { display: "block", textAlign: "left", fontSize: 12, fontWeight: 700, margin: "14px 0 7px" },
  passwordField: { position: "relative", width: "100%" },
  input: { width: "100%", height: 42, boxSizing: "border-box", border: "1px solid #d6d6d6", borderRadius: 7, padding: "0 58px 0 11px", fontSize: 13 },
  toggle: { position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", border: 0, background: "transparent", color: "#10069F", fontSize: 11, fontWeight: 700, cursor: "pointer" },
  button: { width: "100%", height: 43, marginTop: 20, border: 0, borderRadius: 7, background: "#10069F", color: "#fff", fontWeight: 700, cursor: "pointer" },
  message: { fontSize: 13, lineHeight: 1.5, marginTop: 18 },
  link: { display: "inline-block", marginTop: 22, color: "#10069F", fontSize: 12, fontWeight: 700, textDecoration: "none" },
};

export default ResetPassword;
