import { useEffect, useState } from "react";
import { apiRequest } from "../../api.js";
import { Card, Table, Badge, Button, toast } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

export default function UserDashboard({ user, onLogout }) {
  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deviceDetails, setDeviceDetails] = useState(null);
  const [deviceCommands, setDeviceCommands] = useState([]);
  const [busy, setBusy] = useState(false);
  const [commandResult, setCommandResult] = useState(null);

  useEffect(() => {
    let active = true;
    const loadDevices = async () => {
      try {
        setLoading(true);
        const data = await apiRequest("/devices");
        if (!active) return;
        const devs = data.devices || [];
        setDevices(devs);
        if (devs.length > 0 && !selectedDevice) {
          setSelectedDevice(devs[0]._id);
        }
      } catch (err) {
        if (active) setError(err.message || "Failed to load devices");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadDevices();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedDevice) return;
    let active = true;
    const loadDetails = async () => {
      try {
        const [detailsRes, commandsRes] = await Promise.all([
          apiRequest(`/devices/${selectedDevice}`),
          apiRequest(`/devices/${selectedDevice}/commands?limit=20`),
        ]);
        if (!active) return;
        setDeviceDetails(detailsRes.device);
        setDeviceCommands(commandsRes.commands || []);
      } catch (err) {
        if (active) toast.error(err.message || "Failed to load device details");
      }
    };
    loadDetails();
    return () => { active = false; };
  }, [selectedDevice]);

  const handleValveCommand = async (action) => {
    if (!selectedDevice || busy) return;
    const confirmed = window.confirm(`Confirm ${action === "open" ? "opening" : "closing"} the valve on ${deviceDetails?.name || "this device"}?`);
    if (!confirmed) return;

    setBusy(true);
    setCommandResult(null);
    try {
      const data = await apiRequest(`/devices/${selectedDevice}/commands`, {
        method: "POST",
        body: JSON.stringify({ commandType: action === "open" ? "VALVE_OPEN" : "VALVE_CLOSE", parameters: {} }),
      });
      setCommandResult({
        success: true,
        message: data.message || `Valve ${action.toUpperCase()} command validated (simulation only)`,
        command: data.command?.commandPayload,
        timestamp: new Date().toLocaleString(),
      });
      // Refresh device details
      const updatedRes = await apiRequest(`/devices/${selectedDevice}`);
      setDeviceDetails(updatedRes.device);
    } catch (err) {
      setCommandResult({ success: false, message: err.message || "Command failed" });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <SharedLayout user={user} onLogout={onLogout} currentPage="dashboard" workspaceName={null}>
        <div className="page-loading" role="status" aria-live="polite">
          <div className="loading-spinner-lg" />
          <p>Loading your devices...</p>
        </div>
      </SharedLayout>
    );
  }

  const device = deviceDetails;

  return (
    <SharedLayout user={user} onLogout={onLogout} currentPage={activeTab} workspaceName={null}>
      <div className="user-dashboard">
        <header className="page-header">
          <div>
            <h1 className="page-title">Operations Dashboard</h1>
            <p className="page-subtitle">Monitor and control your assigned devices</p>
          </div>
          {devices.length > 1 && (
            <select
              className="input select"
              style={{ minWidth: "200px" }}
              value={selectedDevice}
              onChange={(e) => setSelectedDevice(e.target.value)}
            >
              {devices.map(d => <option key={d._id} value={d._id}>{d.name || `Device ${d._id.slice(-6)}`}</option>)}
            </select>
          )}
        </header>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        {device ? (
          <>
            <section className="stats-grid" aria-label="Device status">
              <Card className="stat-card">
                <div className="stat-icon stat-icon-primary">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                    <path d="M8 21h8" />
                    <path d="M12 17v4" />
                  </svg>
                </div>
                <div className="stat-content">
                  <span className="stat-value">{device.name || "Unnamed Device"}</span>
                  <span className="stat-label">Serial: {device.hardwareId}</span>
                </div>
              </Card>

              <Card className="stat-card">
                <div className={`stat-icon ${device.online ? "stat-icon-success" : "stat-icon-neutral"}`}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    {device.online ? (
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    ) : (
                      <circle cx="12" cy="12" r="10" />
                    )}
                    {device.online ? (
                      <polyline points="22 4 12 14.01 9 11.01" />
                    ) : (
                      <line x1="15" y1="9" x2="9" y2="15" />
                    )}
                  </svg>
                </div>
                <div className="stat-content">
                  <span className="stat-value">{device.online ? "Online" : "Offline"}</span>
                  <span className="stat-label">Connection Status</span>
                </div>
              </Card>

              <Card className="stat-card">
                <div className={`stat-icon ${device.open ? "stat-icon-warning" : "stat-icon-neutral"}`}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
                <div className="stat-content">
                  <span className="stat-value">{device.open ? "Open" : "Closed"}</span>
                  <span className="stat-label">Valve State</span>
                </div>
              </Card>

              <Card className="stat-card">
                <div className="stat-icon stat-icon-info">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M21 12.79A9 9 0 1 1 14.21 3" />
                  </svg>
                </div>
                <div className="stat-content">
                  <span className="stat-value">{device.valveLimits?.open || 4}</span>
                  <span className="stat-label">Daily Open Limit</span>
                </div>
              </Card>

              <Card className="stat-card">
                <div className="stat-icon stat-icon-info">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M21 12.79A9 9 0 1 1 14.21 3" />
                  </svg>
                </div>
                <div className="stat-content">
                  <span className="stat-value">{device.valveLimits?.close || 4}</span>
                  <span className="stat-label">Daily Close Limit</span>
                </div>
              </Card>

              <Card className="stat-card">
                <div className={`stat-icon ${device.nightModeEnabled !== false ? "stat-icon-teal" : "stat-icon-neutral"}`}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M21 12.79A9 9 0 1 1 14.21 3" />
                  </svg>
                </div>
                <div className="stat-content">
                  <span className="stat-value">{device.nightModeEnabled !== false ? "Enabled" : "Disabled"}</span>
                  <span className="stat-label">Night Mode</span>
                </div>
              </Card>
            </section>

            <section className="dashboard-sections">
              <div className="section-card">
                <header className="section-header">
                  <h2>Valve Control</h2>
                  <p>Operate the industrial valve on this device</p>
                </header>
                <div className="section-content valve-control">
                  <div className="valve-status-display">
                    <div className={`valve-state-indicator ${device.open ? "open" : "closed"}`}>
                      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                        {device.open ? (
                          <path d="M12 2v20M12 12h10" />
                        ) : (
                          <path d="M12 2v20M2 12h20" />
                        )}
                      </svg>
                      <span className="valve-state-label">{device.open ? "VALVE OPEN" : "VALVE CLOSED"}</span>
                    </div>
                    <div className="valve-limits-display">
                      <div className="limit-item">
                        <span className="limit-label">Opens Remaining</span>
                        <span className="limit-value">
                          {Math.max(0, (device.valveLimits?.open || 4) - (device.valveUsage?.openCount || 0))} / {device.valveLimits?.open || 4}
                        </span>
                      </div>
                      <div className="limit-item">
                        <span className="limit-label">Closes Remaining</span>
                        <span className="limit-value">
                          {Math.max(0, (device.valveLimits?.close || 4) - (device.valveUsage?.closeCount || 0))} / {device.valveLimits?.close || 4}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="valve-actions">
                    <Button
                      variant="success"
                      size="lg"
                      className="valve-btn-open"
                      onClick={() => handleValveCommand("open")}
                      disabled={busy || !device.online || device.open || (device.valveUsage?.openCount || 0) >= (device.valveLimits?.open || 4)}
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                      OPEN VALVE
                    </Button>
                    <Button
                      variant="danger"
                      size="lg"
                      className="valve-btn-close"
                      onClick={() => handleValveCommand("close")}
                      disabled={busy || !device.online || !device.open || (device.valveUsage?.closeCount || 0) >= (device.valveLimits?.close || 4)}
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                      CLOSE VALVE
                    </Button>
                  </div>
                  {commandResult && (
                    <div className={`command-result ${commandResult.success ? "success" : "error"}`}>
                      <strong>{commandResult.success ? "Command Accepted" : "Command Failed"}</strong>
                      <p>{commandResult.message}</p>
                      {commandResult.command && <code>{commandResult.command}</code>}
                      <small>Processed at {commandResult.timestamp}</small>
                    </div>
                  )}
                </div>
              </div>

              <div className="section-card">
                <header className="section-header">
                  <h2>Recent Commands</h2>
                  <p>Command history for this device</p>
                </header>
                <div className="section-content">
                  {deviceCommands.length > 0 ? (
                    <Table
                      columns={[
                        { field: "commandType", header: "Command" },
                        { field: "status", header: "Status", render: (val) => <Badge variant={val?.includes("Fail") ? "error" : val?.includes("Success") || val?.includes("Replied") ? "success" : val?.includes("Pending") || val?.includes("Sent") ? "info" : "neutral"}>{val}</Badge> },
                        { field: "createdAt", header: "Time", render: (val) => new Date(val).toLocaleString() },
                        { field: "response", header: "Response", render: (val) => val || "—" },
                      ]}
                      data={deviceCommands}
                      keyField="_id"
                      emptyMessage="No commands yet"
                    />
                  ) : (
                    <div className="empty-state">
                      <p className="empty-state-title">No Commands Yet</p>
                      <p className="empty-state-message">Valve operations will appear here.</p>
                    </div>
                  )}
                </div>
              </div>

              {device.alarms?.length > 0 && (
                <div className="section-card">
                  <header className="section-header">
                    <h2>Configured Alarms</h2>
                    <p>Scheduled valve operations</p>
                  </header>
                  <div className="section-content">
                    <Table
                      columns={[
                        { field: "alarmNumber", header: "Alarm" },
                        { field: "enabled", header: "Status", render: (val) => <Badge variant={val ? "success" : "neutral"}>{val ? "Enabled" : "Disabled"}</Badge> },
                        { field: "valveState", header: "Valve Action", render: (val) => <Badge variant={val ? "warning" : "neutral"}>{val ? "Open" : "Close"}</Badge> },
                        { field: "hour", header: "Time", render: (val, row) => `${String(val).padStart(2, "0")}:${String(row.minute).padStart(2, "0")}` },
                        { field: "weekdayEnabled", header: "Schedule", render: (val, row) => val ? ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][row.weekday] : "Daily" },
                      ]}
                      data={device.alarms}
                      keyField="alarmNumber"
                    />
                  </div>
                </div>
              )}
            </section>
          </>
        ) : (
          <div className="empty-state" style={{ padding: "var(--space-12)" }}>
            <div className="empty-state-icon">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                <path d="M8 21h8" />
                <path d="M12 17v4" />
              </svg>
            </div>
            <p className="empty-state-title">No Devices Assigned</p>
            <p className="empty-state-message">Contact your Organisation Admin to get devices assigned to your account.</p>
          </div>
        )}
      </div>
    </SharedLayout>
  );
}