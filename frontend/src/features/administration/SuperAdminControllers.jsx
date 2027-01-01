import { useEffect, useState, useCallback } from "react";
import { apiRequest } from "../../api.js";
import { navigate } from "../../navigation.js";
import { Card, Table, Badge, Button, toast } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

export default function SuperAdminControllers({ user, onLogout }) {
  const [devices, setDevices] = useState([]);
  const [commands, setCommands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [devicesRes, commandsRes] = await Promise.all([
        apiRequest("/management/devices"),
        apiRequest("/management/commands?limit=25"),
      ]);
      setDevices(devicesRes.devices || []);
      setCommands(commandsRes.commands || []);
    } catch (err) {
      setError(err.message || "Failed to load controller data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleOpenController = async (device) => {
    if (device.organisationStatus !== "active") {
      toast.error("Activate this device's organisation before opening its controller workspace.");
      return;
    }
    try {
      await apiRequest(`/management/organisations/${device.organisationId}/enter`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      navigate(`/dashboard/devices/${encodeURIComponent(device._id)}/controller`);
    } catch (err) {
      toast.error(err.message || "Unable to open controller workspace");
    }
  };

  return (
    <SharedLayout user={user} onLogout={onLogout} currentPage="controllers" workspaceName={null}>
      <div className="superadmin-controllers">
        <header className="page-header">
          <div>
            <h1 className="page-title">Controller Management</h1>
            <p className="page-subtitle">Global controller status, Night Mode enforcement, and valve limits (simulation only)</p>
          </div>
          <Button variant="secondary" onClick={load} disabled={loading}>Refresh</Button>
        </header>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        {loading ? (
          <Card>
            <div className="page-loading" role="status" aria-live="polite">
              <div className="loading-spinner" />
              <p>Loading controller data...</p>
            </div>
          </Card>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
            <Card>
              <header className="section-header" style={{ padding: "var(--space-4) var(--space-5) 0" }}>
                <h2>Controller Configurations ({devices.length})</h2>
                <p>Daily valve quotas, Night Mode status, and saved alarms per controller</p>
              </header>
              <div style={{ padding: "var(--space-4)" }}>
                <Table
                  columns={[
                    { field: "name", header: "Device", render: (val, row) => <strong>{val || `Device ${String(row._id).slice(-6)}`}</strong> },
                    { field: "hardwareId", header: "Serial ID" },
                    { field: "organisationName", header: "Organisation" },
                    {
                      field: "nightModeEnabled",
                      header: "Night Mode",
                      render: (val) => (
                        <Badge variant={val !== false ? "info" : "neutral"}>
                          {val !== false ? "Enabled (11 PM - 4 AM IST)" : "Disabled"}
                        </Badge>
                      ),
                    },
                    {
                      field: "valveUsage",
                      header: "Today's Quota",
                      render: (val, row) => {
                        const openUsed = val?.openCount || 0;
                        const closeUsed = val?.closeCount || 0;
                        const openMax = row.valveLimits?.open ?? 4;
                        const closeMax = row.valveLimits?.close ?? 4;
                        return `Open ${openUsed}/${openMax} · Close ${closeUsed}/${closeMax}`;
                      },
                    },
                    {
                      field: "alarms",
                      header: "Alarms",
                      render: (val) => `${(val || []).filter((a) => a.enabled).length} enabled / ${(val || []).length} total`,
                    },
                    {
                      field: "actions",
                      header: "Workspace",
                      render: (_, row) => (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={row.organisationStatus !== "active"}
                          onClick={() => handleOpenController(row)}
                        >
                          Manage Controller
                        </Button>
                      ),
                    },
                  ]}
                  data={devices}
                  keyField="_id"
                  emptyMessage="No controllers registered yet."
                />
              </div>
            </Card>

            <Card>
              <header className="section-header" style={{ padding: "var(--space-4) var(--space-5) 0" }}>
                <h2>Recent Controller Commands</h2>
                <p>Latest validated controller commands across all organisations</p>
              </header>
              <div style={{ padding: "var(--space-4)" }}>
                <Table
                  columns={[
                    { field: "organisationName", header: "Organisation" },
                    { field: "deviceName", header: "Device" },
                    { field: "commandType", header: "Command" },
                    {
                      field: "status",
                      header: "Status",
                      render: (val) => (
                        <Badge variant={val?.includes("fail") || val?.includes("Fail") ? "error" : val?.includes("success") ? "success" : "info"}>
                          {val}
                        </Badge>
                      ),
                    },
                    { field: "createdAt", header: "Time", render: (val) => new Date(val).toLocaleString() },
                  ]}
                  data={commands}
                  keyField="_id"
                  emptyMessage="No controller commands recorded yet."
                />
              </div>
            </Card>
          </div>
        )}
      </div>
    </SharedLayout>
  );
}
