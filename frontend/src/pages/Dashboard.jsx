import { useEffect, useRef, useState } from "react";
import { Copy, LogOut, ShieldCheck, UserRound } from "lucide-react";
import "../styles/Login.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function getCsrfToken() {
  const response = await fetch(`${API_URL}/auth/csrf-token`, { credentials: "include" });
  const data = await response.json();
  if (!response.ok || !data.csrfToken) throw new Error(data.message || "Unable to start a secure request.");
  return data.csrfToken;
}

async function securePost(path, body = {}) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${API_URL}/auth/${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "The request could not be completed.");
  return data;
}

function Dashboard() {
  const started = useRef(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const [securityMessage, setSecurityMessage] = useState("");
  const [securityError, setSecurityError] = useState("");
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const loadCurrentUser = async () => {
      try {
        const response = await fetch(`${API_URL}/auth/me`, { credentials: "include" });
        const data = await response.json();
        if (!response.ok || !data.authenticated) {
          window.location.replace("/");
          return;
        }
        setUser(data.user);
        const statusResponse = await fetch(`${API_URL}/auth/2fa/status`, { credentials: "include" });
        const statusData = await statusResponse.json();
        if (!statusResponse.ok) throw new Error(statusData.message || "Unable to load 2FA status.");
        setTwoFactorEnabled(Boolean(statusData.enabled));
      } catch (loadError) {
        setError(loadError.message || "We couldn't verify your session. Please sign in again.");
      } finally {
        setLoading(false);
      }
    };
    loadCurrentUser();
  }, []);

  const handleSetup = async () => {
    setWorking(true);
    setSecurityError("");
    setSecurityMessage("");
    try {
      const data = await securePost("2fa/setup");
      setSetup(data);
      setRecoveryCodes([]);
      setCode("");
    } catch (actionError) {
      setSecurityError(actionError.message);
    } finally {
      setWorking(false);
    }
  };

  const handleEnable = async (event) => {
    event.preventDefault();
    setWorking(true);
    setSecurityError("");
    setSecurityMessage("");
    try {
      const data = await securePost("2fa/enable", { code: code.trim() });
      setTwoFactorEnabled(true);
      setRecoveryCodes(data.recoveryCodes || []);
      setSetup(null);
      setCode("");
      setSecurityMessage(data.message || "Two-factor authentication enabled.");
    } catch (actionError) {
      setSecurityError(actionError.message);
    } finally {
      setWorking(false);
    }
  };

  const handleDisable = async (event) => {
    event.preventDefault();
    setWorking(true);
    setSecurityError("");
    setSecurityMessage("");
    try {
      const data = await securePost("2fa/disable", { code: code.trim() });
      setTwoFactorEnabled(false);
      setSetup(null);
      setRecoveryCodes([]);
      setCode("");
      setSecurityMessage(data.message || "Two-factor authentication disabled.");
    } catch (actionError) {
      setSecurityError(actionError.message);
    } finally {
      setWorking(false);
    }
  };

  const copyRecoveryCodes = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setSecurityMessage("Recovery codes copied. Store them somewhere safe.");
    } catch {
      setSecurityError("Clipboard access was unavailable. Please copy the codes manually.");
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    setError("");
    try {
      await securePost("logout");
      window.location.replace("/");
    } catch (logoutError) {
      setError(logoutError.message || "Unable to log out. Please try again.");
      setLoggingOut(false);
    }
  };

  if (loading) {
    return <main className="login-page"><section className="login-card auth-secondary-card"><h1 className="brand-name">Krammer</h1><p className="dashboard-loading">Checking your secure session...</p></section></main>;
  }

  if (!user) {
    return <main className="login-page"><section className="login-card auth-secondary-card"><h1 className="brand-name">Krammer</h1><p className="status-message error">{error || "Please sign in again."}</p><a className="auth-return-link" href="/">Return to Login</a></section></main>;
  }

  return (
    <main className="login-page">
      <section className="login-card dashboard-card">
        <header className="login-header">
          <h1 className="brand-name">Krammer</h1>
          <div className="dashboard-avatar"><UserRound size={30} /></div>
          <h2>Welcome, {user.name}!</h2>
          <p>You are securely signed in to your account.</p>
        </header>

        <div className="dashboard-account">
          <span className="dashboard-field-label">ACCOUNT EMAIL</span>
          <strong>{user.email}</strong>
          <span className="dashboard-verified"><ShieldCheck size={15} />Email verified</span>
        </div>

        <section className="two-factor-panel">
          <div className="two-factor-heading">
            <ShieldCheck size={20} />
            <div><h3>Two-Factor Authentication</h3><p>Add an extra layer of security to your account.</p></div>
          </div>
          <p className={twoFactorEnabled ? "two-factor-status enabled" : "two-factor-status"}>
            {twoFactorEnabled ? "2FA is enabled" : "2FA is not enabled"}
          </p>

          {!twoFactorEnabled && !setup && (
            <button className="login-button" onClick={handleSetup} disabled={working}>
              {working ? "PREPARING..." : "SET UP AUTHENTICATOR"}
            </button>
          )}

          {setup && !twoFactorEnabled && (
            <div className="two-factor-setup">
              <p className="two-factor-instruction">1. Scan this QR code using Google Authenticator or Microsoft Authenticator.</p>
              <img className="two-factor-qr" src={setup.qrCodeDataUrl} alt="Authenticator setup QR code" />
              <p className="two-factor-instruction">If you cannot scan it, enter this setup key manually:</p>
              <code className="two-factor-key">{setup.manualEntryKey}</code>
              <form onSubmit={handleEnable}>
                <label className="input-label" htmlFor="enable-2fa-code">2. Enter the six-digit code from your app</label>
                <input id="enable-2fa-code" className="two-factor-code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" />
                <button className="login-button" type="submit" disabled={working || code.length !== 6}>{working ? "VERIFYING..." : "VERIFY AND ENABLE 2FA"}</button>
              </form>
            </div>
          )}

          {twoFactorEnabled && (
            <form className="two-factor-disable-form" onSubmit={handleDisable}>
              <label className="input-label" htmlFor="disable-2fa-code">Enter an authenticator code or unused recovery code to disable 2FA</label>
              <input id="disable-2fa-code" className="two-factor-code-input" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().slice(0, 19))} placeholder="Authenticator or recovery code" autoComplete="one-time-code" />
              <button className="two-factor-disable-button" type="submit" disabled={working || !code.trim()}>{working ? "PROCESSING..." : "DISABLE 2FA"}</button>
            </form>
          )}

          {securityError && <p className="status-message error" role="alert">{securityError}</p>}
          {securityMessage && <p className="status-message success" role="status">{securityMessage}</p>}

          {recoveryCodes.length > 0 && (
            <div className="recovery-codes">
              <strong>Save your recovery codes</strong>
              <p>Each code can be used once. They will not be shown again.</p>
              <div className="recovery-code-list">{recoveryCodes.map((item) => <code key={item}>{item}</code>)}</div>
              <button className="text-action recovery-copy" type="button" onClick={copyRecoveryCodes}><Copy size={14} /> Copy recovery codes</button>
            </div>
          )}
        </section>

        {error && <p className="status-message error" role="alert">{error}</p>}
        <button className="login-button dashboard-logout" onClick={handleLogout} disabled={loggingOut}>
          <LogOut size={16} />{loggingOut ? "SIGNING OUT..." : "SIGN OUT"}
        </button>
        <div className="security-note"><ShieldCheck size={15} /><span>Protected Krammer Session</span></div>
      </section>
    </main>
  );
}

export default Dashboard;
