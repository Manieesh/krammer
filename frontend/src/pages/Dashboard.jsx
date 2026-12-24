import { useEffect, useRef, useState } from "react";
import { LoaderCircle, LogOut, ShieldCheck, UserRound } from "lucide-react";
import "../styles/Login.css";
import IoTDashboard from "./IoTDashboard";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function getCsrfToken() {
  const response = await fetch(`${API_URL}/auth/csrf-token`, { credentials: "include" });
  const data = await response.json();
  if (!response.ok || !data.csrfToken) throw new Error(data.message || "Unable to start a secure request.");
  return data.csrfToken;
}

async function securePost(path) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${API_URL}/auth/${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify({}),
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
  const [showIoT, setShowIoT] = useState(false);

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
      } catch (loadError) {
        setError(loadError.message || "We couldn't verify your session. Please sign in again.");
      } finally {
        setLoading(false);
      }
    };
    loadCurrentUser();
  }, []);

  const handleLogout = async () => {
    if (loggingOut) return;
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
    return (
      <main className="login-page">
        <section className="login-card auth-secondary-card dashboard-loading-card">
          <div className="auth-brand-logo"><img src="/krammer-logo.png" alt="Krammer" /></div>
          <LoaderCircle className="loading-spinner dashboard-session-spinner" size={30} aria-hidden="true" />
          <p className="dashboard-loading" role="status" aria-live="polite">Checking your secure session...</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="login-page">
        <section className="login-card auth-secondary-card dashboard-loading-card">
          <div className="auth-brand-logo"><img src="/krammer-logo.png" alt="Krammer" /></div>
          <p className="status-message error" role="alert">{error || "Please sign in again."}</p>
          <a className="auth-return-link" href="/">Return to Login</a>
        </section>
      </main>
    );
  }

  if (showIoT) return <IoTDashboard onExit={() => setShowIoT(false)} />;

  return (
    <main className="login-page">
      <section className="login-card dashboard-card">
        <header className="login-header">
          <div className="auth-brand-logo"><img src="/krammer-logo.png" alt="Krammer" /></div>
          <div className="dashboard-avatar"><UserRound size={30} /></div>
          <h2>Welcome, {user.name}!</h2>
          <p>You are securely signed in to your account.</p>
        </header>
        <div className="dashboard-account">
          <span className="dashboard-field-label">ACCOUNT EMAIL</span>
          <strong>{user.email}</strong>
          <span className="dashboard-verified"><ShieldCheck size={15} />Email verified</span>
        </div>
        {error && <p className="status-message error" role="alert">{error}</p>}
        <button className="login-button" onClick={() => setShowIoT(true)} style={{ marginTop: 18 }}>
          OPEN IOT DEVICE DASHBOARD
        </button>
        <button className="login-button dashboard-logout" onClick={handleLogout} disabled={loggingOut}>
          {loggingOut ? (
            <span className="button-loading-content" role="status" aria-live="polite">
              <LoaderCircle className="loading-spinner" size={17} aria-hidden="true" />
              <span>SIGNING OUT...</span>
            </span>
          ) : (
            <><LogOut size={16} />SIGN OUT</>
          )}
        </button>
        <div className="security-note"><ShieldCheck size={15} /><span>Protected Krammer Session</span></div>
      </section>
    </main>
  );
}

export default Dashboard;
