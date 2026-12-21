import { useEffect, useRef, useState } from "react";
import { LogOut, ShieldCheck, UserRound } from "lucide-react";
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

function Dashboard() {
  const started = useRef(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const loadCurrentUser = async () => {
      try {
        const response = await fetch(`${API_URL}/auth/me`, {
          credentials: "include",
        });
        const data = await response.json();

        if (!response.ok || !data.authenticated) {
          window.location.replace("/");
          return;
        }

        setUser(data.user);
      } catch {
        setError("We couldn't verify your session. Please sign in again.");
      } finally {
        setLoading(false);
      }
    };

    loadCurrentUser();
  }, []);

  const handleLogout = async () => {
    setLoggingOut(true);
    setError("");

    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
        headers: { "X-CSRF-Token": csrfToken },
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to log out. Please try again.");
      }

      window.location.replace("/");
    } catch (logoutError) {
      setError(logoutError.message || "Unable to log out. Please try again.");
      setLoggingOut(false);
    }
  };

  if (loading) {
    return (
      <main className="login-page">
        <section className="login-card auth-secondary-card">
          <h1 className="brand-name">Krammer</h1>
          <p className="dashboard-loading">Checking your secure session...</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="login-page">
        <section className="login-card auth-secondary-card">
          <h1 className="brand-name">Krammer</h1>
          <p className="status-message error">{error || "Please sign in again."}</p>
          <a className="auth-return-link" href="/">Return to Login</a>
        </section>
      </main>
    );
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
          <span className="dashboard-verified">
            <ShieldCheck size={15} />
            Email verified
          </span>
        </div>

        {error && <p className="status-message error" role="alert">{error}</p>}

        <button className="login-button dashboard-logout" onClick={handleLogout} disabled={loggingOut}>
          <LogOut size={16} />
          {loggingOut ? "SIGNING OUT..." : "SIGN OUT"}
        </button>

        <div className="security-note">
          <ShieldCheck size={15} />
          <span>Protected Krammer Session</span>
        </div>
      </section>
    </main>
  );
}

export default Dashboard;
