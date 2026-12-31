import { formatDeviceDate, formatCommandStatus, getCommandStatusClass } from "../utils/commandFormatting.js";

export default function DashboardOverviewPage({ adminMode, devices, accountSummary, hasAdminAccess, search, onSearchChange, filter, onFilterChange, visibleDevices, label, onOpenDevice, onManageDevices, historyRows }) {
  return (
    <div id="dashboard">
      <header className="dashboard-header"><div className="dashboard-heading"><h1>Device Overview</h1><p>Monitor simulated devices, telemetry and valve status across the fleet.</p></div>
        <div className="dashboard-header-actions">{adminMode && hasAdminAccess && <button type="button" className="admin-manage-devices-btn" onClick={onManageDevices}>Manage Devices</button>}
          <div className="dashboard-search"><input type="search" value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search device or SIM" /></div>
        </div>
      </header>
      <section className="content dashboard-content">
        <div className="summary">
          <article><small>Total Devices</small><b>{devices.length}</b><span>Registered units</span></article>
          <article><small>Simulated Online</small><b>{devices.filter((device) => device.online).length}</b><span>Simulated online</span></article>
          <article><small>Simulated Offline</small><b>{devices.filter((device) => !device.online).length}</b><span>Simulated offline</span></article>
          {adminMode && <><article><small>Simulated Open Valves</small><b>{devices.filter((device) => device.open).length}</b><span>Controller status simulation</span></article><article><small>Enabled Alarms</small><b>{devices.reduce((total, device) => total + (device.alarms || []).filter((alarm) => alarm.enabled).length, 0)}</b><span>Saved alarm schedules</span></article>{hasAdminAccess && <article><small>User Accounts</small><b>{accountSummary?.totalCount ?? "—"} / 5</b><span>{accountSummary?.activeCount ?? 0} active · {accountSummary?.remaining ?? 5} slots left</span></article>}</>}
        </div>
        <div className="devices-toolbar"><div><h2>Connected Devices</h2><p>Select a simulated device to view telemetry, controller tools and command history.</p></div>
          <div className="toolbar-actions"><div className="device-filters">{[["all","All Devices"],["online","Simulated Online"],["offline","Simulated Offline"],["open","Simulated Valve Open"],["closed","Simulated Valve Closed"]].map(([key,title]) => <button key={key} className={"filter-btn " + (filter === key ? "active" : "")} onClick={() => onFilterChange(key)}>{title}</button>)}</div></div>
        </div>
        <div className="devices">{visibleDevices.map((device) => <article className="device" key={device.id} role="button" tabIndex="0" onClick={() => onOpenDevice(device.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpenDevice(device.id); } }}>
          <div className="device-top"><div className="device-name">{label(device)}</div><span className={"status " + (device.online ? "" : "offline")}>{device.online ? "Simulated online" : "Simulated offline"}</span></div>
          <div className="device-sim">SIM <span>{device.sim}</span></div><div className="device-bottom"><span className="valve-label">Simulated valve state</span><span className={"valve-state " + (device.open ? "" : "closed")}>{device.open ? "SIMULATED OPEN" : "SIMULATED CLOSED"}</span></div>
        </article>)}</div>
        {adminMode && <section className="dashboard-recent-activity"><h2>Recent Activity <span>SIMULATION ONLY</span></h2>{historyRows.slice(0,5).length ? historyRows.slice(0,5).map((entry) => <div className="dashboard-activity-row" key={entry._id}><strong>{entry.commandType}</strong><span>{entry.userName} · {entry.deviceName}</span><time>{formatDeviceDate(entry.createdAt)}</time><span className={"command-status-badge " + getCommandStatusClass(entry)}>{formatCommandStatus(entry)}</span></div>) : <p>No recent controller activity.</p>}</section>}
      </section>
    </div>
  );
}
