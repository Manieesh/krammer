export default function ManageDevicesPage({ managed, devicesCount, manageSearch, onManageSearchChange, hasAdminAccess, label, onAddDevice, onEditDevice, onDeleteDevice, onOpenDevice }) {
  return (
    <section className="manage-devices-page">
      <header className="dashboard-header">
        <div className="dashboard-heading"><h1>Manage Devices</h1><p>Add, edit, remove and review registered IoT devices.</p></div>
        <div className="dashboard-header-actions">{hasAdminAccess && <button type="button" className="add-device-btn" onClick={onAddDevice}>+ Add Device</button>}</div>
      </header>
      <section className="content dashboard-content"><div className="manage-table-card">
        <div className="manage-table-heading"><div><h2>Device Inventory</h2><p>{managed.length} of {devicesCount} registered devices</p></div>
          <input type="search" value={manageSearch} onChange={(event) => onManageSearchChange(event.target.value)} placeholder="Search name, serial ID or SIM" />
        </div>
        <div className="mobile-device-list" aria-label="Device inventory cards">
          {managed.map((device) => <article className="mobile-device-card" key={device.id} role="link" tabIndex={0} onClick={() => onOpenDevice(device.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpenDevice(device.id); } }}>
            <div className="mobile-device-card-heading"><strong>{label(device)}</strong><span className={"status " + (device.online ? "" : "offline")}>{device.online ? "Simulated online" : "Simulated offline"}</span></div>
            <dl><div><dt>Serial ID</dt><dd>{device.hardwareId}</dd></div><div><dt>SIM Number</dt><dd>{device.sim}</dd></div><div><dt>Simulated valve</dt><dd className={device.open ? "mobile-valve-open" : "mobile-valve-closed"}>{device.open ? "SIMULATED OPEN" : "SIMULATED CLOSED"}</dd></div></dl>
            <div className="mobile-device-actions">
              {hasAdminAccess && <button type="button" className="table-action" onClick={(event) => { event.stopPropagation(); onEditDevice(device, event); }}>Edit</button>}
              {hasAdminAccess && <button type="button" className="table-action danger" onClick={(event) => { event.stopPropagation(); onDeleteDevice(device.id); }}>Delete</button>}
              <button type="button" className="table-action" onClick={(event) => { event.stopPropagation(); onOpenDevice(device.id); }}>View</button>
            </div>
          </article>)}
          {!managed.length && <p className="mobile-device-empty">No devices match your search.</p>}
        </div>
        <div className="table-scroll"><table className={`manage-table${managed.length ? "" : " is-empty"}`}>
          <thead><tr><th>Device</th><th>Serial ID</th><th>SIM Number</th><th>Configured connection</th><th>Simulated valve</th><th>Actions</th></tr></thead>
          <tbody>{managed.map((device) => <tr key={device.id} tabIndex={0} className="manage-device-row" onClick={() => onOpenDevice(device.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpenDevice(device.id); } }}>
            <td><strong>{label(device)}</strong></td><td>{device.hardwareId}</td><td>{device.sim}</td>
            <td><span className={"status " + (device.online ? "" : "offline")}>{device.online ? "Simulated online" : "Simulated offline"}</span></td>
            <td><span className={"valve-state " + (device.open ? "" : "closed")}>{device.open ? "SIMULATED OPEN" : "SIMULATED CLOSED"}</span></td>
            <td>{hasAdminAccess && <button className="table-action" onClick={(event) => { event.stopPropagation(); onEditDevice(device, event); }}>Edit</button>} {hasAdminAccess && <button className="table-action danger" onClick={(event) => { event.stopPropagation(); onDeleteDevice(device.id); }}>Delete</button>} <button className="table-action" onClick={() => onOpenDevice(device.id)}>View</button></td>
          </tr>)}
          {!managed.length && <tr><td colSpan="6" className="empty-row">No devices match your search.</td></tr>}</tbody>
        </table></div>
      </div></section>
    </section>
  );
}
