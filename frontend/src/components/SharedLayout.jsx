import { useState } from "react";
import { apiRequest } from "../api.js";
import { navigate } from "../navigation.js";
import "../styles/SharedLayout.css";

const menuItems = {
  dashboard: { label: "Dashboard", path: "/dashboard" },
  manage: { label: "Manage Devices", path: "/dashboard/manage-devices" },
  history: { label: "Command History", path: "/dashboard/commands" },
  gateway: { label: "SMS Gateway", path: "/dashboard/sms-gateway" },
  users: { label: "User Accounts", path: "/admin/users" },
  platform: { label: "Platform Control Center", path: "/superadmin" },
};

export default function SharedLayout({ user, onLogout, currentPage, onNavigate, workspaceName, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const isSuperAdmin = user?.role === "superadmin";
  const isAdmin = user?.role === "admin";
  const hasActiveWorkspace = isSuperAdmin
    ? Boolean(user?.activeOrganisationId)
    : isAdmin
      ? Boolean(user?.organisationId)
      : false;
  const showOrganisationMenu = isAdmin || (isSuperAdmin && hasActiveWorkspace);
  const items = [];
  if (isSuperAdmin) items.push("platform");
  if (showOrganisationMenu || user?.role === "user") items.push("dashboard");
  if (showOrganisationMenu) items.push("manage", "history", "gateway", "users");

  async function selectItem(item) {
    setMenuOpen(false);
    if (item === "platform") {
      if (isSuperAdmin && hasActiveWorkspace) {
        try {
          await apiRequest("/management/organisation-context", {
            method: "DELETE",
            body: JSON.stringify({}),
          });
        } catch (error) {
          window.alert(error.message || "Unable to return to the Platform Control Center.");
          return;
        }
        // Reload after clearing the server-side workspace context so /auth/me
        // and every role guard use the refreshed Super Admin session.
        window.location.assign("/superadmin");
        return;
      }
      navigate("/superadmin", { replace: true });
      return;
    }
    onNavigate?.(item);
  }

  function logout() {
    if (window.confirm("Sign out of Krammer?")) onLogout();
  }

  async function backToPlatform() {
    await selectItem("platform");
  }

  return (
    <div className="shared-layout">
      <header className="shared-layout-header">
        <div className="shared-layout-brand">
          <img src="/krammer-k-logo.webp" alt="Krammer" />
          <div><strong>KRAMMER</strong><span>DEVICE MANAGEMENT</span></div>
        </div>
        <div className="shared-layout-header-actions">
          {isSuperAdmin && hasActiveWorkspace && <span className="shared-layout-workspace">Super Admin workspace</span>}
          {isSuperAdmin && hasActiveWorkspace && <button type="button" className="shared-layout-workspace-back" onClick={backToPlatform}>Platform Control Center</button>}
          <div className="shared-layout-account-menu-wrap">
            <button
              type="button"
              className="shared-layout-account-trigger"
              aria-expanded={accountOpen}
              aria-haspopup="menu"
              onClick={() => setAccountOpen((open) => !open)}
            >
              <span className="shared-layout-account-avatar">{(user?.name || "U").trim().charAt(0).toUpperCase()}</span>
              <span className="shared-layout-account-trigger-text">
                <strong>{user?.name || "Account"}</strong>
                <small>{isSuperAdmin ? "Super Admin" : isAdmin ? "Admin" : "User"}</small>
              </span>
              <span className="shared-layout-account-chevron" aria-hidden="true">⌄</span>
            </button>
            {accountOpen && (
              <div className="shared-layout-account-menu" role="menu">
                <div className="shared-layout-account-details">
                  <strong>{user?.name || "Krammer account"}</strong>
                  <span>{user?.email || ""}</span>
                  <small>{isSuperAdmin ? "Super Admin" : isAdmin ? "Admin" : "User"}</small>
                  {workspaceName && <small className="shared-layout-account-org">{workspaceName}</small>}
                </div>
                <button type="button" role="menuitem" onClick={logout}>Log out</button>
              </div>
            )}
          </div>
          <button
            type="button"
            className="shared-layout-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="shared-layout-side-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? "Close menu" : "Menu"}
          </button>
        </div>
      </header>
      <nav
        id="shared-layout-side-navigation"
        className={`shared-layout-side-navigation${menuOpen ? " is-open" : ""}`}
        aria-label="Main navigation"
      >
        {items.map((item) => (
          <button
            type="button"
            key={item}
            className={currentPage === item ? "active" : ""}
            onClick={() => selectItem(item)}
          >
            {menuItems[item].label}
          </button>
        ))}
      </nav>
      <main className="shared-layout-content">{children}</main>
    </div>
  );
}
