import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import IoTDashboard from "../features/dashboard/IoTDashboard.jsx";
import { navigate } from "../navigation.js";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function Dashboard({ managementRole = "", authenticatedUser = null, onAuthenticatedLogout = null }) {
  const [user, setUser] = useState(authenticatedUser);
  const [loading, setLoading] = useState(!authenticatedUser);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authenticatedUser) {
      setUser(authenticatedUser);
      setLoading(false);
      return undefined;
    }
    let active = true;
    const loadCurrentUser = async () => {
      setLoading(true);
      setError("");
      setUser(null);
      try {
        const response = await fetch(`${API_URL}/auth/me`, { credentials: "include", cache: "no-store", signal: AbortSignal.timeout(15000) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.authenticated) {
          if (active) navigate("/", {
            replace: true,
            state: { authMessage: "Your session expired. Please sign in again." },
          });
          return;
        }
        if (active) setUser(data.user);
      } catch (loadError) {
        if (active) setError(loadError.message || "We couldn't verify your session. Please sign in again.");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadCurrentUser();
    return () => { active = false; };
  }, [managementRole, authenticatedUser]);

  useEffect(() => {
    if (user?.role === "superadmin" && !user.activeOrganisationId && window.location.pathname !== "/superadmin") {
      navigate("/superadmin", { replace: true });
    }
  }, [user]);

  const handleLogout = onAuthenticatedLogout || (async () => {
    try {
      const tokenResponse = await fetch(`${API_URL}/auth/csrf-token`, { credentials: "include" });
      const tokenData = await tokenResponse.json();
      if (!tokenResponse.ok || !tokenData.csrfToken) throw new Error(tokenData.message || "Unable to start a secure request.");
      const response = await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": tokenData.csrfToken },
        body: JSON.stringify({}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to sign out.");
      window.location.replace("/");
    } catch (logoutError) {
      window.alert(logoutError.message || "Unable to sign out. Please try again.");
    }
  });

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
          <button type="button" className="auth-return-link" onClick={() => navigate("/", { replace: true })}>Return to Login</button>
        </section>
      </main>
    );
  }

  // Superadmin with active workspace goes to IoTDashboard (organisation workspace)
  // Superadmin without workspace should be redirected to /superadmin (handled above)
  if (user.role === "superadmin" && !user.activeOrganisationId) {
    return null; // Will be redirected by useEffect above
  }

  // Admin and User roles (and superadmin with workspace) use IoTDashboard
  // IoTDashboard handles role-based feature restrictions internally
  return <IoTDashboard user={user} onLogout={handleLogout} />;
}

export default Dashboard;