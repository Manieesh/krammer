import { useEffect, useState } from "react";
import { LoaderCircle, ShieldCheck } from "lucide-react";
import InputField from "../components/InputField";
import { navigate } from "../navigation.js";
import "../styles/Login.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
async function getCsrfToken() {
  const response = await fetch(`${API_URL}/auth/csrf-token`, { credentials: "include", signal: AbortSignal.timeout(15000) });
  const data = await response.json();
  if (!response.ok || !data.csrfToken) throw new Error(data.message || "Unable to start a secure request.");
  return data.csrfToken;
}
function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const authMessage = window.history.state?.authMessage;
    if (authMessage) setMessage(authMessage);
    const check = async () => {
      try {
        const response = await fetch(`${API_URL}/auth/me`, { credentials: "include", cache: "no-store", signal: AbortSignal.timeout(10000) });
        const data = await response.json().catch(() => ({}));
        if (active && response.ok && data.authenticated) navigate(data.user?.role === "superadmin" ? "/superadmin" : "/dashboard", { replace: true });
      } catch { /* Keep login available if API is offline. */ }
    };
    check();
    window.addEventListener("pageshow", check);
    return () => { active = false; window.removeEventListener("pageshow", check); };
  }, []);

  const submitForm = async (event) => {
    event.preventDefault();
    if (loading) return;
    setMessage("");
    if (!email.trim() || !password) { setMessage("Enter your email and password."); return; }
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
    } catch (error) { setMessage(error.message || "Something went wrong."); }
    finally { setLoading(false); }
  };

  return (
    <main className="login-page">
      <section className="login-card">
        <aside className="login-brand-panel"><div className="brand-logo-wrap"><img className="brand-logo" src="/krammer-logo.png" alt="Krammer" /></div></aside>
        <div className="login-form-panel">
          <header className="login-header"><h2>Welcome Back!</h2><p>Sign in to your Krammer account</p></header>
          <form onSubmit={submitForm} noValidate>
            <InputField label="Email Address" type="email" placeholder="Enter your email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" />
            <InputField label="Password" type="password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} showPassword={showPassword} onTogglePassword={() => setShowPassword((value) => !value)} autoComplete="current-password" />
            <button type="submit" className="login-button" disabled={loading}>{loading ? <span className="button-loading-content"><LoaderCircle className="loading-spinner" size={17} /><span>LOGGING IN...</span></span> : "LOGIN"}</button>
            {message && <p className="status-message error" role="alert">{message}</p>}
          </form>
          <div className="security-note"><ShieldCheck size={15} /><span>Secure Authentication · Accounts are created by Krammer Admins</span></div>
        </div>
      </section>
    </main>
  );
}
export default Login;
