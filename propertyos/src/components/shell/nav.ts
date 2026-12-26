import { BanknoteIcon, Building2, FolderOpen, HardHat, LayoutDashboard, ScanSearch, Sparkles, Wrench, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV: NavItem[] = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard },
  { href: "/app/properties", label: "Properties", icon: Building2 },
  { href: "/app/maintenance", label: "Maintenance", icon: Wrench },
  { href: "/app/coordinator", label: "AI coordinator", icon: Sparkles },
  { href: "/app/intelligence", label: "Property intelligence", icon: ScanSearch },
  { href: "/app/contractors", label: "Contractors", icon: HardHat },
  { href: "/app/finance", label: "Finance", icon: BanknoteIcon },
  { href: "/app/documents", label: "Documents", icon: FolderOpen },
];

export const isActive = (href: string, path: string) => (href === "/app" ? path === "/app" : path === href || path.startsWith(`${href}/`));
