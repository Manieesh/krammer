import { useEffect, useState, useCallback } from "react";
import { apiRequest } from "../../api.js";
import { Card, Table, Badge, Button } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

function exportActivityCsv(rows) {
  const escape = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
  const header = ["Time", "Organisation", "User", "Device", "Serial ID", "Command", "Status", "Response"];
  const lines = [
    header.map(escape).join(","),
    ...rows.map((r) =>
      [
        new Date(r.createdAt).toISOString(),
        r.organisationName || "",
        r.userName || "",
        r.deviceName || "",
        r.hardwareId || "",
        r.commandType || "",
        r.status || "",
        r.response || r.rawControllerResponse || "",
      ].map(escape).join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `krammer-platform-activity-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function SuperAdminActivity({ user, onLogout }) {
  const [commands, setCommands] = useState([]);
  const [organisations, setOrganisations] = useState([]);
  const [selectedOrg, setSelectedOrg] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const qs = selectedOrg ? `?limit=100&organisationId=${encodeURIComponent(selectedOrg)}` : "?limit=100";
      const [commandsRes, orgsRes] = await Promise.all([
        apiRequest(`/management/commands${qs}`),
        apiRequest("/management/organisations"),
      ]);
      setCommands(commandsRes.commands || []);
      setOrganisations(orgsRes.organisations || []);
    } catch (err) {
      setError(err.message || "Failed to load platform activity");
    } finally {
      setLoading(false);
    }
  }, [selectedOrg]);

  useEffect(() => { load(); }, [load]);

  return (
    <SharedLayout user={user} onLogout={onLogout} currentPage="activity" workspaceName={null}>
      <div className="superadmin-activity">
        <header className="page-header">
          <div>
            <h1 className="page-title">Platform Activity</h1>
            <p className="page-subtitle">Global controller command audit across all organisations (simulation only)</p>
          </div>
          <div style={{ display: "flex", gap: "var(--space-2)" }}>
            {commands.length > 0 && (
              <Button variant="secondary" onClick={() => exportActivityCsv(commands)}>Export CSV</Button>
            )}
            <Button variant="secondary" onClick={load} disabled={loading}>Refresh</Button>
          </div>
        </header>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        <Card style={{ marginBottom: "var(--space-4)", padding: "var(--space-4)" }}>
          <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
            <label className="input-label" style={{ marginBottom: 0 }}>Organisation:</label>
            <select
              className="input select"
              style={{ maxWidth: "280px" }}
              value={selectedOrg}
              onChange={(e) => setSelectedOrg(e.target.value)}
            >
              <option value="">All Organisations</option>
              {organisations.map((org) => (
                <option key={org._id} value={org._id}>{org.name}</option>
              ))}
            </select>
          </div>
        </Card>

        {loading ? (
          <Card>
            <div className="page-loading" role="status" aria-live="polite">
              <div className="loading-spinner" />
              <p>Loading platform activity...</p>
            </div>
          </Card>
        ) : (
          <Card>
            <Table
              columns={[
                { field: "createdAt", header: "Time", render: (val) => new Date(val).toLocaleString() },
                { field: "organisationName", header: "Organisation", sortable: true },
                { field: "userName", header: "User", sortable: true },
                { field: "deviceName", header: "Device", render: (val, row) => `${val || "Device"} (${row.hardwareId || "—"})` },
                { field: "commandType", header: "Command", sortable: true },
                {
                  field: "status",
                  header: "Status",
                  render: (val) => (
                    <Badge variant={val?.includes("fail") || val?.includes("Fail") ? "error" : val?.includes("success") || val?.includes("replied") ? "success" : val?.includes("pending") || val?.includes("sent") ? "info" : "neutral"}>
                      {val}
                    </Badge>
                  ),
                },
                { field: "response", header: "Response", render: (val, row) => val || row.rawControllerResponse || "—" },
              ]}
              data={commands}
              keyField="_id"
              emptyMessage="No platform command activity recorded yet."
            />
          </Card>
        )}
      </div>
    </SharedLayout>
  );
}
