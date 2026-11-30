import { Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "@/components/layout/AppShell";
import { useAuth } from "@/contexts/AppContext";
import { EmptyState } from "@/components/ui/Misc";
import { ShieldOff } from "lucide-react";

import LoginPage from "@/pages/Login";
import DashboardPage from "@/pages/Dashboard";
import AssetsPage from "@/pages/Assets";
import AssetDetailPage from "@/pages/AssetDetail";
import VulnerabilitiesPage from "@/pages/Vulnerabilities";
import SiemPage from "@/pages/Siem";
import AlertsPage from "@/pages/Alerts";
import IncidentsPage from "@/pages/Incidents";
import IncidentDetailPage from "@/pages/IncidentDetail";
import ThreatIntelPage from "@/pages/ThreatIntel";
import HuntingPage from "@/pages/Hunting";
import NetworkPage from "@/pages/Network";
import PlaybooksPage from "@/pages/Playbooks";
import ApprovalsPage from "@/pages/Approvals";
import AgentsPage from "@/pages/Agents";
import DfirPage from "@/pages/Dfir";
import ReportsPage from "@/pages/Reports";
import IntegrationsPage from "@/pages/Integrations";
import SettingsPage from "@/pages/Settings";
import AuditPage from "@/pages/Audit";
import AboutPage from "@/pages/About";
import NotFoundPage from "@/pages/NotFound";

function RequirePermission({ permission, children }: { permission: string; children: React.ReactNode }) {
  const { has } = useAuth();
  if (!has(permission)) {
    return (
      <div className="rounded-[var(--radius-card)] border border-border bg-surface">
        <EmptyState
          icon={<ShieldOff className="h-5 w-5" />}
          title="Access denied"
          hint="Your role does not include permission for this area. Contact an administrator if you believe this is a mistake."
        />
      </div>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<RequirePermission permission="dashboard:view"><DashboardPage /></RequirePermission>} />
        <Route path="/assets" element={<RequirePermission permission="asset:view"><AssetsPage /></RequirePermission>} />
        <Route path="/assets/:assetId" element={<RequirePermission permission="asset:view"><AssetDetailPage /></RequirePermission>} />
        <Route path="/vulnerabilities" element={<RequirePermission permission="vuln:view"><VulnerabilitiesPage /></RequirePermission>} />
        <Route path="/siem" element={<RequirePermission permission="event:view"><SiemPage /></RequirePermission>} />
        <Route path="/alerts" element={<RequirePermission permission="alert:view"><AlertsPage /></RequirePermission>} />
        <Route path="/incidents" element={<RequirePermission permission="incident:view"><IncidentsPage /></RequirePermission>} />
        <Route path="/incidents/:incidentId" element={<RequirePermission permission="incident:view"><IncidentDetailPage /></RequirePermission>} />
        <Route path="/threat-intel" element={<RequirePermission permission="intel:view"><ThreatIntelPage /></RequirePermission>} />
        <Route path="/hunting" element={<RequirePermission permission="detection:view"><HuntingPage /></RequirePermission>} />
        <Route path="/network" element={<RequirePermission permission="event:view"><NetworkPage /></RequirePermission>} />
        <Route path="/playbooks" element={<RequirePermission permission="playbook:view"><PlaybooksPage /></RequirePermission>} />
        <Route path="/approvals" element={<RequirePermission permission="approval:view"><ApprovalsPage /></RequirePermission>} />
        <Route path="/agents" element={<RequirePermission permission="agent:view"><AgentsPage /></RequirePermission>} />
        <Route path="/dfir" element={<RequirePermission permission="incident:view"><DfirPage /></RequirePermission>} />
        <Route path="/reports" element={<RequirePermission permission="report:view"><ReportsPage /></RequirePermission>} />
        <Route path="/integrations" element={<RequirePermission permission="integration:view"><IntegrationsPage /></RequirePermission>} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/audit" element={<RequirePermission permission="audit:view"><AuditPage /></RequirePermission>} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
