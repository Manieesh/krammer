import { useEffect, useState } from "react";
import { apiRequest } from "../../api.js";
import { navigate } from "../../navigation.js";
import { Card, Table, Badge, Button } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

export default function OrgAdminDashboard({ user, onLogout }) {
  const [stats, setStats] = useState({
    totalDevices: 0,
    onlineDevices: 0,
    offlineDevices: 0,
    openValves: 0,
    closedValves: 0,
    totalUsers: 0,
    activeUsers: 0,
    enabledAlarms: 0,
    nightModeEnabled: 0,
  });
  const [recentCommands, setRecentCommands] = useState([]);
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("overview");

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        setLoading(true);
        const [devicesRes, commandsRes, usersRes] = await Promise.all([
          apiRequest("/devices"),
          apiRequest("/devices/commands?limit=10"),
          apiRequest("/management/users"),
        ]);
        if (!active) return;
        const devs = devicesRes.devices || [];
        const cmds = commandsRes.commands || [];
        const usrs = usersRes.users || [];

        setDevices(devs);
        setUsers(usrs);
        setRecentCommands(cmds);

        setStats({
          totalDevices: devs.length,
          onlineDevices: devs.filter(d => d.online).length,
          offlineDevices: devs.filter(d => !d.online).length,
          openValves: devs.filter(d => d.open).length,
          closedValves: devs.filter(d => !d.open).length,
          totalUsers: usrs.length,
          activeUsers: usrs.filter(u => u.accountStatus === "active").length,
          enabledAlarms: devs.reduce((sum, d) => sum + (d.alarms?.filter(a => a.enabled).length || 0), 0),
          nightModeEnabled: devs.filter(d => d.nightModeEnabled !== false).length,
        });
      } catch (err) {
        if (active) setError(err.message || "Failed to load dashboard data");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadData();
    return () => { active = false; };
  }, []);

  const handleNavigate = (tab) => {
    setActiveTab(tab);
    switch (tab) {
      case "devices": navigate("/dashboard/manage-devices"); break;
      case "users": navigate("/admin/users"); break;
      case "commands": navigate("/dashboard/commands"); break;
      case "gateway": navigate("/dashboard/sms-gateway"); break;
      default: navigate("/dashboard");
    }
  };

  if (loading) {
    return (
      <SharedLayout user={user} onLogout={onLogout} currentPage="overview" workspaceName={null}>
        <div className="page-loading" role="status" aria-live="polite">
          <div className="loading-spinner-lg" />
          <p>Loading organisation data...</p>
        </div>
      </SharedLayout>
    );
  }

  return (
    <SharedLayout user={user} onLogout={onLogout} currentPage={activeTab} workspaceName={null}>
      <div className="orgadmin-dashboard">
        <header className="page-header">
          <div>
            <h1 className="page-title">Organisation Dashboard</h1>
            <p className="page-subtitle">Monitor and manage your organisation's devices, users, and operations</p>
          </div>
        </header>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        <section className="stats-grid" aria-label="Organisation statistics">
          <Card className="stat-card">
            <div className="stat-icon stat-icon-primary">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                <path d="M8 21h8" />
                <path d="M12 17v4" />
              </svg>
            </div>
            <div className="stat-content">
              <span className="stat-value">{stats.totalDevices}</span>
              <span className="stat-label">Total Devices</span>
            </div>
          </Card>

          <Card className="stat-card">
            <div className="stat-icon stat-icon-success">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </div>
            <div className="stat-content">
              <span className="stat-value">{stats.onlineDevices}</span>
              <span className="stat-label">Online Devices</span>
            </div>
          </Card>

          <Card className="stat-card">
            <div className="stat-icon stat-icon-warning">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </div>
            <div className="stat-content">
              <span className="stat-value">{stats.openValves}</span>
              <span className="stat-label">Valves Open</span>
            </div>
          </Card>

          <Card className="stat-card">
            <div className="stat-icon stat-icon-info">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </div>
            <div className="stat-content">
              <span className="stat-value">{stats.activeUsers} / {stats.totalUsers}</span>
              <span className="stat-label">Active Users</span>
            </div>
          </Card>

          <Card className="stat-card">
            <div className="stat-icon stat-icon-purple">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <div className="stat-content">
              <span className="stat-value">{stats.enabledAlarms}</span>
              <span className="stat-label">Enabled Alarms</span>
            </div>
          </Card>

          <Card className="stat-card">
            <div className="stat-icon stat-icon-teal">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 14.21 3" />
                <path d="M21 12.79A9 9 0 1 1 14.21 3" />
              </svg>
            </div>
            <div className="stat-content">
              <span className="stat-value">{stats.nightModeEnabled}</span>
              <span className="stat-label">Night Mode Enabled</span>
            </div>
          </Card>
        </section>

        <section className="dashboard-sections">
          <div className="section-card">
            <header className="section-header">
              <h2>Quick Actions</h2>
              <p>Common administrative tasks</p>
            </header>
            <div className="section-content quick-actions">
              <Button variant="primary" onClick={() => handleNavigate("devices")}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                  <path d="M8 21h8" />
                  <path d="M12 17v4" />
                </svg>
                Manage Devices
              </Button>
              <Button variant="secondary" onClick={() => handleNavigate("users")}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                Manage Users
              </Button>
              <Button variant="secondary" onClick={() => handleNavigate("commands")}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                  <polyline points="10 9 9 9 8 9" />
                </svg>
                Command History
              </Button>
              <Button variant="secondary" onClick={() => handleNavigate("gateway")}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M21 12.79A9 9 0 1 1 14.21 3" />
                  <path d="M17 8v4" />
                  <path d="M15 6v6" />
                  <path d="M13 4v8" />
                </svg>
                SMS Gateway
              </Button>
            </div>
          </div>

          <div className="section-card">
            <header className="section-header">
              <h2>Recent Commands</h2>
              <p>Latest controller activity in your organisation</p>
            </header>
            <div className="section-content">
              {recentCommands.length > 0 ? (
                <Table
                  columns={[
                    { field: "commandType", header: "Command", sortable: true },
                    { field: "deviceName", header: "Device", sortable: true },
                    { field: "userName", header: "User", sortable: true },
                    { field: "status", header: "Status", render: (val) => <Badge variant={val?.includes("Fail") ? "error" : val?.includes("Success") || val?.includes("Replied") ? "success" : val?.includes("Pending") || val?.includes("Sent") ? "info" : "neutral"}>{val}</Badge> },
                    { field: "createdAt", header: "Time", render: (val) => new Date(val).toLocaleString() },
                  ]}
                  data={recentCommands}
                  keyField="_id"
                  emptyMessage="No recent commands"
                />
              ) : (
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                  </div>
                  <p className="empty-state-title">No Recent Commands</p>
                  <p className="empty-state-message">Controller commands will appear here as they are executed.</p>
                </div>
              )}
            </div>
          </div>

          <div className="section-card">
            <header className="section-header">
              <h2>Device Status Overview</h2>
              <p>Current status of all devices in your organisation</p>
            </header>
            <div className="section-content">
              {devices.length > 0 ? (
                <Table
                  columns={[
                    { field: "name", header: "Device", render: (val, row) => <strong>{val || `Device ${row._id.slice(-6)}`}</strong> },
                    { field: "hardwareId", header: "Serial ID" },
                    { field: "sim", header: "SIM" },
                    { field: "online", header: "Status", render: (val) => <Badge variant={val ? "success" : "neutral"}>{val ? "Online" : "Offline"}</Badge> },
                    { field: "open", header: "Valve", render: (val) => <Badge variant={val ? "warning" : "neutral"}>{val ? "Open" : "Closed"}</Badge> },
                    { field: "nightModeEnabled", header: "Night Mode", render: (val) => <Badge variant={val !== false ? "info" : "neutral"}>{val !== false ? "Enabled" : "Disabled"}</Badge> },
                    { field: "valveUsage", header: "Today's Ops", render: (val) => {
                      const openUsed = val?.openCount || 0;
                      const closeUsed = val?.closeCount || 0;
                      return `O: ${openUsed}/4, C: ${closeUsed}/4`;
                    } },
                  ]}
                  data={devices}
                  keyField="_id"
                  emptyMessage="No devices registered"
                />
              ) : (
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                      <path d="M8 21h8" />
                      <path d="M12 17v4" />
                    </svg>
                  </div>
                  <p className="empty-state-title">No Devices Registered</p>
                  <p className="empty-state-message">Click "Manage Devices" to add your first device.</p>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </SharedLayout>
  );
}