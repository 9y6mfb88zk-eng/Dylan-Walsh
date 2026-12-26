import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { WorkspaceProvider } from "@/lib/workspace";
import { homeFor, requireActor } from "@/server/session";
import { loadWorkspace } from "@/server/workspace";

export const metadata: Metadata = { robots: { index: false } };

export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireActor("/app");
  const workspace = await loadWorkspace(actor);
  if (!workspace) redirect(homeFor(actor));
  return (
    <WorkspaceProvider key={workspace.account.id} initial={workspace}>
      <AppShell>{children}</AppShell>
    </WorkspaceProvider>
  );
}
