import { useState, useCallback, useEffect } from "react";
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
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiRequest("/notifications?limit=20");
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Keep layout usable if notifications fail to load.
    }
  }, [user]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markNotifRead = async (id) => {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: "PATCH", body: JSON.stringify({}) });
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch { /* ignore */ }
  };

  const markAllNotifRead = async () => {
    try {
      await apiRequest("/notifications/read-all", { method: "PATCH", body: JSON.stringify({}) });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch { /* ignore */ }
  };

  const deleteNotif = async (id) => {
    try {
      await apiRequest(`/notifications/${id}`, { method: "DELETE" });
      setNotifications((prev) => {
        const target = prev.find((n) => n._id === id);
        if (target && !target.read) setUnreadCount((c) => Math.max(0, c - 1));
        return prev.filter((n) => n._id !== id);
      });
    } catch { /* ignore */ }
  };

  const clearAllNotifs = async () => {
    try {
      await apiRequest("/notifications", { method: "DELETE" });
      setNotifications([]);
      setUnreadCount(0);
    } catch { /* ignore */ }
  };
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
          <div className="shared-layout-notif-wrap">
            <button
              type="button"
              className="shared-layout-notif-btn"
              aria-label="Notifications"
              aria-expanded={notifOpen}
              onClick={() => { setNotifOpen((o) => !o); if (!notifOpen) loadNotifications(); }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {unreadCount > 0 && <span className="shared-layout-notif-badge">{unreadCount}</span>}
            </button>
            {notifOpen && (
              <div className="shared-layout-notif-panel" role="dialog" aria-label="Notifications">
                <div className="shared-layout-notif-header">
                  <strong>Notifications</strong>
                  <div className="shared-layout-notif-actions">
                    {notifications.length > 0 && (
                      <>
                        <button type="button" onClick={markAllNotifRead}>Mark all read</button>
                        <button type="button" onClick={clearAllNotifs}>Clear</button>
                      </>
                    )}
                  </div>
                </div>
                <div className="shared-layout-notif-list">
                  {notifications.length ? notifications.map((n) => (
                    <div key={n._id} className={`shared-layout-notif-item${n.read ? "" : " unread"}`}>
                      <div className="shared-layout-notif-copy" onClick={() => !n.read && markNotifRead(n._id)}>
                        <strong>{n.title}</strong>
                        <p>{n.message}</p>
                        <small>{new Date(n.createdAt).toLocaleString()}</small>
                      </div>
                      <button type="button" className="shared-layout-notif-del" aria-label="Delete notification" onClick={() => deleteNotif(n._id)}>×</button>
                    </div>
                  )) : (
                    <p className="shared-layout-notif-empty">No notifications.</p>
                  )}
                </div>
              </div>
            )}
          </div>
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