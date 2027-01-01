import { useEffect, useState, useCallback } from "react";
import { apiRequest } from "../../api.js";
import { Card, Table, Badge, Button, Modal, ConfirmDialog, toast } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

export default function SuperAdminAdministrators({ user, onLogout }) {
  const [administrators, setAdministrators] = useState([]);
  const [organisations, setOrganisations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [createAdminOpen, setCreateAdminOpen] = useState(false);
  const [adminForm, setAdminForm] = useState({ organisationId: "", adminName: "", adminEmail: "", adminPassword: "" });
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
          <Button onClick={() => { setCreateAdminOpen(true); setAdminForm({ organisationId: organisations[0]?._id || "", adminName: "", adminEmail: "", adminPassword: "" }); }}>Create Administrator</Button>
        </header>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        {loading ? (
          <Card>
            <div className="page-loading" role="status" aria-live="polite">
              <div className="loading-spinner" />
              <p>Loading administrators...</p>
            </div>
          </Card>
        ) : (
          <Card>
            <Table
              columns={[
                { field: "name", header: "Administrator", render: (val) => <strong>{val}</strong> },
                { field: "email", header: "Email" },
                { field: "organisationName", header: "Organisation" },
                { field: "accountStatus", header: "Status", render: (val) => <Badge variant={val === "active" ? "success" : "neutral"}>{val}</Badge> },
                { field: "createdAt", header: "Created", render: (val) => new Date(val).toLocaleDateString() },
                { field: "actions", header: "Actions", render: (_, row) => (
                  <div className="table-actions">
                    <Button variant="danger" size="sm" onClick={() => setDeleteConfirm(row)}>Delete</Button>
                  </div>
                )},
              ]}
              data={administrators}
              keyField="_id"
              emptyMessage="No administrator accounts created yet."
            />
          </Card>
        )}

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
              <div className="form-field">
                <label className="input-label">Temporary Password <span className="required">*</span></label>
                <input
                  type="password"
                  className="input"
                  value={adminForm.adminPassword}
                  onChange={(e) => setAdminForm({ ...adminForm, adminPassword: e.target.value })}
                  required
                  minLength="8"
                  maxLength="128"
                  autoComplete="new-password"
                  placeholder="Enter temporary password"
                />
              </div>
              <div className="modal-footer">
                <Button variant="secondary" type="button" onClick={() => setCreateAdminOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={creating}>{creating ? "Creating..." : "Create Administrator"}</Button>
              </div>
            </form>
          </Modal>
        )}

        <ConfirmDialog
          isOpen={!!deleteConfirm}
          onClose={() => setDeleteConfirm(null)}
          onConfirm={() => confirmDeleteAdmin(deleteConfirm)}
          title="Delete Administrator"
          message={`Are you sure you want to delete administrator "${deleteConfirm?.name}"? This action cannot be undone.`}
          confirmLabel="Delete"
          variant="danger"
        />
      </div>
    </SharedLayout>
  );
}