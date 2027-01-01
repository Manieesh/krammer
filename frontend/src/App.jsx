import { useEffect, useState, Suspense, lazy, useCallback } from "react";
import { LoaderCircle } from "lucide-react";
import Login from "./features/authentication/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import { navigate } from "./navigation.js";

const SuperAdminDashboard = lazy(() => import("./features/administration/SuperAdminDashboard.jsx"));
const SuperAdminOrganisations = lazy(() => import("./features/administration/SuperAdminOrganisations.jsx"));
const SuperAdminAdministrators = lazy(() => import("./features/administration/SuperAdminAdministrators.jsx"));
const SuperAdminDevices = lazy(() => import("./features/administration/SuperAdminDevices.jsx"));
const SuperAdminControllers = lazy(() => import("./features/administration/SuperAdminControllers.jsx"));
const SuperAdminFeatures = lazy(() => import("./features/administration/SuperAdminFeatures.jsx"));
const SuperAdminSystem = lazy(() => import("./features/administration/SuperAdminSystem.jsx"));
const SuperAdminActivity = lazy(() => import("./features/administration/SuperAdminActivity.jsx"));
const RoleManagement = lazy(() => import("./features/administration/RoleManagement.jsx"));

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function SessionLoadingScreen({ message = "Loading..." }) {
  return (
    <main className="login-page">
      <section className="login-card auth-secondary-card dashboard-loading-card">
        <div className="auth-brand-logo"><img src="/krammer-logo.png" alt="Krammer" /></div>
        <LoaderCircle className="loading-spinner dashboard-session-spinner" size={30} aria-hidden="true" />
        <p className="dashboard-loading" role="status" aria-live="polite">{message}</p>
      </section>
    </main>
  );
}

function NotFoundPage({ homePath = "/" }) {
  return (
    <main className="error-page">
      <p className="error-brand">KRAMMER</p>
      <h1>404</h1>
      <h2>Page not found</h2>
      <p>The page you are looking for doesn't exist or may have moved.</p>
      <button type="button" className="btn btn-primary" onClick={() => navigate(homePath, { replace: true })}>
        {homePath === "/" ? "Back to login" : "Back to dashboard"}
      </button>
    </main>
  );
}

function isValidDashboardPath(pathname) {
  if (
    pathname === "/dashboard" ||
    pathname === "/dashboard/manage-devices" ||
    pathname === "/dashboard/commands" ||
    pathname === "/dashboard/sms-gateway"
  ) {
    return true;
  }
  return /^\/dashboard\/devices\/[^/]+(?:\/(configuration|alarm|controller|firmware|status))?$/.test(pathname);
}

function ProtectedShell({ pathname }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const routeGroup = pathname.startsWith("/superadmin")
    ? "superadmin"
    : pathname === "/admin/users"
      ? "admin-users"
      : "dashboard";

  const verifySession = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/auth/me`, {
        credentials: "include",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.authenticated) {
        navigate("/", {
          replace: true,
          state: { authMessage: "Your session expired. Please sign in again." },
        });
        return;
      }
      setUser(data.user);
    } catch (loadError) {
      setError(loadError.message || "We couldn't verify your session. Please sign in again.");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    verifySession();
  }, [verifySession, routeGroup]);

  const handleLogout = useCallback(async () => {
    try {
      const tokenResponse = await fetch(`${API_URL}/auth/csrf-token`, { credentials: "include" });
      const tokenData = await tokenResponse.json();
      if (!tokenResponse.ok || !tokenData.csrfToken) {
        throw new Error(tokenData.message || "Unable to start a secure request.");
      }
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
  }, []);

  useEffect(() => {
    if (loading || !user) return;
    if (routeGroup === "superadmin" && user.role !== "superadmin") {
      navigate("/dashboard", { replace: true });
      return;
    }
    if (routeGroup === "admin-users") {
      if (user.role === "user") {
        navigate("/dashboard", { replace: true });
        return;
      }
      if (user.role === "superadmin" && !user.activeOrganisationId) {
        navigate("/superadmin", { replace: true });
        return;
      }
    }
    if (routeGroup === "dashboard" && user.role === "superadmin" && !user.activeOrganisationId) {
      navigate("/superadmin", { replace: true });
    }
  }, [loading, user, routeGroup]);

  if (loading) {
    return <SessionLoadingScreen message="Checking your secure session..." />;
  }

  if (!user) {
    return (
      <main className="login-page">
        <section className="login-card auth-secondary-card dashboard-loading-card">
          <div className="auth-brand-logo"><img src="/krammer-logo.png" alt="Krammer" /></div>
          <p className="status-message error" role="alert">{error || "Please sign in again."}</p>
          <button type="button" className="auth-return-link" onClick={() => navigate("/", { replace: true })}>
            Return to Login
          </button>
        </section>
      </main>
    );
  }

  if (routeGroup === "superadmin") {
    if (user.role !== "superadmin") return null;
    const renderSuperAdminPage = () => {
      switch (pathname) {
        case "/superadmin":
          return <SuperAdminDashboard user={user} onLogout={handleLogout} />;
        case "/superadmin/organisations":
          return <SuperAdminOrganisations user={user} onLogout={handleLogout} />;
        case "/superadmin/administrators":
          return <SuperAdminAdministrators user={user} onLogout={handleLogout} />;
        case "/superadmin/devices":
          return <SuperAdminDevices user={user} onLogout={handleLogout} />;
        case "/superadmin/controllers":
          return <SuperAdminControllers user={user} onLogout={handleLogout} />;
        case "/superadmin/features":
          return <SuperAdminFeatures user={user} onLogout={handleLogout} />;
        case "/superadmin/system":
          return <SuperAdminSystem user={user} onLogout={handleLogout} />;
        case "/superadmin/activity":
          return <SuperAdminActivity user={user} onLogout={handleLogout} />;
        default:
          return <NotFoundPage homePath="/superadmin" />;
      }
    };
    return <Suspense fallback={<SessionLoadingScreen />}>{renderSuperAdminPage()}</Suspense>;
  }

  if (routeGroup === "admin-users") {
    if (user.role === "user" || (user.role === "superadmin" && !user.activeOrganisationId)) {
      return null;
    }
    return (
      <Suspense fallback={<SessionLoadingScreen />}>
        <RoleManagement role="admin" user={user} onLogout={handleLogout} />
      </Suspense>
    );
  }

  if (user.role === "superadmin" && !user.activeOrganisationId) {
    return null;
  }

  if (!isValidDashboardPath(pathname)) {
    return <NotFoundPage homePath="/dashboard" />;
  }

  return <Dashboard authenticatedUser={user} onAuthenticatedLogout={handleLogout} />;
}

function App() {
  const [pathname, setPathname] = useState(window.location.pathname);

  useEffect(() => {
    const updatePath = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", updatePath);
    return () => window.removeEventListener("popstate", updatePath);
  }, []);

  const isSuperAdminRoute = pathname === "/superadmin" || pathname.startsWith("/superadmin/");
  const isDashboardRoute = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const isAdminUsersRoute = pathname === "/admin/users";
  const isLoginRoute = pathname === "/" || pathname === "/login";

  if (isSuperAdminRoute || isDashboardRoute || isAdminUsersRoute) {
    return <ProtectedShell pathname={pathname} />;
  }

  if (isLoginRoute) return <Login />;

  return <NotFoundPage homePath="/" />;
}

export default App;
