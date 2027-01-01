import { useState, useCallback } from "react";
import { apiRequest } from "../api.js";
import { navigate } from "../navigation.js";
import { UserMenu } from "../components/ui";
import "../styles/SharedLayout.css";

const NAV_ITEMS = {
  superadmin: [
    { id: "overview", label: "Global Overview", icon: "📊", path: "/superadmin" },
    { id: "organisations", label: "Organisations", icon: "🏢", path: "/superadmin/organisations" },
    { id: "administrators", label: "Administrators", icon: "👥", path: "/superadmin/administrators" },
    { id: "devices", label: "All Devices", icon: "📱", path: "/superadmin/devices" },
    { id: "controllers", label: "Controller Mgmt", icon: "⚙️", path: "/superadmin/controllers" },
    { id: "features", label: "Feature Status", icon: "✓", path: "/superadmin/features" },
    { id: "system", label: "System Config", icon: "🔧", path: "/superadmin/system" },
    { id: "activity", label: "Platform Activity", icon: "📋", path: "/superadmin/activity" },
  ],
  admin: [
    { id: "dashboard", label: "Dashboard", icon: "📊", path: "/dashboard" },
    { id: "manage-devices", label: "Manage Devices", icon: "📱", path: "/dashboard/manage-devices" },
    { id: "commands", label: "Command History", icon: "📋", path: "/dashboard/commands" },
    { id: "gateway", label: "SMS Gateway", icon: "📡", path: "/dashboard/sms-gateway" },
    { id: "users", label: "User Accounts", icon: "👥", path: "/admin/users" },
  ],
  user: [
    { id: "dashboard", label: "Dashboard", icon: "📊", path: "/dashboard" },
    { id: "devices", label: "My Devices", icon: "📱", path: "/dashboard" },
    { id: "commands", label: "Command History", icon: "📋", path: "/dashboard/commands" },
  ],
};

function getNavItems(role, hasWorkspace, inWorkspaceRoute) {
  if (role === "superadmin") {
    if (hasWorkspace && inWorkspaceRoute) {
      return NAV_ITEMS.admin;
    }
    return hasWorkspace
      ? [{ id: "workspace", label: "Organisation Workspace", icon: "🏢", path: "/dashboard" }, ...NAV_ITEMS.superadmin]
      : NAV_ITEMS.superadmin;
  }
  return NAV_ITEMS[role] || [];
}

export default function SharedLayout({ user, onLogout, currentPage, onNavigate, workspaceName, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const isSuperAdmin = user?.role === "superadmin";
  const isAdmin = user?.role === "admin";
  const hasActiveWorkspace = isSuperAdmin
    ? Boolean(user?.activeOrganisationId)
    : isAdmin
      ? Boolean(user?.organisationId)
      : false;
  const inWorkspaceRoute =
    typeof window !== "undefined" &&
    (window.location.pathname.startsWith("/dashboard") || window.location.pathname.startsWith("/admin"));

  const navItems = getNavItems(user?.role, hasActiveWorkspace, inWorkspaceRoute);

  const handleNavClick = useCallback(async (item) => {
    setSidebarOpen(false);
    if (item.id === "workspace-exit" && isSuperAdmin && hasActiveWorkspace) {
      try {
        await apiRequest("/management/organisation-context", {
          method: "DELETE",
          body: JSON.stringify({}),
        });
        window.location.assign("/superadmin");
        return;
      } catch (error) {
        window.alert(error.message || "Unable to return to the Platform Control Center.");
        return;
      }
    }
    if (item.path && (item.path.startsWith("/dashboard") || item.path.startsWith("/admin")) && onNavigate) {
      onNavigate(item.id);
      return;
    }
    if (item.path) {
      navigate(item.path);
    }
  }, [isSuperAdmin, hasActiveWorkspace, onNavigate]);

  const handleLogout = useCallback(() => {
    if (window.confirm("Sign out of Krammer?")) {
      onLogout();
    }
  }, [onLogout]);

  const isActive = (itemId) => {
    if (itemId === "workspace") return false;
    return currentPage === itemId;
  };

  return (
    <div className="shared-layout">
      <header className="shared-layout-header">
        <div className="shared-layout-brand">
          <img src="/krammer-k-logo.webp" alt="Krammer" />
          <div>
            <strong>KRAMMER</strong>
            <span>DEVICE MANAGEMENT</span>
          </div>
        </div>
        <div className="shared-layout-header-actions">
          {isSuperAdmin && hasActiveWorkspace && (
            <>
              <span className="shared-layout-workspace">Super Admin Workspace</span>
              <button
                type="button"
                className="shared-layout-workspace-back"
                onClick={() => handleNavClick({ id: "workspace-exit" })}
              >
                Platform Control Center
              </button>
            </>
          )}
          <UserMenu
            user={user}
            workspaceName={workspaceName}
            role={user?.role}
            onLogout={handleLogout}
          />
          <button
            type="button"
            className="shared-layout-menu-toggle"
            aria-expanded={sidebarOpen}
            aria-controls="shared-layout-side-navigation"
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              {sidebarOpen ? (
                <line x1="18" y1="6" x2="6" y2="18" />
              ) : (
                <line x1="3" y1="12" x2="21" y2="12" />
              )}
              {sidebarOpen ? (
                <line x1="6" y1="18" x2="18" y2="6" />
              ) : (
                <>
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </>
              )}
            </svg>
            <span className="sr-only">{sidebarOpen ? "Close menu" : "Open menu"}</span>
          </button>
        </div>
      </header>
      <nav
        id="shared-layout-side-navigation"
        className={`shared-layout-side-navigation${sidebarOpen ? " is-open" : ""}`}
        aria-label="Main navigation"
      >
        <div className="sidebar-nav">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`sidebar-nav-item ${isActive(item.id) ? "active" : ""}`}
              onClick={() => handleNavClick(item)}
              aria-current={isActive(item.id) ? "page" : undefined}
            >
              <span className="sidebar-nav-icon" aria-hidden="true">{item.icon}</span>
              <span className="sidebar-nav-label">{item.label}</span>
            </button>
          ))}
        </div>
      </nav>
      <main className="shared-layout-content">{children}</main>
      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
    </div>
  );
}