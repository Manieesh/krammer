import { useEffect, useState, useCallback } from "react";
import { apiRequest } from "../../api.js";
import { Card, Table, Badge } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

export default function SuperAdminDashboard({ user, onLogout }) {
  const [stats, setStats] = useState(null);
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await apiRequest("/management/overview");
      setStats(data.stats || null);
      setRecentActivity(data.recentActivity || []);
    } catch (err) {
      setStats(null);
      setError(err.message || "Failed to load platform dashboard data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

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

        {error && (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
            <button type="button" className="btn btn-secondary btn-sm" style={{ marginLeft: "12px" }} onClick={loadData}>
              Retry
            </button>
          </div>
        )}

        {stats ? (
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
        ) : null}

        <section className="dashboard-sections">
          <div className="section-card">
            <header className="section-header">
              <h2>Recent Platform Activity</h2>
              <p>Latest controller commands across all organisations (simulation only)</p>
            </header>
            <div className="section-content">
              {recentActivity.length > 0 ? (
                <Table
                  columns={[
                    { field: "organisationName", header: "Organisation", sortable: true },
                    { field: "commandType", header: "Command", sortable: true },
                    { field: "deviceName", header: "Device", sortable: true },
                    { field: "userName", header: "User", sortable: true },
                    {
                      field: "status",
                      header: "Status",
                      render: (val) => (
                        <Badge variant={val?.includes("fail") || val?.includes("Fail") ? "error" : val?.includes("success") || val?.includes("replied") ? "success" : val?.includes("pending") || val?.includes("sent") ? "info" : "neutral"}>
                          {val}
                        </Badge>
                      ),
                    },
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
    </SharedLayout>
  );
}
