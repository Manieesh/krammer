import { useEffect, useState } from "react";
import { apiRequest } from "../api.js";
import "../styles/RoleManagement.css";
import { navigate } from "../navigation.js";

const emptyOrg = { organisationName: "", adminName: "", adminEmail: "", adminPassword: "" };
const emptyUser = { name: "", email: "", password: "" };
const emptyAdmin = { adminName: "", adminEmail: "", adminPassword: "" };

export default function RoleManagement({ role, user, onLogout }) {
  const [organisations, setOrganisations] = useState([]);
  const [users, setUsers] = useState([]);
  const [orgForm, setOrgForm] = useState(emptyOrg);
  const [userForm, setUserForm] = useState(emptyUser);
  const [adminOrg, setAdminOrg] = useState(null);
  const [adminForm, setAdminForm] = useState(emptyAdmin);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    if (role === "superadmin") {
      const data = await apiRequest("/management/organisations");
      setOrganisations(data.organisations || []);
    } else {
      const data = await apiRequest("/management/users");
      setUsers(data.users || []);
    }
  }
  useEffect(() => { load().catch((error) => setMessage(error.message)); }, [role]);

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
      await apiRequest("/management/users", { method: "POST", body: JSON.stringify(userForm) });
      setUserForm(emptyUser); setMessage("User account created successfully."); await load();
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
    try { await apiRequest(`/management/organisations/${org._id}/status`, { method: "PATCH", body: JSON.stringify({ status: org.status === "active" ? "suspended" : "active" }) }); await load(); }
    catch (error) { setMessage(error.message); }
  }
  async function toggleUser(item) {
    try { await apiRequest(`/management/users/${item._id}/status`, { method: "PATCH", body: JSON.stringify({ status: item.accountStatus === "active" ? "disabled" : "active" }) }); await load(); }
    catch (error) { setMessage(error.message); }
  }

  return <main className="role-management">
    <header className="role-management-header">
      <div><span className="role-management-brand">KRAMMER</span><h1>{role === "superadmin" ? "Platform Control Center" : "Manage User Accounts"}</h1><p>{role === "superadmin" ? "Manage organisations and their Admin accounts." : `Create and manage up to five user accounts · ${user?.name || "Admin"}`}</p></div>
      <button className="role-secondary-button" onClick={onLogout}>Log out</button>
    </header>
    {message && <p className="role-message" role="status">{message}</p>}
    {role === "superadmin" ? <>
      <section className="role-panel"><h2>Create Organisation & Admin</h2><p>Every organisation is created with its first Admin account.</p>
        <form className="role-form" onSubmit={createOrganisation}>
          <label>Organisation name<input required minLength="2" value={orgForm.organisationName} onChange={e=>setOrgForm({...orgForm,organisationName:e.target.value})}/></label>
          <label>Admin full name<input required value={orgForm.adminName} onChange={e=>setOrgForm({...orgForm,adminName:e.target.value})}/></label>
          <label>Admin email<input required type="email" value={orgForm.adminEmail} onChange={e=>setOrgForm({...orgForm,adminEmail:e.target.value})}/></label>
          <label>Temporary password<input required type="password" minLength="8" value={orgForm.adminPassword} onChange={e=>setOrgForm({...orgForm,adminPassword:e.target.value})}/></label>
          <button disabled={busy}>{busy ? "Creating..." : "Create Organisation & Admin"}</button>
        </form>
      </section>
      <section className="role-panel"><h2>Organisations ({organisations.length})</h2>
        <div className="role-table-wrap"><table><thead><tr><th>Organisation / ID</th><th>Admin</th><th>Users</th><th>Devices</th><th>Status</th><th>Action</th></tr></thead><tbody>
          {organisations.map(org=><tr key={org._id}><td>{org.name}<small className="role-org-code">{org.organisationCode || "ID pending"}</small></td><td>{org.admins?.map(a=>a.name+" ("+a.email+")").join(", ") || "—"}</td><td>{org.userCount}</td><td>{org.deviceCount}</td><td>{org.status}</td><td className="role-org-actions"><button className="role-secondary-button" onClick={()=>enterOrganisation(org)}>Open Workspace</button>{!org.admins?.length && <button className="role-secondary-button" onClick={()=>{setAdminOrg(org);setAdminForm(emptyAdmin);setMessage("");}}>Create Admin</button>}<button className="role-secondary-button" onClick={()=>toggleOrganisation(org)}>{org.status==="active"?"Suspend":"Activate"}</button></td></tr>)}
          {!organisations.length && <tr><td colSpan="6">No organisations created yet.</td></tr>}
        </tbody></table></div>
        {adminOrg && <form className="role-form role-admin-form" onSubmit={createAdmin}><div className="role-admin-form-heading"><h3>Create Admin for {adminOrg.name}</h3><button type="button" className="role-secondary-button" onClick={()=>setAdminOrg(null)}>Cancel</button></div><label>Admin full name<input required minLength="2" value={adminForm.adminName} onChange={e=>setAdminForm({...adminForm,adminName:e.target.value})}/></label><label>Admin email<input required type="email" value={adminForm.adminEmail} onChange={e=>setAdminForm({...adminForm,adminEmail:e.target.value})}/></label><label>Temporary password<input required type="password" minLength="8" value={adminForm.adminPassword} onChange={e=>setAdminForm({...adminForm,adminPassword:e.target.value})}/></label><button disabled={busy}>{busy ? "Creating..." : "Create Admin Account"}</button></form>}
      </section>
    </> : <>
      <section className="role-panel"><div className="role-panel-title"><div><h2>Create User Account</h2><p>Create up to five user accounts. New accounts start inactive until you activate them.</p></div><strong>{users.length} / 5 accounts</strong></div>
        <form className="role-form" onSubmit={createUser}>
          <label>Full name<input required value={userForm.name} onChange={e=>setUserForm({...userForm,name:e.target.value})}/></label>
          <label>Email / Login ID<input required type="email" value={userForm.email} onChange={e=>setUserForm({...userForm,email:e.target.value})}/></label>
          <label>Temporary password<input required type="password" minLength="8" value={userForm.password} onChange={e=>setUserForm({...userForm,password:e.target.value})}/></label>
          <button disabled={busy || users.length>=5}>{busy ? "Creating..." : "Create User Account"}</button>
        </form>
      </section>
      <section className="role-panel"><h2>Your User Accounts</h2><div className="role-table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Action</th></tr></thead><tbody>
        {users.map(item=><tr key={item._id}><td>{item.name}</td><td>{item.email}</td><td>{item.accountStatus}</td><td><button className="role-secondary-button" onClick={()=>toggleUser(item)}>{item.accountStatus==="active"?"Deactivate":"Reactivate"}</button></td></tr>)}
        {!users.length && <tr><td colSpan="4">No user accounts created yet.</td></tr>}
      </tbody></table></div></section>
    </>}
  </main>;
}
