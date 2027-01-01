import { useState, useEffect } from "react";
import { ShieldCheck } from "lucide-react";
import { Input } from "../../components/ui";
import { navigate } from "../../navigation.js";
import "./Login.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function getCsrfToken() {
  const response = await fetch(`${API_URL}/auth/csrf-token`, { credentials: "include", signal: AbortSignal.timeout(15000) });
  const data = await response.json();
  if (!response.ok || !data.csrfToken) throw new Error(data.message || "Unable to start a secure request.");
  return data.csrfToken;
}

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => window.history.state?.authMessage || "");

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const response = await fetch(`${API_URL}/auth/me`, { credentials: "include", cache: "no-store", signal: AbortSignal.timeout(10000) });
        const data = await response.json().catch(() => ({}));
        if (active && response.ok && data.authenticated) {
          navigate(data.user?.role === "superadmin" ? "/superadmin" : "/dashboard", { replace: true });
        }
      } catch { /* Keep login available if API is offline. */ }
    };
    check();
    window.addEventListener("pageshow", check);
    return () => { active = false; window.removeEventListener("pageshow", check); };
  }, []);

  const submitForm = async (event) => {
    event.preventDefault();
    if (loading) return;
    setError("");
    if (!email.trim() || !password) { setError("Enter your email and password."); return; }
    setLoading(true);
    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({ email: email.trim(), password }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Login failed. Please try again.");
      navigate(data.user?.role === "superadmin" ? "/superadmin" : "/dashboard", { replace: true });
    } catch (err) { setError(err.message || "Something went wrong."); }
    finally { setLoading(false); }
  };

  return (
    <main className="login-page">
      <div className="login-card">
        <div className="login-brand-panel">
          <div className="brand-logo-wrap">
            <img className="brand-logo" src="/krammer-logo.png" alt="Krammer" />
          </div>
        </div>
        <div className="login-form-panel">
          <header className="login-header">
            <h2>Welcome Back</h2>
            <p>Sign in to your Krammer account</p>
          </header>
          <form onSubmit={submitForm} noValidate>
            <Input
              label="Email Address"
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              required
            />
            <Input
              label="Password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              showPassword={showPassword}
              onTogglePassword={() => setShowPassword((v) => !v)}
              autoComplete="current-password"
              required
            />
            <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={loading}>
              {loading ? (
                <>
                  <span className="loading-spinner" aria-hidden="true" />
                  <span>Signing in...</span>
                </>
              ) : (
                "Sign In"
              )}
            </button>
            {error && <p className="status-message error" role="alert">{error}</p>}
          </form>
          <div className="security-note">
            <ShieldCheck size={16} />
            <span>Secure Authentication · Accounts are created by Krammer Admins</span>
          </div>
        </div>
      </div>
    </main>
  );
}