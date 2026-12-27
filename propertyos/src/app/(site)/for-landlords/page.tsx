import type { Metadata } from "next";
import { AudiencePage } from "@/features/marketing/audience-page";
import { QueueFragment } from "@/features/marketing/fragments";
import { pageMeta } from "@/server/site";

export const generateMetadata = (): Metadata => pageMeta("/for-landlords", "For landlords", "Track repairs, quotations, visits, invoices and certificates across all your properties, with one list of what needs you today.");

export default function Page() {
  return (
    <AudiencePage
      picture={<QueueFragment />}
      page={{
        title: "Know what needs you today",
        intro: "Every report, price, visit and invoice for every property, with the ones waiting for a decision at the top.",
        button: { href: "/register", label: "Start free trial" },
        second: { href: "/pricing", label: "See prices" },
        points: [
          ["Repairs that keep moving", "Ask a contractor for a price, approve it, book the visit and record the invoice, all from the same case. The full history stays with the property."],
          ["Approve money, not messages", "Quotations and invoices arrive itemised. Approve them, send them back with a reason, or record what you have paid."],
          ["Certificates in date", "Upload gas, electrical, energy and insurance documents once. You are reminded 60, 30 and 7 days before each one runs out."],
          ["See the pattern", "Repeat faults and unusually expensive homes are pointed out, with the repairs behind each one so you can judge for yourself."],
          ["Costs by tax year", "Spending by property, category and contractor, ready to download as a spreadsheet for you or your accountant."],
          ["Share the work", "Add people to your team and choose who can approve spending, who runs repairs and who can only look."],
        ],
        privacy: { title: "Your records stay yours", body: "Each landlord's records are kept apart in the database itself. Download everything whenever you like, or close your account and have it deleted." },
      }}
    />
  );
}
