import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { PortalShell } from "@/components/shell/portal-shell";
import { areasOf, homeFor, requireActor } from "@/server/session";
import { loadNotifications } from "@/server/workspace";

export const metadata: Metadata = { robots: { index: false } };

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireActor("/contractor");
  if (!actor.business) redirect(homeFor(actor));
  return (
    <PortalShell
      wide
      home="/contractor"
      title={actor.business.company}
      nav={[
        { href: "/contractor", label: "Jobs" },
        { href: "/contractor/invoices", label: "Invoices" },
        { href: "/contractor/settings", label: "Settings" },
      ]}
      me={{ name: actor.name, email: actor.email, areas: areasOf(actor).filter((a) => a.href !== "/contractor") }}
      notifications={await loadNotifications(actor.id, "/contractor")}
      now={new Date().toISOString()}
    >
      {children}
    </PortalShell>
  );
}
