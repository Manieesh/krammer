import { useEffect, useState } from "react";
import { apiRequest } from "../../api.js";
import { Card, Table, Badge, ConfirmDialog, toast } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

export default function SuperAdminDashboard({ user, onLogout }) {
  const [stats, setStats] = useState({
    totalOrgs: 0,
    activeOrgs: 0,
    suspendedOrgs: 0,
    totalDevices: 0,
    totalAdmins: 0,
    totalUsers: 0,
    openValves: 0,
    recentCommands: 0,
  });
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        setLoading(true);
        const [orgsRes, commandsRes] = await Promise.all([
          apiRequest("/management/organisations"),
          apiRequest("/devices/commands?limit=10"),
        ]);
        if (!active) return;
        const orgs = orgsRes.organisations || [];
        setOrganisations(orgs);
        setStats({
          totalOrgs: orgs.length,
          activeOrgs: orgs.filter(o => o.status === "active").length,
          suspendedOrgs: orgs.filter(o => o.status === "suspended").length,
          totalDevices: orgs.reduce((sum, o) => sum + (o.deviceCount || 0), 0),
          totalAdmins: orgs.reduce((sum, o) => sum + (o.admins?.length || 0), 0),
          totalUsers: orgs.reduce((sum, o) => sum + (o.userCount || 0), 0),
          openValves: 0,
          recentCommands: commandsRes.commands?.length || 0,
        });
        setRecentActivity(commandsRes.commands || []);
      } catch (err) {
        if (active) setError(err.message || "Failed to load dashboard data");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadData();
    return () => { active = false; };
  }, []);

  const confirmDeleteOrg = async (org) => {
    try {
      await apiRequest(`/management/organisations/${org._id}`, { method: "DELETE" });
      toast.success("Organisation permanently deleted");
      setOrganisations(orgs => orgs.filter(o => o._id !== org._id));
      setDeleteConfirm(null);
    } catch (err) {
      toast.error(err.message || "Failed to delete organisation");
    }
  };

  if (loading) {
    return (
      <SharedLayout user={user} onLogout={onLogout} currentPage="overview" workspaceName={null}>
        <div className="page-loading" role="status" aria-live="polite">
          <div className="loading-spinner-lg" />
          <p>Loading platform data...</p>
        </div>
      </SharedLayout>
    );
  }

  return (
    <SharedLayout user={user} onLogout={onLogout} currentPage="overview" workspaceName={null}>
      <div className="superadmin-dashboard">
        <header className="page-header">
          <div>
            <h1 className="page-title">Platform Control Center</h1>
            <p className="page-subtitle">Global overview of all organisations, devices, and platform activity</p>
          </div>
        </header>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        <section className="stats-grid" aria-label="Platform statistics">
          <Card className="stat-card">
            <div className="stat-icon stat-icon-primary">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                <line x1="12" y1="22.08" x2="12" y2="12" />
              </svg>
            </div>
            <div className="stat-content">
              <span className="stat-value">{stats.totalOrgs}</span>
              <span className="stat-label">Total Organisations</span>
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
              <span className="stat-value">{stats.activeOrgs}</span>
              <span className="stat-label">Active Organisations</span>
            </div>
          </Card>

          <Card className="stat-card">
            <div className="stat-icon stat-icon-warning">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </div>
            <div className="stat-content">
              <span className="stat-value">{stats.suspendedOrgs}</span>
              <span className="stat-label">Suspended Organisations</span>
            </div>
          </Card>

          <Card className="stat-card">
            <div className="stat-icon stat-icon-info">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                <path d="M8 21h8" />
                <path d="M12 17v4" />
              </svg>
            </div>
            <div className="stat-content">
              <span className="stat-value">{stats.totalDevices}</span>
              <span className="stat-label">Registered Devices</span>
            </div>
          </Card>

          <Card className="stat-card">
            <div className="stat-icon stat-icon-purple">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <div className="stat-content">
              <span className="stat-value">{stats.totalAdmins}</span>
              <span className="stat-label">Organisation Admins</span>
            </div>
          </Card>

          <Card className="stat-card">
            <div className="stat-icon stat-icon-teal">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </div>
            <div className="stat-content">
              <span className="stat-value">{stats.totalUsers}</span>
              <span className="stat-label">Total Users</span>
            </div>
          </Card>
        </section>

        <section className="dashboard-sections">
          <div className="section-card">
            <header className="section-header">
              <h2>Recent Platform Activity</h2>
              <p>Latest controller commands across all organisations</p>
            </header>
            <div className="section-content">
              {recentActivity.length > 0 ? (
                <Table
                  columns={[
                    { field: "commandType", header: "Command", sortable: true },
                    { field: "deviceName", header: "Device", sortable: true },
                    { field: "userName", header: "User", sortable: true },
                    { field: "status", header: "Status", render: (val) => <Badge variant={val?.includes("Fail") ? "error" : val?.includes("Success") || val?.includes("Replied") ? "success" : val?.includes("Pending") || val?.includes("Sent") ? "info" : "neutral"}>{val}</Badge> },
                    { field: "createdAt", header: "Time", render: (val) => new Date(val).toLocaleString() },
                  ]}
                  data={recentActivity}
                  keyField="_id"
                  emptyMessage="No recent activity"
                />
              ) : (
                <div className="empty-state">
                  <div className="empty-state-icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                  </div>
                  <p className="empty-state-title">No Recent Activity</p>
                  <p className="empty-state-message">Controller commands will appear here as they are executed across the platform.</p>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={() => confirmDeleteOrg(deleteConfirm)}
        title="Delete Organisation"
        message={`Are you sure you want to permanently delete "${deleteConfirm?.name}"? This action cannot be undone. All devices, users, commands, and data associated with this organisation will be permanently removed.`}
        confirmLabel="Permanently Delete"
        variant="danger"
      />
    </SharedLayout>
  );
}