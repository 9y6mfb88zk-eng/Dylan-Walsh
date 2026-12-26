import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DeleteMe, LeaveButton, MyData } from "@/features/account/leaving";
import { EmailAddress, EmailChoices, ProfileSettings, Setting, SignOutEverywhere } from "@/features/account/profile";
import { PasswordSettings, TwoStepSettings } from "@/features/account/security";
import { BusinessForm } from "@/features/contractor/business-form";
import { linksOf } from "@/server/actions/contractor";
import { personOf } from "@/server/person";
import { homeFor, requireActor } from "@/server/session";

export const metadata: Metadata = { title: "Settings" };

export default async function Page() {
  const actor = await requireActor("/contractor/settings");
  const b = actor.business;
  if (!b) redirect(homeFor(actor));
  const person = personOf(actor);
  const links = await linksOf(b.id);
  return (
    <div className="space-y-5">
      <h1 className="text-[22px] leading-7 font-semibold tracking-[-0.01em]">Settings</h1>
      <Setting title="Business details" body="Landlords you work for can see these. Invoices you have already sent don't change.">
        <BusinessForm
          button="Save business details"
          initial={{ company: b.company, contactName: b.contactName, email: b.email, phone: b.phone, trade: b.trade, area: b.area, address: b.address ?? "", companyNumber: b.companyNumber ?? "", vatNumber: b.vatNumber ?? "", paymentDetails: b.paymentDetails ?? "", invoicePrefix: b.invoicePrefix }}
        />
      </Setting>
      <Setting title="Landlords you work for" body="They can give you jobs. You only see jobs that are yours.">
        {links.length ? (
          <ul className="divide-y divide-line">
            {links.map((l) => (
              <li key={l.orgId} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="font-medium text-ink">{l.landlord}</span>
                <LeaveButton kind="contractor" id={l.orgId} label="Stop working with them" title={`Stop working with ${l.landlord}?`} body="You will no longer see their jobs. Invoices you have sent stay in your list. They can invite you again." />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">None yet. A landlord needs to invite {person.email}.</p>
        )}
      </Setting>
      <ProfileSettings person={person} />
      <EmailChoices person={person} area="contractor" />
      <EmailAddress person={person} back="/contractor/settings" />
      <PasswordSettings />
      <TwoStepSettings person={person} />
      <SignOutEverywhere />
      <MyData />
      <DeleteMe note="Deletes your sign-in, business details and notifications from PropertyOS. Landlords keep their own record of your past jobs and invoices, including the details printed on them." />
    </div>
  );
}
