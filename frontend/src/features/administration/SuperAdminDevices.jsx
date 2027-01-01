import { useEffect, useState, useCallback, useMemo } from "react";
import { apiRequest } from "../../api.js";
import { navigate } from "../../navigation.js";
import { Card, Table, Badge, Button, toast } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

export default function SuperAdminDevices({ user, onLogout }) {
  const [devices, setDevices] = useState([]);
  const [organisations, setOrganisations] = useState([]);
  const [selectedOrg, setSelectedOrg] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [devicesRes, orgsRes] = await Promise.all([
        apiRequest("/management/devices"),
        apiRequest("/management/organisations"),
      ]);
      setDevices(devicesRes.devices || []);
      setOrganisations(orgsRes.organisations || []);
    } catch (err) {
      setError(err.message || "Failed to load devices");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) => {
      if (selectedOrg && String(d.organisationId) !== selectedOrg) return false;
      if (!q) return true;
      return `${d.name || ""} ${d.hardwareId || ""} ${d.sim || ""} ${d.organisationName || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [devices, selectedOrg, search]);

  const handleOpenDevice = async (device) => {
    if (device.organisationStatus !== "active") {
      toast.error("Activate this device's organisation before opening its workspace.");
      return;
    }
    try {
      await apiRequest(`/management/organisations/${device.organisationId}/enter`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      navigate(`/dashboard/devices/${encodeURIComponent(device._id)}`);
    } catch (err) {
      toast.error(err.message || "Unable to open device workspace");
    }
  };

  return (
    <SharedLayout user={user} onLogout={onLogout} currentPage="devices" workspaceName={null}>
      <div className="superadmin-devices">
        <header className="page-header">
          <div>
            <h1 className="page-title">All Devices</h1>
            <p className="page-subtitle">Global overview of registered IoT devices across all organisations</p>
          </div>
          <Button variant="secondary" onClick={load} disabled={loading}>Refresh</Button>
        </header>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        <Card style={{ marginBottom: "var(--space-4)", padding: "var(--space-4)" }}>
          <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", alignItems: "center" }}>
            <input
              type="search"
              className="input"
              style={{ flex: "1 1 240px" }}
              placeholder="Search device name, serial ID, SIM, or organisation..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="input select"
              style={{ flex: "0 1 240px" }}
              value={selectedOrg}
              onChange={(e) => setSelectedOrg(e.target.value)}
              aria-label="Filter by organisation"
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
              <p>Loading devices...</p>
            </div>
          </Card>
        ) : (
          <Card>
            <Table
              columns={[
                {
                  field: "name",
                  header: "Device",
                  render: (val, row) => (
                    <div>
                      <strong>{val || `Device ${String(row._id).slice(-6)}`}</strong>
                    </div>
                  ),
                },
                { field: "hardwareId", header: "Serial ID", sortable: true },
                { field: "sim", header: "SIM" },
                {
                  field: "organisationName",
                  header: "Organisation",
                  render: (val, row) => (
                    <div>
                      <span>{val}</span>{" "}
                      <Badge variant={row.organisationStatus === "active" ? "success" : "warning"}>
                        {row.organisationStatus}
                      </Badge>
                    </div>
                  ),
                },
                {
                  field: "online",
                  header: "Connection",
                  render: (val) => (
                    <Badge variant={val ? "success" : "neutral"}>
                      {val ? "Simulated Online" : "Simulated Offline"}
                    </Badge>
                  ),
                },
                {
                  field: "open",
                  header: "Valve",
                  render: (val) => (
                    <Badge variant={val ? "warning" : "neutral"}>
                      {val ? "Simulated Open" : "Simulated Closed"}
                    </Badge>
                  ),
                },
                {
                  field: "actions",
                  header: "Actions",
                  render: (_, row) => (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={row.organisationStatus !== "active"}
                      onClick={() => handleOpenDevice(row)}
                    >
                      Open Details
                    </Button>
                  ),
                },
              ]}
              data={filteredDevices}
              keyField="_id"
              emptyMessage="No devices match the current filters."
            />
          </Card>
        )}
      </div>
    </SharedLayout>
  );
}
