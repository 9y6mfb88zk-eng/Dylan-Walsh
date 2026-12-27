import type { Metadata } from "next";
import { PLANS } from "@/config/plans";
import { LandingPage } from "@/features/marketing/landing-page";
import { questions } from "@/features/marketing/questions";
import { billingReady } from "@/server/env";
import { pageMeta, siteUrl } from "@/server/site";

const TITLE = "PropertyOS: property maintenance software for UK landlords";
const DESCRIPTION = "Manage properties, coordinate repairs and keep tenants informed. Tenant and contractor portals, invoices and certificate reminders in one place. Free for 30 days.";

export const generateMetadata = (): Metadata => pageMeta("/", TITLE, DESCRIPTION, true);

export default function Page() {
  const onSale = billingReady();
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "SoftwareApplication", name: "PropertyOS", url: siteUrl().href, applicationCategory: "BusinessApplication", operatingSystem: "Web browser", description: DESCRIPTION, offers: PLANS.map((p) => ({ "@type": "Offer", name: p.name, price: p.monthly, priceCurrency: "GBP", availability: `https://schema.org/${onSale ? "InStock" : "PreOrder"}` })) },
      { "@type": "FAQPage", mainEntity: questions(onSale).map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })) },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replaceAll("<", "\\u003c") }} />
      <LandingPage onSale={onSale} />
    </>
  );
}
