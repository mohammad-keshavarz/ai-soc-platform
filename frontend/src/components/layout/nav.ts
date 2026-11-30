import {
  LayoutDashboard,
  Server,
  ShieldAlert,
  Database,
  Bell,
  FolderKanban,
  Radar,
  Crosshair,
  Network,
  Workflow,
  CheckSquare,
  Bot,
  FlaskConical,
  FileText,
  Plug,
  Users,
  ScrollText,
  Info,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  to: string;
  labelKey: string;
  icon: LucideIcon;
  permission?: string;
}

export interface NavSection {
  titleKey: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    titleKey: "nav.overview",
    items: [{ to: "/", labelKey: "nav.dashboard", icon: LayoutDashboard, permission: "dashboard:view" }],
  },
  {
    titleKey: "nav.operations",
    items: [
      { to: "/assets", labelKey: "nav.assets", icon: Server, permission: "asset:view" },
      { to: "/vulnerabilities", labelKey: "nav.vulnerabilities", icon: ShieldAlert, permission: "vuln:view" },
      { to: "/siem", labelKey: "nav.siem", icon: Database, permission: "event:view" },
      { to: "/alerts", labelKey: "nav.alerts", icon: Bell, permission: "alert:view" },
      { to: "/incidents", labelKey: "nav.incidents", icon: FolderKanban, permission: "incident:view" },
      { to: "/dfir", labelKey: "nav.dfir", icon: FlaskConical, permission: "incident:view" },
      { to: "/network", labelKey: "nav.network", icon: Network, permission: "event:view" },
    ],
  },
  {
    titleKey: "nav.intelligence",
    items: [
      { to: "/threat-intel", labelKey: "nav.intel", icon: Radar, permission: "intel:view" },
      { to: "/hunting", labelKey: "nav.hunting", icon: Crosshair, permission: "detection:view" },
    ],
  },
  {
    titleKey: "nav.automation",
    items: [
      { to: "/playbooks", labelKey: "nav.playbooks", icon: Workflow, permission: "playbook:view" },
      { to: "/approvals", labelKey: "nav.approvals", icon: CheckSquare, permission: "approval:view" },
      { to: "/agents", labelKey: "nav.agents", icon: Bot, permission: "agent:view" },
    ],
  },
  {
    titleKey: "nav.administration",
    items: [
      { to: "/reports", labelKey: "nav.reports", icon: FileText, permission: "report:view" },
      { to: "/integrations", labelKey: "nav.integrations", icon: Plug, permission: "integration:view" },
      { to: "/settings", labelKey: "nav.users", icon: Users, permission: "user:view" },
      { to: "/audit", labelKey: "nav.audit", icon: ScrollText, permission: "audit:view" },
      { to: "/about", labelKey: "nav.about", icon: Info },
    ],
  },
];
