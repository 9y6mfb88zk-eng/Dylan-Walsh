import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SettingsView } from "@/features/settings/settings-view";
import { personOf } from "@/server/person";
import { activeMembership, homeFor, requireActor } from "@/server/session";
import { loadSettings } from "@/server/settings";

export const metadata: Metadata = { title: "Settings" };

export default async function Page() {
  const actor = await requireActor("/app/settings");
  const m = activeMembership(actor);
  if (!m) redirect(homeFor(actor));
  return <SettingsView settings={await loadSettings(m.orgId, m.role)} person={personOf(actor)} />;
}
