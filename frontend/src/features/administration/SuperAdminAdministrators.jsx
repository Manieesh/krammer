import { useEffect, useState, useCallback, useMemo } from "react";
import { apiRequest } from "../../api.js";
import { Card, Table, Badge, Button, Input, Modal, ConfirmDialog, toast } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

export default function SuperAdminAdministrators({ user, onLogout }) {
  const [administrators, setAdministrators] = useState([]);
  const [organisations, setOrganisations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [orgFilter, setOrgFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [createAdminOpen, setCreateAdminOpen] = useState(false);
  const [editAdminOpen, setEditAdminOpen] = useState(null);
  const [adminForm, setAdminForm] = useState({ organisationId: "", adminName: "", adminEmail: "", adminPassword: "" });
  const [editForm, setEditForm] = useState({ name: "", email: "", organisationId: "" });
  const [resetCredential, setResetCredential] = useState(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [adminsRes, orgsRes] = await Promise.all([
        apiRequest("/management/administrators"),
        apiRequest("/management/organisations"),
      ]);
      setAdministrators(adminsRes.administrators || []);
      setOrganisations(orgsRes.organisations || []);
      setError("");
    } catch (err) {
      setError(err.message || "Failed to load administrators");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filteredAdmins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return administrators.filter((a) => {
      if (orgFilter && String(a.organisationId) !== orgFilter) return false;
      if (statusFilter && a.accountStatus !== statusFilter) return false;
      if (!q) return true;
      return `${a.name || ""} ${a.email || ""} ${a.organisationName || ""}`.toLowerCase().includes(q);
    });
  }, [administrators, search, orgFilter, statusFilter]);

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    if (!adminForm.organisationId) {
      toast.error("Please select an organisation");
      return;
    }
    setCreating(true);
    try {
      await apiRequest(`/management/organisations/${adminForm.organisationId}/admins`, {
        method: "POST",
        body: JSON.stringify({
          adminName: adminForm.adminName,
          adminEmail: adminForm.adminEmail,
          adminPassword: adminForm.adminPassword,
        }),
      });
      toast.success("Administrator account created and linked successfully");
      setAdminForm({ organisationId: "", adminName: "", adminEmail: "", adminPassword: "" });
      setCreateAdminOpen(false);
      load();
    } catch (err) {
      toast.error(err.message || "Failed to create administrator");
    } finally {
      setCreating(false);
    }
  };

  const handleEditAdmin = async (e) => {
    e.preventDefault();
    if (!editAdminOpen) return;
    setCreating(true);
    try {
      await apiRequest(`/management/administrators/${editAdminOpen._id}`, {
        method: "PATCH",
        body: JSON.stringify(editForm),
      });
      toast.success("Administrator details updated");
      setEditAdminOpen(null);
      load();
    } catch (err) {
      toast.error(err.message || "Failed to update administrator");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (admin) => {
    const nextStatus = admin.accountStatus === "active" ? "disabled" : "active";
    if (!window.confirm(`${nextStatus === "disabled" ? "Disable" : "Activate"} administrator "${admin.name}"?`)) return;
    try {
      await apiRequest(`/management/administrators/${admin._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      toast.success(`Administrator ${nextStatus === "active" ? "activated" : "disabled"}`);
      load();
    } catch (err) {
      toast.error(err.message || "Failed to update administrator status");
    }
  };

  const handleResetAccess = async (admin) => {
    if (!window.confirm(`Reset password for "${admin.name}"? Their active sessions will be ended.`)) return;
    try {
      const data = await apiRequest(`/management/administrators/${admin._id}/reset-access`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setResetCredential({ name: admin.name, password: data.temporaryPassword });
      toast.success("Temporary password generated");
    } catch (err) {
      toast.error(err.message || "Failed to reset administrator access");
    }
  };

  const confirmDeleteAdmin = async (admin) => {
    if (!admin) return;
    try {
      await apiRequest(`/management/administrators/${admin._id}`, { method: "DELETE" });
      toast.success("Administrator account deleted");
      setDeleteConfirm(null);
      load();
    } catch (err) {
      toast.error(err.message || "Failed to delete administrator");
    }
  };

  if (loading) {
    return (
      <SharedLayout user={user} onLogout={onLogout} currentPage="administrators" workspaceName={null}>
        <div className="page-loading" role="status" aria-live="polite">
          <div className="loading-spinner-lg" />
          <p>Loading administrators...</p>
        </div>
      </SharedLayout>
    );
  }

  return (
    <SharedLayout user={user} onLogout={onLogout} currentPage="administrators" workspaceName={null}>
      <div className="superadmin-administrators">
        <header className="page-header">
          <div>
            <h1 className="page-title">Administrator Management</h1>
            <p className="page-subtitle">Manage platform administrators across all organisations</p>
          </div>
          <Button onClick={() => { setCreateAdminOpen(true); setAdminForm({ organisationId: organisations[0]?._id || "", adminName: "", adminEmail: "", adminPassword: "" }); }}>
            Create Administrator
          </Button>
        </header>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        {resetCredential && (
          <Card style={{ marginBottom: "var(--space-4)", padding: "var(--space-4)", border: "1px solid var(--color-brand-primary)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)", flexWrap: "wrap" }}>
              <div>
                <strong>Temporary password for {resetCredential.name}: </strong>
                <code style={{ padding: "2px 6px", background: "var(--color-neutral-100)", borderRadius: "4px" }}>{resetCredential.password}</code>
                <div className="text-muted text-sm">Share securely. It will not be shown again.</div>
              </div>
              <div style={{ display: "flex", gap: "var(--space-2)" }}>
                <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard?.writeText(resetCredential.password); toast.success("Copied to clipboard"); }}>Copy</Button>
                <Button size="sm" variant="secondary" onClick={() => setResetCredential(null)}>Dismiss</Button>
              </div>
            </div>
          </Card>
        )}

        <Card style={{ marginBottom: "var(--space-4)", padding: "var(--space-4)" }}>
          <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", alignItems: "center" }}>
            <input
              type="search"
              className="input"
              style={{ flex: "1 1 220px" }}
              placeholder="Search administrator name, email, or organisation..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select className="input select" style={{ flex: "0 1 220px" }} value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} aria-label="Filter by organisation">
              <option value="">All Organisations</option>
              {organisations.map((org) => <option key={org._id} value={org._id}>{org.name}</option>)}
            </select>
            <select className="input select" style={{ flex: "0 1 160px" }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>
        </Card>

        <Card>
          <Table
            columns={[
              { field: "name", header: "Administrator", sortable: true, render: (val) => <strong>{val}</strong> },
              { field: "email", header: "Email", sortable: true },
              { field: "organisationName", header: "Organisation", sortable: true },
              { field: "accountStatus", header: "Status", render: (val) => <Badge variant={val === "active" ? "success" : "neutral"}>{val}</Badge> },
              { field: "createdAt", header: "Created", render: (val) => new Date(val).toLocaleDateString() },
              { field: "actions", header: "Actions", render: (_, row) => (
                <div className="table-actions">
                  <Button variant="secondary" size="sm" onClick={() => { setEditAdminOpen(row); setEditForm({ name: row.name || "", email: row.email || "", organisationId: row.organisationId || "" }); }}>Edit</Button>
                  <Button variant="secondary" size="sm" onClick={() => handleToggleStatus(row)}>{row.accountStatus === "active" ? "Disable" : "Activate"}</Button>
                  <Button variant="secondary" size="sm" onClick={() => handleResetAccess(row)}>Reset Password</Button>
                  <Button variant="danger" size="sm" onClick={() => setDeleteConfirm(row)}>Delete</Button>
                </div>
              )},
            ]}
            data={filteredAdmins}
            keyField="_id"
            emptyMessage="No administrator accounts match the current filters."
          />
        </Card>

        {createAdminOpen && (
          <Modal
            isOpen={!!createAdminOpen}
            onClose={() => setCreateAdminOpen(false)}
            title="Create Administrator"
            size="md"
          >
            <form onSubmit={handleCreateAdmin}>
              <div className="form-field">
                <label className="input-label">Organisation <span className="required">*</span></label>
                <select
                  className="input select"
                  value={adminForm.organisationId}
                  onChange={(e) => setAdminForm({ ...adminForm, organisationId: e.target.value })}
                  required
                >
                  <option value="">Select organisation</option>
                  {organisations.map(org => <option key={org._id} value={org._id}>{org.name}</option>)}
                </select>
              </div>
              <div className="form-field">
                <label className="input-label">Full Name <span className="required">*</span></label>
                <input
                  type="text"
                  className="input"
                  value={adminForm.adminName}
                  onChange={(e) => setAdminForm({ ...adminForm, adminName: e.target.value })}
                  required
                  minLength="2"
                  maxLength="80"
                  placeholder="Enter administrator full name"
                />
              </div>
              <div className="form-field">
                <label className="input-label">Email <span className="required">*</span></label>
                <input
                  type="email"
                  className="input"
                  value={adminForm.adminEmail}
                  onChange={(e) => setAdminForm({ ...adminForm, adminEmail: e.target.value })}
                  required
                  maxLength="254"
                  placeholder="Enter administrator email"
                />
              </div>
              <Input
                label="Temporary Password"
                type="password"
                value={adminForm.adminPassword}
                onChange={(e) => setAdminForm({ ...adminForm, adminPassword: e.target.value })}
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                placeholder="Enter temporary password"
              />
              <div className="modal-footer">
                <Button variant="secondary" type="button" onClick={() => setCreateAdminOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={creating}>{creating ? "Creating..." : "Create Administrator"}</Button>
              </div>
            </form>
          </Modal>
        )}

        {editAdminOpen && (
          <Modal
            isOpen={!!editAdminOpen}
            onClose={() => setEditAdminOpen(null)}
            title={`Edit ${editAdminOpen.name}`}
            size="md"
          >
            <form onSubmit={handleEditAdmin}>
              <div className="form-field">
                <label className="input-label">Full Name <span className="required">*</span></label>
                <input
                  type="text"
                  className="input"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  required
                  minLength="2"
                  maxLength="80"
                />
              </div>
              <div className="form-field">
                <label className="input-label">Email <span className="required">*</span></label>
                <input
                  type="email"
                  className="input"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  required
                  maxLength="254"
                />
              </div>
              <div className="form-field">
                <label className="input-label">Organisation <span className="required">*</span></label>
                <select
                  className="input select"
                  value={editForm.organisationId}
                  onChange={(e) => setEditForm({ ...editForm, organisationId: e.target.value })}
                  required
                >
                  {organisations.map(org => <option key={org._id} value={org._id}>{org.name}</option>)}
                </select>
              </div>
              <div className="modal-footer">
                <Button variant="secondary" type="button" onClick={() => setEditAdminOpen(null)}>Cancel</Button>
                <Button type="submit" disabled={creating}>{creating ? "Saving..." : "Save Changes"}</Button>
              </div>
            </form>
          </Modal>
        )}

        <ConfirmDialog
          isOpen={!!deleteConfirm}
          onClose={() => setDeleteConfirm(null)}
          onConfirm={() => confirmDeleteAdmin(deleteConfirm)}
          title="Delete Administrator"
          message={`Are you sure you want to permanently delete administrator "${deleteConfirm?.name}" (${deleteConfirm?.email}) from "${deleteConfirm?.organisationName}"? This action cannot be undone.`}
          confirmLabel="Delete"
          variant="danger"
        />
      </div>
    </SharedLayout>
  );
}
