export default function DeviceNotFound({ onBack }) {
  return <section className="manage-devices-page" role="status"><header className="dashboard-header"><div className="dashboard-heading"><h1>Device not found</h1><p>This device may have been removed or may not belong to your organisation.</p></div><button type="button" className="add-device-btn" onClick={onBack}>Back to Dashboard</button></header></section>;
}
