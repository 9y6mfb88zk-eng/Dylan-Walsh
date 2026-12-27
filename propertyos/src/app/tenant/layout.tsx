import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { TenantProvider } from "@/features/tenant/tenant-context";
import { TenantShell } from "@/features/tenant/tenant-shell";
import { homeNames, homeOf, loadTenantWorkspace } from "@/server/actions/tenant";
import { HOME_COOKIE } from "@/server/cookies";
import { homeFor, requireActor } from "@/server/session";

export const metadata: Metadata = { robots: { index: false } };

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireActor("/tenant");
  const home = homeOf(actor, (await cookies()).get(HOME_COOKIE)?.value);
  if (!home) redirect(homeFor(actor));
  const [workspace, homes] = await Promise.all([loadTenantWorkspace(actor, home), homeNames(actor)]);
  return (
    <TenantProvider key={home.id} workspace={workspace} homeId={home.id}>
      <TenantShell homes={homes}>{children}</TenantShell>
    </TenantProvider>
  );
}
