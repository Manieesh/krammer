import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import "../features/authentication/Login.css";
import IoTDashboard from "../features/dashboard/IoTDashboard.jsx";
import RoleManagement from "../features/administration/RoleManagement.jsx";
import { apiRequest } from "../api.js";
import { navigate } from "../navigation.js";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function Dashboard({ managementRole = "" }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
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
  }, [managementRole]);

  useEffect(() => {
    if (user?.role === "superadmin" && !user.activeOrganisationId && window.location.pathname !== "/superadmin") {
      navigate("/superadmin", { replace: true });
    }
  }, [user]);

  // Do not redirect until /auth/me has completed. While user is null, the
  // previous role check treated an unknown role as unauthorized and bounced
  // Super Admin between /superadmin and /dashboard, aborting organisation loads.
  const wrongRoleRedirectTarget = !user
    ? null
    : managementRole === "superadmin" && user.role !== "superadmin"
      ? "/dashboard"
      : managementRole === "admin" && user.role !== "admin" && !(user.role === "superadmin" && user.activeOrganisationId)
        ? (user.role === "superadmin" ? "/superadmin" : "/dashboard")
        : null;
  const wrongRoleRedirectMessage = !user
    ? ""
    : managementRole === "superadmin" && user.role !== "superadmin"
      ? "Super Admin access is required for that page."
      : managementRole === "admin" && user.role !== "admin" && !(user.role === "superadmin" && user.activeOrganisationId)
        ? (user.role === "superadmin"
            ? "Select an organisation workspace before opening Organisation Admin."
            : "Organisation Admin access is required for that page.")
        : "";
  const adminOnlyPath = ["/dashboard/manage-devices", "/dashboard/commands", "/dashboard/sms-gateway"].includes(window.location.pathname);
  const directAdminRouteRedirect = user?.role === "user" && adminOnlyPath;

  useEffect(() => {
    const target = wrongRoleRedirectTarget || (directAdminRouteRedirect ? "/dashboard" : null);
    if (!target) return;
    navigate(target, {
      replace: true,
      state: {
        routeMessage: wrongRoleRedirectMessage || "Organisation Admin access is required for that page.",
      },
    });
  }, [wrongRoleRedirectTarget, wrongRoleRedirectMessage, directAdminRouteRedirect]);

  const handleLogout = async () => {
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
          <button type="button" className="auth-return-link" onClick={() => navigate("/", { replace: true })}>Return to Login</button>
        </section>
      </main>
    );
  }

  if (managementRole) {
    if (wrongRoleRedirectTarget) return null;
    return <RoleManagement role={managementRole} user={user} onLogout={handleLogout} />;
  }
  if (directAdminRouteRedirect) return null;
  if (user.role === "superadmin" && !user.activeOrganisationId) return null;
  return <IoTDashboard user={user} onLogout={handleLogout} />;
}

export default Dashboard;
