import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/config/legal";
import { Company, LegalPage, Missing, Table } from "@/features/legal/legal-page";
import { analytics } from "@/server/consent";
import { env } from "@/server/env";
import { pageMeta } from "@/server/site";

export const generateMetadata = (): Metadata => pageMeta("/privacy", "Privacy policy", "What personal data PropertyOS holds, why, how long for, and how to see, correct or delete yours.");

export default function Page() {
  const e = env();
  return (
    <LegalPage title="Privacy policy" intro="What we hold about you, why we hold it, and what you can ask us to do.">
      <section>
        <h2>Who we are</h2>
        <p>
          PropertyOS is run by <Company />. Our registration with the Information Commissioner&apos;s Office: {e.ICO_NUMBER ?? <Missing>ICO registration number</Missing>}.
        </p>
        <p>
          Contact us about your data through the <Link href="/contact?topic=privacy">contact page</Link>
          {e.SUPPORT_EMAIL ? <> or at <a href={`mailto:${e.SUPPORT_EMAIL}`}>{e.SUPPORT_EMAIL}</a></> : null}.
        </p>
      </section>
      <section>
        <h2>Who decides what happens to your data</h2>
        <p>
          <strong>Your own sign-in and account.</strong> We decide how this is used, so we are the controller.
        </p>
        <p>
          <strong>Records a landlord keeps about their properties, tenants and contractors.</strong> The landlord decides, so the landlord is the controller and we handle the data on their behalf. If you are a tenant or contractor and want something in those records corrected or deleted, ask the landlord first. We will help them do it.
        </p>
      </section>
      <section>
        <h2>What we hold and why</h2>
        <Table
          head={["What", "Why", "Legal basis"]}
          rows={[
            ["Name, email address, phone number if you give one, and a scrambled form of your password that can't be turned back", "To run your account and keep it secure", "Contract"],
            ["Properties, tenancies, repairs, messages, quotations, visits, invoices, documents and photos", "To provide the service to the landlord", "Contract with the landlord. For tenants and contractors, the landlord decides the basis"],
            ["Business name, address, VAT and company numbers, and payment details a contractor chooses to print on invoices", "To put on invoices", "Contract"],
            ["A record of important actions, such as who approved an invoice", "To protect accounts and settle disagreements", "Legitimate interests"],
            ["Your plan, payment status and receipts. Card details go straight to Stripe and never reach us", "To charge for the service and keep tax records", "Contract and legal obligation"],
            ["Messages you send us", "To answer you", "Legitimate interests"],
            ["Your internet address, briefly, when you sign in or send a form", "To stop repeated guessing and abuse", "Legitimate interests"],
          ]}
        />
        <p>We don&apos;t sell personal data, show adverts, build profiles or make automated decisions about people. The maintenance coordinator uses fixed rules to suggest an urgency, and a person always decides. Nothing you type is sent to an AI company.</p>
      </section>
      <section>
        <h2>Who else can see it</h2>
        <ul>
          <li><strong>A landlord and their team</strong> see everything in that landlord&apos;s account.</li>
          <li><strong>Tenants</strong> see their own home, their own reports, and updates and documents shared with them. They never see costs.</li>
          <li><strong>Contractors</strong> see the jobs they are given. They see the full address and the tenant&apos;s name and phone number only after accepting the job.</li>
          <li><strong>Our platform administrators</strong> can see account names, plans and whether emails were delivered. The administration pages don&apos;t show repairs, documents or tenants.</li>
          <li><strong>Companies that provide our systems</strong>, listed below, under contracts that limit what they can do with the data.</li>
        </ul>
        {LEGAL.processors.length ? <Table head={["Company", "What for", "Where"]} rows={LEGAL.processors.map((p) => [p.name, p.purpose, p.where])} /> : <p><Missing>The names and locations of the hosting, file storage, email and payment companies, and the safeguards for any data leaving the UK</Missing></p>}
      </section>
      <section>
        <h2>How long we keep it</h2>
        <Table
          head={["What", "How long"]}
          rows={[
            ["Your sign-in", "Until you delete it. You can do that yourself in your settings"],
            ["A landlord's records", "Until the landlord deletes them or closes the account"],
            ["Former tenants' contact details, and photos on finished repairs", "For the time the landlord chooses. The landlord can have them removed automatically"],
            ["Staying signed in", "7 days after you last used PropertyOS"],
            ["The record of important actions", `${e.AUDIT_RETENTION_MONTHS} months`],
            ["The wording of emails we send you", "30 days. After that only the fact that it was sent"],
            ["Messages sent through the contact page", "12 months"],
            ["Backups", LEGAL.backupDays ? `${LEGAL.backupDays} days, then they are overwritten` : <Missing key="b">How long backups are kept</Missing>],
          ]}
        />
      </section>
      <section>
        <h2>Your rights</h2>
        <p>Under UK data protection law you can ask to see your data, correct it, delete it, limit or object to how it is used, or have it in a form you can take elsewhere.</p>
        <ul>
          <li>Download your own data from <strong>Settings</strong>. A landlord can download the whole account.</li>
          <li>Correct your details, or delete your sign-in, from the same place.</li>
          <li>For anything else, <Link href="/contact?topic=privacy">send us a request</Link>. We will reply within one month.</li>
        </ul>
        <p>
          If you are unhappy with our answer you can complain to the Information Commissioner&apos;s Office at{" "}
          <a href="https://ico.org.uk/make-a-complaint/" rel="noreferrer noopener" target="_blank">ico.org.uk</a>.
        </p>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>
          We use a few cookies that PropertyOS can&apos;t work without. {analytics() ? "We count visits to our public pages only if you agree." : "We don't use analytics at the moment."} The <Link href="/cookies">cookie policy</Link> lists each one.
        </p>
      </section>
      <section>
        <h2>Keeping it safe</h2>
        <p>Connections are encrypted. Each landlord&apos;s records are kept apart by the database itself, as well as by our own checks. Files are only given to people who are allowed to see them. You can add two-step sign-in. If something goes wrong that puts you at risk, we will tell you and the ICO as the law requires.</p>
      </section>
    </LegalPage>
  );
}
