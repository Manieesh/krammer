import { useEffect, useState, useCallback } from "react";
import { apiRequest } from "../../api.js";
import { navigate } from "../../navigation.js";
import { Card, Table, Badge, Button, Modal, ConfirmDialog, toast } from "../../components/ui";
import SharedLayout from "../../layouts/SharedLayout.jsx";

export default function SuperAdminOrganisations({ user, onLogout }) {
  const [organisations, setOrganisations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [createOrgOpen, setCreateOrgOpen] = useState(false);
  const [editOrgOpen, setEditOrgOpen] = useState(null);
  const [editOrgName, setEditOrgName] = useState("");
  const [createAdminOpen, setCreateAdminOpen] = useState(null);
  const [orgForm, setOrgForm] = useState({ organisationName: "", adminName: "", adminEmail: "", adminPassword: "" });
  const [adminForm, setAdminForm] = useState({ adminName: "", adminEmail: "", adminPassword: "" });
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiRequest("/management/organisations");
      setOrganisations(data.organisations || []);
      setError("");
    } catch (err) {
      setError(err.message || "Failed to load organisations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleEnterWorkspace = async (org) => {
    try {
      await apiRequest(`/management/organisations/${org._id}/enter`, { method: "POST", body: JSON.stringify({}) });
      navigate("/dashboard");
    } catch (err) {
      toast.error(err.message || "Failed to enter workspace");
    }
  };

  const handleToggleStatus = async (org) => {
    const newStatus = org.status === "active" ? "suspended" : "active";
    const confirmed = window.confirm(`${newStatus === "suspended" ? "Suspend" : "Activate"} ${org.name}?`);
    if (!confirmed) return;
    try {
      await apiRequest(`/management/organisations/${org._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });
      toast.success(`${newStatus === "suspended" ? "Organisation suspended" : "Organisation activated"}`);
      load();
    } catch (err) {
      toast.error(err.message || "Failed to update organisation status");
    }
  };

  const handleDeleteOrg = (org) => {
    setDeleteConfirm(org);
  };

  const confirmDeleteOrg = async (org) => {
    try {
      await apiRequest(`/management/organisations/${org._id}`, { method: "DELETE" });
      toast.success("Organisation permanently deleted");
      setDeleteConfirm(null);
      load();
    } catch (err) {
      toast.error(err.message || "Failed to delete organisation");
    }
  };

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiRequest("/management/organisations", { method: "POST", body: JSON.stringify(orgForm) });
      toast.success("Organisation and Admin account created");
      setOrgForm({ organisationName: "", adminName: "", adminEmail: "", adminPassword: "" });
      setCreateOrgOpen(false);
      load();
    } catch (err) {
      toast.error(err.message || "Failed to create organisation");
    } finally {
      setCreating(false);
    }
  };

  const handleEditOrg = async (e) => {
    e.preventDefault();
    if (!editOrgOpen) return;
    setCreating(true);
    try {
      await apiRequest(`/management/organisations/${editOrgOpen._id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: editOrgName }),
      });
      toast.success("Organisation updated");
      setEditOrgOpen(null);
      setEditOrgName("");
      load();
    } catch (err) {
      toast.error(err.message || "Failed to update organisation");
    } finally {
      setCreating(false);
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    if (!createAdminOpen) return;
    setCreating(true);
    try {
      await apiRequest(`/management/organisations/${createAdminOpen._id}/admins`, { method: "POST", body: JSON.stringify(adminForm) });
      toast.success("Admin account created and linked");
      setAdminForm({ adminName: "", adminEmail: "", adminPassword: "" });
      setCreateAdminOpen(null);
      load();
    } catch (err) {
      toast.error(err.message || "Failed to create admin");
    } finally {
      setCreating(false);
    }
  };

  return (
    <SharedLayout user={user} onLogout={onLogout} currentPage="organisations" workspaceName={null}>
      <div className="superadmin-organisations">
        <header className="page-header">
          <div>
            <h1 className="page-title">Organisation Management</h1>
            <p className="page-subtitle">Create, view, and manage all organisations on the platform</p>
          </div>
          <Button onClick={() => setCreateOrgOpen(true)}>Create Organisation</Button>
        </header>

        {error && <div className="alert alert-error" role="alert">{error}</div>}

        {loading ? (
          <Card>
            <div className="page-loading" role="status" aria-live="polite">
              <div className="loading-spinner" />
              <p>Loading organisations...</p>
            </div>
          </Card>
        ) : (
          <Card>
            <Table
              columns={[
                { field: "name", header: "Organisation", render: (val, row) => (
                  <div>
                    <strong>{val}</strong>
                    <div className="text-muted text-sm">{row._id}</div>
                  </div>
                )},
                { field: "admins", header: "Administrator(s)", render: (val) => (
                  val?.length ? val.map(a => <div key={a._id}><strong>{a.name}</strong> <span className="text-muted">({a.email})</span></div>) : <span className="text-muted">—</span>
                )},
                { field: "userCount", header: "Users", render: (val) => <span>{val} / 5</span> },
                { field: "deviceCount", header: "Devices", sortable: true },
                { field: "status", header: "Status", render: (val) => <Badge variant={val === "active" ? "success" : "warning"}>{val}</Badge> },
                { field: "actions", header: "Actions", render: (_, row) => (
                  <div className="table-actions">
                    {row.status === "active" && (
                      <Button variant="secondary" size="sm" onClick={() => handleEnterWorkspace(row)}>Open Workspace</Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => { setEditOrgOpen(row); setEditOrgName(row.name || ""); }}>Edit</Button>
                    {!row.admins?.length && (
                      <Button variant="secondary" size="sm" onClick={() => { setCreateAdminOpen(row); setAdminForm({ adminName: "", adminEmail: "", adminPassword: "" }); }}>Create Admin</Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => handleToggleStatus(row)}>
                      {row.status === "active" ? "Suspend" : "Activate"}
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => handleDeleteOrg(row)}>Delete</Button>
                  </div>
                )},
              ]}
              data={organisations}
              keyField="_id"
              emptyMessage="No organisations created yet. Click 'Create Organisation' to add the first one."
            />
          </Card>
        )}

        <Modal
          isOpen={createOrgOpen}
          onClose={() => setCreateOrgOpen(false)}
          title="Create Organisation & Admin"
          subtitle="Every organisation is created with its first Admin account."
          size="lg"
        >
          <form onSubmit={handleCreateOrg}>
            <div className="form-grid">
              <div className="form-field">
                <label className="input-label">Organisation Name <span className="required">*</span></label>
                <input
                  type="text"
                  className="input"
                  value={orgForm.organisationName}
                  onChange={(e) => setOrgForm({ ...orgForm, organisationName: e.target.value })}
                  required
                  minLength="2"
                  maxLength="80"
                  placeholder="Enter organisation name"
                />
              </div>
              <div className="form-field">
                <label className="input-label">Admin Full Name <span className="required">*</span></label>
                <input
                  type="text"
                  className="input"
                  value={orgForm.adminName}
                  onChange={(e) => setOrgForm({ ...orgForm, adminName: e.target.value })}
                  required
                  minLength="2"
                  maxLength="80"
                  placeholder="Enter admin full name"
                />
              </div>
              <div className="form-field">
                <label className="input-label">Admin Email <span className="required">*</span></label>
                <input
                  type="email"
                  className="input"
                  value={orgForm.adminEmail}
                  onChange={(e) => setOrgForm({ ...orgForm, adminEmail: e.target.value })}
                  required
                  maxLength="254"
                  placeholder="Enter admin email"
                />
              </div>
              <div className="form-field">
                <label className="input-label">Temporary Password <span className="required">*</span></label>
                <input
                  type="password"
                  className="input"
                  value={orgForm.adminPassword}
                  onChange={(e) => setOrgForm({ ...orgForm, adminPassword: e.target.value })}
                  required
                  minLength="8"
                  maxLength="128"
                  autoComplete="new-password"
                  placeholder="Enter temporary password"
                />
              </div>
            </div>
            <div className="modal-footer">
              <Button variant="secondary" type="button" onClick={() => setCreateOrgOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={creating}>{creating ? "Creating..." : "Create Organisation & Admin"}</Button>
            </div>
          </form>
        </Modal>

        {createAdminOpen && (
          <Modal
            isOpen={!!createAdminOpen}
            onClose={() => setCreateAdminOpen(null)}
            title={`Create Admin for ${createAdminOpen.name}`}
            size="md"
          >
            <form onSubmit={handleCreateAdmin}>
              <div className="form-field">
                <label className="input-label">Admin Full Name <span className="required">*</span></label>
                <input
                  type="text"
                  className="input"
                  value={adminForm.adminName}
                  onChange={(e) => setAdminForm({ ...adminForm, adminName: e.target.value })}
                  required
                  minLength="2"
                  maxLength="80"
                  placeholder="Enter admin full name"
                />
              </div>
              <div className="form-field">
                <label className="input-label">Admin Email <span className="required">*</span></label>
                <input
                  type="email"
                  className="input"
                  value={adminForm.adminEmail}
                  onChange={(e) => setAdminForm({ ...adminForm, adminEmail: e.target.value })}
                  required
                  maxLength="254"
                  placeholder="Enter admin email"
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
                <Button variant="secondary" type="button" onClick={() => setCreateAdminOpen(null)}>Cancel</Button>
                <Button type="submit" disabled={creating}>{creating ? "Creating..." : "Create Admin Account"}</Button>
              </div>
            </form>
          </Modal>
        )}

        {editOrgOpen && (
          <Modal
            isOpen={!!editOrgOpen}
            onClose={() => setEditOrgOpen(null)}
            title={`Edit ${editOrgOpen.name}`}
            size="md"
          >
            <form onSubmit={handleEditOrg}>
              <div className="form-field">
                <label className="input-label">Organisation Name <span className="required">*</span></label>
                <input
                  type="text"
                  className="input"
                  value={editOrgName}
                  onChange={(e) => setEditOrgName(e.target.value)}
                  required
                  minLength="2"
                  maxLength="80"
                  placeholder="Enter organisation name"
                />
              </div>
              <div className="modal-footer">
                <Button variant="secondary" type="button" onClick={() => setEditOrgOpen(null)}>Cancel</Button>
                <Button type="submit" disabled={creating}>{creating ? "Saving..." : "Save Changes"}</Button>
              </div>
            </form>
          </Modal>
        )}

        <ConfirmDialog
          isOpen={!!deleteConfirm}
          onClose={() => setDeleteConfirm(null)}
          onConfirm={() => confirmDeleteOrg(deleteConfirm)}
          title="Delete Organisation"
          message={`Are you sure you want to permanently delete "${deleteConfirm?.name}"? This action cannot be undone. All devices, users, commands, firmware deployments, and incoming replies associated with this organisation will be permanently removed.`}
          confirmLabel="Permanently Delete"
          variant="danger"
        />
      </div>
    </SharedLayout>
  );
}