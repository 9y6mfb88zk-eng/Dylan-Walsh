import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PortalShell } from "@/components/shell/portal-shell";
import { requireAdmin } from "@/server/admin";
import { areasOf } from "@/server/session";

export const metadata: Metadata = { robots: { index: false } };

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireAdmin();
  return (
    <PortalShell wide home="/admin" title="Admin" nav={[{ href: "/admin", label: "Overview" }, { href: "/admin/settings", label: "Settings" }]} me={{ name: actor.name, email: actor.email, areas: areasOf(actor).filter((a) => a.href !== "/admin") }} notifications={[]} now={new Date().toISOString()}>
      {children}
    </PortalShell>
  );
}
