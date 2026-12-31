import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import "../styles/Login.css";
import IoTDashboard from "./IoTDashboard";
import RoleManagement from "./RoleManagement";
import { apiRequest } from "../api.js";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function Dashboard({ managementRole = "" }) {
  const started = useRef(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
          <a className="auth-return-link" href="/">Return to Login</a>
        </section>
      </main>
    );
  }

  if (managementRole) {
    if (managementRole === "superadmin" && user.role !== "superadmin") return <p>Super Admin access required.</p>;
    if (managementRole === "admin" && user.role !== "admin") return <p>Admin access required.</p>;
    return <RoleManagement role={managementRole} user={user} onLogout={handleLogout} />;
  }
  if (user.role === "superadmin" && !user.activeOrganisationId) { window.location.replace("/superadmin"); return null; }
  return <>{user.role === "superadmin" && <div style={{position:"sticky",top:0,zIndex:1000,display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,padding:"10px 20px",background:"#10069F",color:"#fff"}}><span>Super Admin workspace · {user.name}</span><button style={{background:"#fff",color:"#10069F",border:0,borderRadius:7,padding:"8px 12px",fontWeight:700,cursor:"pointer"}} onClick={async()=>{try{await apiRequest("/management/organisation-context",{method:"DELETE",body:JSON.stringify({})});window.location.assign("/superadmin");}catch(error){window.alert(error.message);}}}>Back to Platform Control Center</button></div>}<IoTDashboard user={user} onLogout={handleLogout} />{user.role === "admin" && <a className="role-manage-users-link" href="/admin/users">Manage User Accounts</a>}</>;
}

export default Dashboard;
