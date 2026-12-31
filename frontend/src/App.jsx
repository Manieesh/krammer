import { useEffect, useState } from "react";
import Login from "./features/authentication/Login.jsx";
import Dashboard from "./pages/Dashboard";
import { navigate } from "./navigation.js";

function App() {
  const [pathname, setPathname] = useState(window.location.pathname);

  useEffect(() => {
    const updatePath = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", updatePath);
    return () => window.removeEventListener("popstate", updatePath);
  }, []);

  if (pathname === "/superadmin") return <Dashboard managementRole="superadmin" />;
  if (pathname === "/admin/users") return <Dashboard managementRole="admin" />;
  if (["/dashboard", "/dashboard/manage-devices", "/dashboard/commands", "/dashboard/sms-gateway"].includes(pathname) || /^\/dashboard\/devices\/[^/]+(?:\/(?:configuration|alarm|controller|firmware))?$/.test(pathname)) return <Dashboard />;
  if (pathname === "/" || pathname === "/login") return <Login />;

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeContent: "center",
        justifyItems: "center",
        gap: "12px",
        padding: "24px",
        textAlign: "center",
        color: "#172033",
      }}
    >
      <p style={{ color: "#10069F", fontSize: "14px", fontWeight: 700 }}>KRAMMER</p>
      <h1 style={{ fontSize: "clamp(48px, 10vw, 80px)", lineHeight: 1 }}>404</h1>
      <h2>Page not found</h2>
      <p>The page you are looking for doesn't exist or may have moved.</p>
      <button
        type="button"
        onClick={() => navigate("/", { replace: true })}
        style={{
          marginTop: "8px",
          padding: "12px 20px",
          borderRadius: "8px",
          background: "#10069F",
          color: "#fff",
          fontWeight: 700,
        }}
      >
        Back to login
      </button>
    </main>
  );
}

export default App;
