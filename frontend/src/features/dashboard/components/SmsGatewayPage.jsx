import PasswordInput from "../../../components/PasswordInput.jsx";

function Input({ label, value, onChange, type = "text", ...props }) {
  if (type === "password") return <PasswordInput label={label} value={value} onChange={(event) => onChange(event.target.value)} {...props} />;
  return <label>{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} {...props} /></label>;
}

export default function SmsGatewayPage({ gateway, gatewayForm, onGatewayFormChange, gatewayBusy, onSaveGateway }) {
  return (
    <section className="manage-devices-page">
      <header className="dashboard-header"><div className="dashboard-heading"><h1>SMS Gateway</h1><p>Organisation Airtel IQ settings · simulated delivery only.</p></div></header>
      <section className="content dashboard-content"><div className="manage-table-card gateway-admin-panel">
        <h2>Airtel IQ Setup</h2><p role="status">Setup status: {gateway?.setupStatus || "Loading…"}</p>
        <p className="gateway-simulation-note">SIMULATION ONLY · Saving credentials does not send SMS or connect to Airtel IQ.</p>
        <form onSubmit={onSaveGateway}>
          <Input label="API key" type="password" value={gatewayForm.apiKey} onChange={(value) => onGatewayFormChange((old) => ({ ...old, apiKey: value }))} required={!gateway?.configured} minLength="8" placeholder={gateway?.configured ? "Saved securely · leave blank to keep current key" : "Enter API key"} autoComplete="off" />
          <Input label="API secret (optional)" type="password" value={gatewayForm.apiSecret} onChange={(value) => onGatewayFormChange((old) => ({ ...old, apiSecret: value }))} autoComplete="off" />
          <Input label="Sender ID (optional)" value={gatewayForm.senderId} onChange={(value) => onGatewayFormChange((old) => ({ ...old, senderId: value }))} />
          <Input label="HTTPS endpoint (optional)" value={gatewayForm.endpoint} onChange={(value) => onGatewayFormChange((old) => ({ ...old, endpoint: value }))} type="url" />
          <div className="dialog-actions"><button className="add-device-btn" disabled={gatewayBusy}>{gatewayBusy ? "Saving…" : "Save Settings"}</button></div>
        </form>
      </div></section>
    </section>
  );
}
