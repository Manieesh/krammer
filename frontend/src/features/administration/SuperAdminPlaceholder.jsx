import { useState } from "react";
import { navigate } from "../../navigation.js";
import { Card, Button } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

const pages = {
  administrators: { title: "Administrator Management", desc: "Manage platform administrators across all organisations", icon: "👥" },
  devices: { title: "All Devices", desc: "View and manage devices across all organisations", icon: "📱" },
  controllers: { title: "Controller Management", desc: "Global controller configuration and monitoring", icon: "⚙️" },
  features: { title: "Feature Status", desc: "Platform-wide feature implementation status", icon: "✓" },
  system: { title: "System Configuration", desc: "Global platform settings and configuration", icon: "🔧" },
  activity: { title: "Platform Activity", desc: "Audit log and activity monitoring across the platform", icon: "📋" },
};

export default function SuperAdminPlaceholder({ user, onLogout }) {
  const [pathname] = useState(window.location.pathname);
  const pageKey = pathname.replace("/superadmin/", "") || "overview";
  const page = pages[pageKey] || { title: "Platform Control Center", desc: "Global platform administration", icon: "📊" };

  return (
    <SharedLayout user={user} onLogout={onLogout} currentPage={pageKey} workspaceName={null}>
      <div className="superadmin-placeholder">
        <header className="page-header">
          <div>
            <h1 className="page-title">{page.title}</h1>
            <p className="page-subtitle">{page.desc}</p>
          </div>
        </header>

        <Card className="placeholder-card">
          <div className="placeholder-content">
            <div className="placeholder-icon" aria-hidden="true">{page.icon}</div>
            <h2>{page.title}</h2>
            <p>{page.desc}</p>
            <p className="placeholder-note">This section is under development. Full functionality will be available in a future release.</p>
            <Button onClick={() => navigate("/superadmin", { replace: true })}>Back to Overview</Button>
          </div>
        </Card>
      </div>
    </SharedLayout>
  );
}