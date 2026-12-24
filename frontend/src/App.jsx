import { useEffect, useState } from "react";
import Login from "./pages/Login";
import VerifyEmail from "./pages/VerifyEmail";
import ResetPassword from "./pages/ResetPassword";
import Dashboard from "./pages/Dashboard";

function App() {
  const [pathname, setPathname] = useState(window.location.pathname);

  useEffect(() => {
    const updatePath = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", updatePath);
    return () => window.removeEventListener("popstate", updatePath);
  }, []);

  if (pathname === "/verify-email") return <VerifyEmail />;
  if (pathname === "/reset-password") return <ResetPassword />;
  if (pathname === "/dashboard") return <Dashboard />;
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
      <a
        href="/"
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
      </a>
    </main>
  );
}

export default App;
