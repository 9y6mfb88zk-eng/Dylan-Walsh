import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Panel } from "@/components/ui/panel";
import { AdminView } from "@/features/admin/admin-view";
import { loadAdmin, requireAdmin } from "@/server/admin";

export const metadata: Metadata = { title: "Admin" };

export default async function Page() {
  const actor = await requireAdmin();
  if (!actor.twoFactor) {
    return (
      <Panel>
        <EmptyState icon={ShieldAlert} title="Turn on two-step sign-in first" body="This area reaches across every customer, so a password alone is not enough." action={<ButtonLink variant="primary" href="/admin/settings">Turn it on</ButtonLink>} />
      </Panel>
    );
  }
  return <AdminView data={await loadAdmin()} />;
}
