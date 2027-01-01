import { useEffect, useState, useCallback } from "react";
import { apiRequest } from "../../api.js";
import { Card, Badge, Button } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

export default function SuperAdminSystem({ user, onLogout }) {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await apiRequest("/management/system");
      setConfig(data.config || null);
    } catch (err) {
      setError(err.message || "Failed to load system configuration");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <SharedLayout user={user} onLogout={onLogout} currentPage="system" workspaceName={null}>
      <div className="superadmin-system">
        <header className="page-header">
          <div>
            <h1 className="page-title">System Configuration</h1>
            <p className="page-subtitle">Runtime platform settings, security limits, and gateway mode</p>
          </div>
          <Button variant="secondary" onClick={load} disabled={loading}>Refresh</Button>
        </header>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        {loading ? (
          <Card>
            <div className="page-loading" role="status" aria-live="polite">
              <div className="loading-spinner" />
              <p>Loading system configuration...</p>
            </div>
          </Card>
        ) : config ? (
          <Card style={{ padding: "var(--space-5)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "var(--space-4)" }}>
              <div>
                <div className="text-muted text-sm">Environment</div>
                <strong>{config.environment}</strong>
              </div>
              <div>
                <div className="text-muted text-sm">Database Connection</div>
                <Badge variant={config.databaseConnected ? "success" : "error"}>
                  {config.databaseConnected ? "Connected" : "Disconnected"}
                </Badge>
              </div>
              <div>
                <div className="text-muted text-sm">SMS Gateway Provider</div>
                <strong>{config.smsProvider}</strong>{" "}
                <Badge variant="info">{config.simulated ? "Simulation Only" : "Live"}</Badge>
              </div>
              <div>
                <div className="text-muted text-sm">SMS Mode</div>
                <strong>{config.smsMode}</strong>
              </div>
              <div>
                <div className="text-muted text-sm">Night Mode Enforcement Window</div>
                <strong>{config.nightModeWindow}</strong>
              </div>
              <div>
                <div className="text-muted text-sm">Max Users Per Organisation</div>
                <strong>{config.maxUsersPerOrganisation}</strong>
              </div>
              <div>
                <div className="text-muted text-sm">Command Timeout</div>
                <strong>{Math.round((config.commandTimeoutMs || 0) / 1000)} seconds</strong>
              </div>
              <div>
                <div className="text-muted text-sm">API Rate Limit</div>
                <strong>{config.apiRateLimitMax} requests / {Math.round((config.apiRateLimitWindowMs || 0) / 60000)} min</strong>
              </div>
              <div>
                <div className="text-muted text-sm">Configured Frontend Origins</div>
                <strong>{config.frontendOriginsConfigured}</strong>
              </div>
            </div>
          </Card>
        ) : null}
      </div>
    </SharedLayout>
  );
}
