import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DeleteMe, LeaveButton, MyData } from "@/features/account/leaving";
import { EmailAddress, EmailChoices, ProfileSettings, Setting, SignOutEverywhere } from "@/features/account/profile";
import { PasswordSettings, TwoStepSettings } from "@/features/account/security";
import { homeOf } from "@/server/actions/tenant";
import { HOME_COOKIE } from "@/server/cookies";
import { personOf } from "@/server/person";
import { homeFor, requireActor } from "@/server/session";

export const metadata: Metadata = { title: "Settings" };

export default async function Page() {
  const actor = await requireActor("/tenant/settings");
  const home = homeOf(actor, (await cookies()).get(HOME_COOKIE)?.value);
  if (!home) redirect(homeFor(actor));
  const person = personOf(actor);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">Settings</h1>
      <ProfileSettings person={person} />
      <EmailChoices person={person} area="tenant" />
      <EmailAddress person={person} back="/tenant/settings" />
      <PasswordSettings />
      <TwoStepSettings person={person} />
      <SignOutEverywhere />
      <Setting title="This home" body="If you have moved out, or were linked to the wrong home.">
        <LeaveButton kind="tenant" id={home.id} label="Stop using this portal" title="Stop using the portal for this home?" body="You will no longer see this home or its reports. Your landlord keeps their own record of the repairs. They can invite you again." />
      </Setting>
      <MyData />
      <DeleteMe note="Deletes your name, email, password and notifications from PropertyOS. Your landlord keeps their own record of your tenancy and past repairs. Ask them about those." />
    </div>
  );
}
