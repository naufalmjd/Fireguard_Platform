import { Activity, BrainCircuit, FileText, Flame, Gauge, Globe2, LayoutDashboard, Leaf, Radar, Satellite, ServerCog, Settings } from "lucide-react";

import { useAuth } from "@/store/auth";

export const NAV = [
  { group: "Monitor", to: "/", label: "Overview", icon: LayoutDashboard },
  { group: "Monitor", to: "/monitoring", label: "Global Fire Monitoring", short: "Monitoring", icon: Flame },
  { group: "Monitor", to: "/hotspots", label: "Hotspot Intelligence", short: "Hotspots", icon: Radar },
  { group: "Monitor", to: "/globe", label: "3D Earth", icon: Globe2 },
  { group: "Monitor", to: "/imagery", label: "Satellite Imagery", icon: Satellite },
  { group: "Analyze", to: "/prediction", label: "Fire Risk Prediction", short: "Risk", icon: Gauge },
  { group: "Analyze", to: "/vegetation", label: "Vegetation Analysis", icon: Leaf },
  { group: "Analyze", to: "/ai", label: "AI Analytics", icon: BrainCircuit },
  { group: "Analyze", to: "/reports", label: "Reports", icon: FileText },
  { group: "Manage", to: "/system", label: "System Monitoring", icon: ServerCog },
  { group: "Manage", to: "/settings", label: "Settings", icon: Settings },
] as { group: string; to: string; label: string; short?: string; icon: typeof Activity }[];
/** Sections open on this server. Reports needs both an account and downloads. */
export const useNav = () => { const { accounts, downloads } = useAuth(); return NAV.filter((n) => n.to !== "/reports" || (accounts && downloads)); };
export const GROUPS = ["Monitor", "Analyze", "Manage"];
export const MOBILE = ["/", "/monitoring", "/prediction", "/globe"];
