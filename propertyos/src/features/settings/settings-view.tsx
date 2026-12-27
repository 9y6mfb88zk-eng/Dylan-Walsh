"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/panel";
import { Tabs } from "@/components/ui/tabs";
import { CloseAccount, DeleteMe, LeaveButton, MyData } from "@/features/account/leaving";
import type { Person } from "@/features/account/me-type";
import { EmailAddress, EmailChoices, ProfileSettings, Setting, SignOutEverywhere } from "@/features/account/profile";
import { PasswordSettings, TwoStepSettings } from "@/features/account/security";
import { useCan, useWorkspace } from "@/lib/workspace";
import type { Settings } from "@/server/settings";
import { Billing } from "./billing";
import { AccountDetails, ActivityLog, ExportAccount, Retention, Team } from "./account-settings";

const PERSONAL = [
  { value: "profile", label: "You" },
  { value: "security", label: "Security" },
  { value: "emails", label: "Emails" },
] as const;
const OWNER = [
  { value: "account", label: "Account" },
  { value: "team", label: "Team" },
  { value: "billing", label: "Plan and billing" },
  { value: "data", label: "Data and privacy" },
] as const;
type Tab = (typeof PERSONAL)[number]["value"] | (typeof OWNER)[number]["value"];

export function SettingsView({ settings, person }: { settings: Settings; person: Person }) {
  const s = useWorkspace();
  const owner = useCan("own");
  const router = useRouter();
  const wanted = useSearchParams().get("tab");
  const tabs = owner ? [...PERSONAL, ...OWNER] : [...PERSONAL];
  const tab: Tab = tabs.find((t) => t.value === wanted)?.value ?? "profile";
  return (
    <>
      <PageHeader title="Settings" description={owner ? undefined : `You help manage ${s.account.name}. Only an owner can change the account, team and plan.`} />
      <Tabs label="Settings" value={tab} options={tabs} onChange={(t) => router.replace(`/app/settings${t === "profile" ? "" : `?tab=${t}`}`, { scroll: false })}>
        <div className="space-y-5">
          {tab === "profile" ? (
            <>
              <ProfileSettings person={person} />
              <EmailAddress person={person} back="/app/settings" />
              {owner ? null : (
                <Setting title={s.account.name}>
                  <LeaveButton kind="team" id={s.account.id} label="Leave this team" title={`Leave ${s.account.name}?`} body="You will lose access straight away. An owner can invite you again." />
                </Setting>
              )}
              <MyData />
              <DeleteMe note={owner ? "Deletes you as a person. If you are the only one using this account, the account and everything in it is deleted too." : "Deletes your name, email and password from PropertyOS. The account you help with is not affected."} />
            </>
          ) : null}
          {tab === "security" ? (
            <>
              <PasswordSettings />
              <TwoStepSettings person={person} />
              <SignOutEverywhere />
            </>
          ) : null}
          {tab === "emails" ? <EmailChoices person={person} area="landlord" /> : null}
          {tab === "account" ? <AccountDetails settings={settings} /> : null}
          {tab === "team" ? <Team settings={settings} /> : null}
          {tab === "billing" ? <Billing settings={settings} /> : null}
          {tab === "data" ? (
            <>
              <ExportAccount settings={settings} />
              <Retention settings={settings} />
              <ActivityLog settings={settings} />
              <CloseAccount orgId={settings.org.id} name={settings.org.name} />
            </>
          ) : null}
        </div>
      </Tabs>
    </>
  );
}
