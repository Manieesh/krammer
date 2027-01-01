import { useEffect, useState, Suspense, lazy } from "react";
import Login from "./features/authentication/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import { navigate } from "./navigation.js";

const SuperAdminDashboard = lazy(() => import("./features/administration/SuperAdminDashboard.jsx"));
const SuperAdminOrganisations = lazy(() => import("./features/administration/SuperAdminOrganisations.jsx"));
const SuperAdminAdministrators = lazy(() => import("./features/administration/SuperAdminAdministrators.jsx"));
const SuperAdminPlaceholder = lazy(() => import("./features/administration/SuperAdminPlaceholder.jsx"));

function App() {
  const [pathname, setPathname] = useState(window.location.pathname);

  useEffect(() => {
    const updatePath = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", updatePath);
    return () => window.removeEventListener("popstate", updatePath);
  }, []);

  const isSuperAdminRoute = pathname.startsWith("/superadmin");
  const isDashboardRoute = pathname.startsWith("/dashboard");
  const isLoginRoute = pathname === "/" || pathname === "/login";

  if (isSuperAdminRoute) {
    if (pathname === "/superadmin/organisations") return <SuperAdminOrganisations />;
    if (pathname === "/superadmin/administrators") return <SuperAdminAdministrators />;
    if (pathname === "/superadmin") return <SuperAdminDashboard />;
    return <SuperAdminPlaceholder />;
  }

  if (isDashboardRoute) {
    return <Dashboard />;
  }

  if (isLoginRoute) return <Login />;

  return (
    <Suspense fallback={<div className="page-loading"><div className="loading-spinner" /><p>Loading...</p></div>}>
      <main className="error-page">
        <p className="error-brand">KRAMMER</p>
        <h1>404</h1>
        <h2>Page not found</h2>
        <p>The page you are looking for doesn't exist or may have moved.</p>
        <button type="button" className="btn btn-primary" onClick={() => navigate("/", { replace: true })}>Back to login</button>
      </main>
    </Suspense>
  );
}

export default App;