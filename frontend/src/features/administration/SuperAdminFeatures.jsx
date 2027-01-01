import SharedLayout from "../../layouts/SharedLayout.jsx";
import FeatureStatus from "../dashboard/components/FeatureStatus.jsx";
import { Card } from "../../components/ui";

export default function SuperAdminFeatures({ user, onLogout }) {
  return (
    <SharedLayout user={user} onLogout={onLogout} currentPage="features" workspaceName={null}>
      <div className="superadmin-features">
        <header className="page-header">
          <div>
            <h1 className="page-title">Feature Status</h1>
            <p className="page-subtitle">Implementation status for all 13 Krammer controller functions</p>
          </div>
        </header>
        <Card style={{ padding: "var(--space-5)" }}>
          <FeatureStatus />
        </Card>
      </div>
    </SharedLayout>
  );
}
