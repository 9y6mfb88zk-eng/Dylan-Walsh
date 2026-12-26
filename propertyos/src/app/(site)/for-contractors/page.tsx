import type { Metadata } from "next";
import { AudiencePage } from "@/features/marketing/audience-page";
import { JobFragment } from "@/features/marketing/fragments";
import { pageMeta } from "@/server/site";

export const generateMetadata = (): Metadata => pageMeta("/for-contractors", "For contractors", "Get jobs from landlords with photos and details, send prices, suggest times and send itemised invoices. Free for contractors.");

export default function Page() {
  return (
    <AudiencePage
      picture={<JobFragment />}
      page={{
        title: "The whole job on your phone",
        intro: "See the problem and the photos before you set off. Send your price, suggest a time, and invoice before you leave the drive.",
        button: { href: "/register?as=contractor", label: "Create a free account" },
        second: { href: "/sign-in", label: "Sign in" },
        points: [
          ["Know what you're walking into", "A description, photos and when the tenant is home. The full address appears once you accept."],
          ["Prices that get answered", "Send a price and you are told when it is approved or turned down."],
          ["Invoices done for you", "Numbered, itemised invoices with your business details, and VAT only if you are registered. Download a PDF of any of them."],
          ["Know where the money is", "See which invoices have been approved, which are overdue, and what has been recorded as paid."],
        ],
        privacy: { title: "How to get jobs", body: "Landlords invite the contractors they already work with. PropertyOS is not a marketplace and does not promise work. You only see jobs you have been given, and you can turn any of them down." },
      }}
    />
  );
}
