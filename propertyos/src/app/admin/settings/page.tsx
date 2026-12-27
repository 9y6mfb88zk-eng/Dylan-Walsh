import type { Metadata } from "next";
import { EmailAddress, ProfileSettings, SignOutEverywhere } from "@/features/account/profile";
import { PasswordSettings, TwoStepSettings } from "@/features/account/security";
import { requireAdmin } from "@/server/admin";
import { personOf } from "@/server/person";

export const metadata: Metadata = { title: "Settings" };

export default async function Page() {
  const person = personOf(await requireAdmin("/admin/settings"));
  return (
    <div className="space-y-5">
      <h1 className="text-[22px] leading-7 font-semibold tracking-[-0.01em]">Settings</h1>
      <TwoStepSettings person={person} />
      <ProfileSettings person={person} />
      <EmailAddress person={person} back="/admin/settings" />
      <PasswordSettings />
      <SignOutEverywhere />
    </div>
  );
}
