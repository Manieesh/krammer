import { useState } from "react";
import { LoaderCircle, ShieldCheck } from "lucide-react";
import InputField from "../components/InputField";
import "../styles/Login.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function getCsrfToken() {
  const response = await fetch(`${API_URL}/auth/csrf-token`, {
    credentials: "include",
  });
  const data = await response.json();
  if (!response.ok || !data.csrfToken) {
    throw new Error(data.message || "Unable to start a secure request.");
  }
  return data.csrfToken;
}

function ResetPassword() {
  const [token] = useState(() => new URLSearchParams(window.location.search).get("token") || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState(token ? "" : "Password reset token is missing.");
  const [messageType, setMessageType] = useState(token ? "info" : "error");
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (loading) return;
    setMessage("");

    if (password.length < 8 || password.length > 128) {
      setMessageType("error");
      setMessage("Password must be between 8 and 128 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setMessageType("error");
      setMessage("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch(`${API_URL}/auth/reset-password`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrfToken,
        },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Password reset failed.");

      setMessageType("success");
      setMessage(data.message || "Password reset successfully. Please log in.");
      setPassword("");
      setConfirmPassword("");
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-card auth-secondary-card">
        <header className="login-header">
          <div className="auth-brand-logo"><img src="/krammer-logo.png" alt="Krammer" /></div>
          <h2>Reset Password</h2>
          <p>Choose a new password for your account</p>
        </header>

        {token && messageType !== "success" && (
          <form onSubmit={submit} noValidate>
            <InputField
              label="New Password"
              type="password"
              placeholder="Enter your new password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              showPassword={showPassword}
              onTogglePassword={() => setShowPassword((visible) => !visible)}
              autoComplete="new-password"
            />
            <InputField
              label="Confirm New Password"
              type="password"
              placeholder="Confirm your new password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              showPassword={showPassword}
              onTogglePassword={() => setShowPassword((visible) => !visible)}
              autoComplete="new-password"
            />
            <button className="login-button" type="submit" disabled={loading}>
              {loading ? (
                <span className="button-loading-content" role="status" aria-live="polite">
                  <LoaderCircle className="loading-spinner" size={17} aria-hidden="true" />
                  <span>RESETTING PASSWORD...</span>
                </span>
              ) : "RESET PASSWORD"}
            </button>
          </form>
        )}

        {message && (
          <p className={`status-message ${messageType}`} role="status">
            {message}
          </p>
        )}

        <a className="auth-return-link" href="/">Return to Login</a>
        <div className="security-note">
          <ShieldCheck size={15} />
          <span>Secure Authentication</span>
        </div>
      </section>
    </main>
  );
}

export default ResetPassword;
