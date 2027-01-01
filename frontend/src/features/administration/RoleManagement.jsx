import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../api.js";
import "./RoleManagement.css";
import { navigate } from "../../navigation.js";
import SharedLayout from "../../layouts/SharedLayout.jsx";
import PasswordInput from "../../components/PasswordInput.jsx";

const emptyOrg = { organisationName: "", adminName: "", adminEmail: "", adminPassword: "" };
const emptyUser = { name: "", email: "", password: "" };
const emptyAdmin = { adminName: "", adminEmail: "", adminPassword: "" };

export default function RoleManagement({ role, user, onLogout }) {
  const [organisations, setOrganisations] = useState([]);
  const [users, setUsers] = useState([]);
  const [organisation, setOrganisation] = useState(null);
  const [remaining, setRemaining] = useState(5);
  const [orgForm, setOrgForm] = useState(emptyOrg);
  const [userForm, setUserForm] = useState(emptyUser);
  const [adminOrg, setAdminOrg] = useState(null);
  const [adminForm, setAdminForm] = useState(emptyAdmin);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [resetCredential, setResetCredential] = useState(null);
  const [userSearch, setUserSearch] = useState("");
  const [editingUser, setEditingUser] = useState(null);
  const [editUserForm, setEditUserForm] = useState({ name: "", email: "" });

  const load = useCallback(async (signal) => {
    if (role === "superadmin") {
      const data = await apiRequest("/management/organisations", { signal });
      setOrganisations(data.organisations || []);
    } else {
      const data = await apiRequest("/management/users", { signal });
      setUsers(data.users || []);
      setOrganisation(data.organisation || null);
      setRemaining(data.remaining ?? Math.max(0, 5 - (data.users || []).length));
    }
  }, [role]);
  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve()
      .then(() => load(controller.signal))
      .catch((error) => { if (error.name !== "AbortError") setMessage(error.message || "Unable to load organisation data."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [load]);

  async function enterOrganisation(org) {
    setBusy(true); setMessage("");
    try {
      await apiRequest(`/management/organisations/${org._id}/enter`, { method: "POST", body: JSON.stringify({}) });
      navigate("/dashboard");
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }

  async function createOrganisation(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      await apiRequest("/management/organisations", { method: "POST", body: JSON.stringify(orgForm) });
      setOrgForm(emptyOrg); setMessage("Organisation and Admin account created."); await load();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  async function createUser(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const data = await apiRequest("/management/users", { method: "POST", body: JSON.stringify(userForm) });
      setResetCredential({ name: userForm.name, password: data.temporaryPassword });
      setUserForm(emptyUser); setMessage("User account created and disabled. Activate it when it is ready to sign in."); await load();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }

  async function createAdmin(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      await apiRequest(`/management/organisations/${adminOrg._id}/admins`, { method: "POST", body: JSON.stringify(adminForm) });
      setAdminOrg(null); setAdminForm(emptyAdmin); setMessage("Admin account created and linked successfully."); await load();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }

  async function toggleOrganisation(org) {
    if (!window.confirm(`${org.status === "active" ? "Suspend" : "Activate"} ${org.name}?`)) return;
    setBusy(true); setMessage("");
    try {
      await apiRequest(`/management/organisations/${org._id}/status`, { method: "PATCH", body: JSON.stringify({ status: org.status === "active" ? "suspended" : "active" }) });
      setMessage(org.status === "active" ? "Organisation suspended. Its active accounts have been disabled." : "Organisation reactivated. Previously active accounts have been restored.");
      await load();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  async function toggleUser(item) {
    if (!window.confirm(`${item.accountStatus === "active" ? "Deactivate" : "Activate"} ${item.name}'s account?`)) return;
    setBusy(true); setMessage("");
    try {
      await apiRequest(`/management/users/${item._id}/status`, { method: "PATCH", body: JSON.stringify({ status: item.accountStatus === "active" ? "disabled" : "active" }) });
      setMessage(item.accountStatus === "active" ? "User account deactivated." : "User account activated.");
      await load();
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  }
  async function resetUserAccess(item) {
    if (!window.confirm(`Reset sign-in access for ${item.name}? Their current sessions will end.`)) return;
    setBusy(true); setMessage("");
    try {
      const data = await apiRequest(`/management/users/${item._id}/reset-access`, { method: "POST", body: JSON.stringify({}) });
      setResetCredential({ name: item.name, password: data.temporaryPassword });
      setMessage(data.message);
    } catch (error) { setMessage(error.message || "Unable to reset user access."); }
    finally { setBusy(false); }
  }

  async function saveEditUser(event) {
    event.preventDefault();
    if (!editingUser) return;
    setBusy(true); setMessage("");
    try {
      await apiRequest(`/management/users/${editingUser._id}`, { method: "PATCH", body: JSON.stringify(editUserForm) });
      setEditingUser(null);
      setMessage("User details updated.");
      await load();
    } catch (error) { setMessage(error.message || "Unable to update user."); }
    finally { setBusy(false); }
  }

  async function deleteUser(item) {
    if (!window.confirm(`Permanently delete user "${item.name}" (${item.email})? This frees 1 user slot and cannot be undone.`)) return;
    setBusy(true); setMessage("");
    try {
      await apiRequest(`/management/users/${item._id}`, { method: "DELETE" });
      setMessage("User account deleted.");
      await load();
    } catch (error) { setMessage(error.message || "Unable to delete user."); }
    finally { setBusy(false); }
  }

  async function copyTemporaryPassword(password) {
    try {
      await navigator.clipboard.writeText(password);
      setMessage("Temporary password copied.");
    } catch {
      setMessage("Could not copy automatically. Select the temporary password and copy it manually.");
    }
  }

  function handleLayoutNavigate(item) {
    if (item === "dashboard" || item === "devices") navigate("/dashboard");
    if (item === "manage-devices" || item === "manage") navigate("/dashboard/manage-devices");
    if (item === "commands" || item === "history") navigate("/dashboard/commands");
    if (item === "gateway") navigate("/dashboard/sms-gateway");
    if (item === "users") navigate("/admin/users");
  }

  return <SharedLayout user={user} onLogout={onLogout} currentPage={role === "superadmin" ? "platform" : "users"} onNavigate={handleLayoutNavigate} workspaceName={organisation?.name}>
    <main className="role-management">
    <header className="role-management-header">
      <div><span className="role-management-brand">KRAMMER</span><h1>{role === "superadmin" ? "Platform Control Center" : "Organisation Admin"}</h1><p>{role === "superadmin" ? "Manage organisations and their Admin accounts." : `${organisation?.name || "Organisation"} · Manage users and organisation access · ${user?.name || "Admin"}`}</p></div>
    </header>
    {message && <p className="role-message" role="alert">{message}</p>}
    {loading && <p className="role-message" role="status">Loading {role === "superadmin" ? "organisations" : "users"}...</p>}
    {!loading && message && <button type="button" className="role-secondary-button" onClick={() => { setLoading(true); setMessage(""); load().catch(error => setMessage(error.message)).finally(() => setLoading(false)); }}>Retry</button>}
    {loading ? null : role === "superadmin" ? <>
      <section className="role-panel"><h2>Create Organisation & Admin</h2><p>Every organisation is created with its first Admin account.</p>
        <form className="role-form" onSubmit={createOrganisation}>
          <label>Organisation name<input required minLength="2" maxLength="80" value={orgForm.organisationName} onChange={e=>setOrgForm({...orgForm,organisationName:e.target.value})}/></label>
          <label>Admin full name<input required minLength="2" maxLength="80" value={orgForm.adminName} onChange={e=>setOrgForm({...orgForm,adminName:e.target.value})}/></label>
          <label>Admin email<input required type="email" value={orgForm.adminEmail} onChange={e=>setOrgForm({...orgForm,adminEmail:e.target.value})}/></label>
          <PasswordInput label="Temporary password" required minLength="8" maxLength="128" value={orgForm.adminPassword} onChange={e=>setOrgForm({...orgForm,adminPassword:e.target.value})} autoComplete="new-password" />
          <button disabled={busy}>{busy ? "Please wait..." : "Create Organisation & Admin"}</button>
        </form>
      </section>
      <section className="role-panel"><h2>Organisations ({organisations.length})</h2>
        <div className="role-table-wrap"><table><thead><tr><th>Organisation</th><th>Admin</th><th>Users</th><th>Devices</th><th>Status</th><th>Action</th></tr></thead><tbody>
          {organisations.map(org=><tr key={org._id}><td>{org.name}</td><td>{org.admins?.map(a=>a.name+" ("+a.email+")").join(", ") || "—"}</td><td>{org.userCount}</td><td>{org.deviceCount}</td><td>{org.status}</td><td className="role-org-actions"><button disabled={busy || org.status!=="active"} className="role-secondary-button" onClick={()=>enterOrganisation(org)}>Open Workspace</button>{!org.admins?.length && <button disabled={busy} className="role-secondary-button" onClick={()=>{setAdminOrg(org);setAdminForm(emptyAdmin);setMessage("");}}>Create Admin</button>}<button disabled={busy} className="role-secondary-button" onClick={()=>toggleOrganisation(org)}>{org.status==="active"?"Suspend":"Activate"}</button></td></tr>)}
          {!organisations.length && <tr><td colSpan="5">No organisations created yet.</td></tr>}
        </tbody></table></div>
        {adminOrg && <form className="role-form role-admin-form" onSubmit={createAdmin}><div className="role-admin-form-heading"><h3>Create Admin for {adminOrg.name}</h3><button type="button" className="role-secondary-button" onClick={()=>setAdminOrg(null)}>Cancel</button></div><label>Admin full name<input required minLength="2" value={adminForm.adminName} onChange={e=>setAdminForm({...adminForm,adminName:e.target.value})}/></label><label>Admin email<input required type="email" value={adminForm.adminEmail} onChange={e=>setAdminForm({...adminForm,adminEmail:e.target.value})}/></label><PasswordInput label="Temporary password" required minLength="8" value={adminForm.adminPassword} onChange={e=>setAdminForm({...adminForm,adminPassword:e.target.value})} autoComplete="new-password" /><button disabled={busy}>{busy ? "Please wait..." : "Create Admin Account"}</button></form>}
      </section>
    </> : <>
      <section className="role-panel"><div className="role-panel-title"><div><h2>Create User Account</h2><p>New accounts are created disabled. Activate each account after sharing its login details securely.</p></div><strong>{users.length} of 5 · {remaining} remaining</strong></div>
        <form className="role-form role-user-form" onSubmit={createUser}>
          <label>Full name<input required minLength="2" maxLength="80" value={userForm.name} onChange={e=>setUserForm({...userForm,name:e.target.value})}/></label>
          <label>Email / Login ID<input required type="email" maxLength="254" value={userForm.email} onChange={e=>setUserForm({...userForm,email:e.target.value})}/></label>
          <PasswordInput label="Temporary password" required minLength="8" maxLength="128" value={userForm.password} onChange={e=>setUserForm({...userForm,password:e.target.value})} autoComplete="new-password" />
          <button disabled={busy || remaining<=0}>{busy ? "Please wait..." : remaining<=0 ? "User Limit Reached" : "Create User Account"}</button>
        </form>
      </section>
      <section className="role-panel"><div className="role-panel-title"><h2>Users in {organisation?.name || "Your Organisation"}</h2><input type="search" value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search name or email" style={{ maxWidth: "240px", padding: "8px 12px", borderRadius: "8px", border: "1px solid var(--color-border)" }} /></div><div className="role-table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Action</th></tr></thead><tbody>
        {users.filter((item) => `${item.name} ${item.email}`.toLowerCase().includes(userSearch.trim().toLowerCase())).map(item=><tr key={item._id}><td>{item.name}</td><td>{item.email}</td><td><span className={item.accountStatus==="active"?"role-status-active":"role-status-disabled"}>{item.accountStatus}</span></td><td><button disabled={busy} className="role-secondary-button" onClick={()=>{setEditingUser(item);setEditUserForm({name:item.name,email:item.email});}}>Edit</button> <button disabled={busy} className="role-secondary-button" onClick={()=>toggleUser(item)}>{item.accountStatus==="active"?"Deactivate":"Activate"}</button> <button disabled={busy} className="role-secondary-button" onClick={()=>resetUserAccess(item)}>Reset Access</button> <button disabled={busy} className="role-secondary-button" style={{ color: "var(--color-error-text)" }} onClick={()=>deleteUser(item)}>Delete</button></td></tr>)}
        {!users.length && <tr><td colSpan="4">No user accounts created yet.</td></tr>}
      </tbody></table></div>
      {editingUser && <form className="role-form role-admin-form" onSubmit={saveEditUser}><div className="role-admin-form-heading"><h3>Edit {editingUser.name}</h3><button type="button" className="role-secondary-button" onClick={()=>setEditingUser(null)}>Cancel</button></div><label>Full name<input required minLength="2" maxLength="80" value={editUserForm.name} onChange={e=>setEditUserForm({...editUserForm,name:e.target.value})}/></label><label>Email<input required type="email" maxLength="254" value={editUserForm.email} onChange={e=>setEditUserForm({...editUserForm,email:e.target.value})}/></label><button disabled={busy}>{busy ? "Saving..." : "Save Changes"}</button></form>}
      </section>
      {resetCredential && <section className="role-reset-credential" role="status"><strong>Temporary access for {resetCredential.name}</strong><code>{resetCredential.password}</code><p>Copy and share this password securely. It will not be shown again.</p><button className="role-secondary-button" onClick={() => copyTemporaryPassword(resetCredential.password)}>Copy password</button><button className="role-secondary-button" onClick={() => setResetCredential(null)}>Close</button></section>}
    </>}
    </main>
  </SharedLayout>;
}
