import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, ShieldCheck, RefreshCw } from "lucide-react";
import InputField from "../components/InputField";
import "../styles/Login.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function getCsrfToken() {
  const response = await fetch(`${API_URL}/auth/csrf-token`, { credentials: "include" });
  const data = await response.json();
  if (!response.ok || !data.csrfToken) throw new Error(data.message || "Unable to start a secure request.");
  return data.csrfToken;
}

function LoadingContent({ children }) {
  return <span className="button-loading-content" role="status" aria-live="polite"><LoaderCircle className="loading-spinner" size={17} aria-hidden="true" /><span>{children}</span></span>;
}

function Login() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [registerMode, setRegisterMode] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [password, setPassword] = useState("");
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [captcha, setCaptcha] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [captchaLoading, setCaptchaLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    setCaptchaAnswer("");
    try {
      const response = await fetch(`${API_URL}/auth/captcha`, { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to load CAPTCHA.");
      setCaptcha(data.challenge);
    } catch (error) {
      setMessage(error.message || "Unable to load CAPTCHA.");
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const redirectIfAuthenticated = async () => {
      try {
        const response = await fetch(`${API_URL}/auth/me`, {
          credentials: "include",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (active && response.ok && data.authenticated) {
          window.location.replace("/dashboard");
        }
      } catch {
        // Keep the login page available when the session check cannot reach the API.
      }
    };

    redirectIfAuthenticated();
    loadCaptcha();

    // Browsers may restore this page from the back-forward cache without
    // remounting React. Re-check the session when that happens.
    const handlePageShow = () => redirectIfAuthenticated();
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      active = false;
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [loadCaptcha]);

  const submitForm = async (event) => {
    event.preventDefault();
    if (loading) return;
    setMessage("");
    if (!email.trim() || !password || (registerMode && !name.trim())) {
      setMessageType("error");
      setMessage(registerMode ? "Enter your name, email and password." : "Enter your email and password.");
      return;
    }
    if (registerMode && password !== confirmPassword) {
      setMessageType("error");
      setMessage("Passwords do not match.");
      return;
    }
    if (!registerMode && !captchaAnswer.trim()) {
      setMessageType("error");
      setMessage("Enter the CAPTCHA answer.");
      return;
    }
    setLoading(true);
    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch(`${API_URL}/auth/${registerMode ? "register" : "login"}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify(registerMode
          ? { name: name.trim(), email: email.trim(), password }
          : { email: email.trim(), password, captchaAnswer: captchaAnswer.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || (registerMode ? "Account creation failed." : "Login failed. Please try again."));
      window.location.assign("/dashboard");
    } catch (error) {
      setMessageType("error");
      setMessage(error.message || "Something went wrong.");
      if (!registerMode) await loadCaptcha();
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-card">
        <aside className="login-brand-panel">
          <div className="brand-logo-wrap"><img className="brand-logo" src="/krammer-logo.png" alt="Krammer" /></div>
        </aside>
        <div className="login-form-panel">
          <header className="login-header">
            <h2>{registerMode ? "Create Your Account" : "Welcome Back!"}</h2>
            <p>{registerMode ? "Create an organisation workspace on Krammer" : "Sign in to your Krammer account"}</p>
          </header>
          <form onSubmit={submitForm} noValidate>
            {registerMode && <InputField label="Full Name" type="text" placeholder="Enter your name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />}
            <InputField label="Email Address" type="email" placeholder="Enter your email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" />
            <InputField label="Password" type="password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} showPassword={showPassword} onTogglePassword={() => setShowPassword((value) => !value)} autoComplete="current-password" />
            {registerMode ? (
              <InputField label="Confirm Password" type="password" placeholder="Re-enter your password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" />
            ) : <div className="captcha-panel">
              <div className="captcha-heading"><strong>Security Check</strong><button type="button" className="captcha-refresh" onClick={loadCaptcha} disabled={captchaLoading || loading} aria-label="Refresh CAPTCHA"><RefreshCw size={15} /></button></div>
              <div className="captcha-question" aria-live="polite">{captchaLoading ? "Loading CAPTCHA…" : captcha ? captcha.question : "CAPTCHA unavailable"}</div>
              <input className="captcha-input" type="text" inputMode="numeric" autoComplete="off" maxLength="3" placeholder="Enter the answer" value={captchaAnswer} onChange={(event) => setCaptchaAnswer(event.target.value.replace(/[^0-9]/g, ""))} aria-label="CAPTCHA answer" />
            </div>}
            <button type="submit" className="login-button" disabled={loading || (!registerMode && (captchaLoading || !captcha))}>{loading ? <LoadingContent>{registerMode ? "CREATING ACCOUNT..." : "LOGGING IN..."}</LoadingContent> : registerMode ? "CREATE ACCOUNT" : "LOGIN"}</button>
            <button type="button" className="text-action" onClick={() => { setRegisterMode((value) => !value); setPassword(""); setConfirmPassword(""); setMessage(""); }}>{registerMode ? "Already have an account? Login" : "Create Account"}</button>
            {message && <p className={`status-message ${messageType}`} role="alert">{message}</p>}
          </form>
          <div className="security-note"><ShieldCheck size={15} /><span>Secure Authentication</span></div>
        </div>
      </section>
    </main>
  );
}

export default Login;
