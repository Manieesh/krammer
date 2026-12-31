export default function DashboardOverlays({ siteNotification, operationConfirmation, onFinishConfirmation }) {
  return <>
    {siteNotification && <div className={`site-notification site-notification-${siteNotification.type}`} role="status" aria-live="polite"><span className="site-notification-icon" aria-hidden="true">{siteNotification.type === "error" ? "!" : "✓"}</span><span className="site-notification-message">{siteNotification.message}</span></div>}
    {operationConfirmation && <div className="dialog-backdrop operation-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onFinishConfirmation(false); }}>
      <dialog open aria-modal="true" aria-labelledby="operation-confirm-title" className="device-dialog react-dialog operation-confirm-dialog"><div className="operation-confirm-mark"><img src="/krammer-symbol.svg" alt="Krammer logo" /></div><div className="operation-confirm-content"><span className="operation-confirm-eyebrow">KRAMMER CONFIRMATION</span><h2 id="operation-confirm-title">{operationConfirmation.title}</h2><p>{operationConfirmation.message}</p></div><div className="dialog-actions operation-confirm-actions"><button type="button" className="dialog-cancel" onClick={() => onFinishConfirmation(false)}>Cancel</button><button type="button" className="add-device-btn" onClick={() => onFinishConfirmation(true)}>{operationConfirmation.confirmLabel}</button></div></dialog>
    </div>}
  </>;
}
