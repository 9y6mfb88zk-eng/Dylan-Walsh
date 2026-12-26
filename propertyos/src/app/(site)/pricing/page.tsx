import type { Metadata } from "next";
import { Pricing } from "@/features/marketing/pricing";
import { billingReady } from "@/server/env";
import { pageMeta } from "@/server/site";

export const generateMetadata = (): Metadata => pageMeta("/pricing", "Pricing", "PropertyOS plans from £12 a month for up to 5 properties. Free 30-day trial, no card needed. Tenants and contractors never pay.");

export default function Page() {
  return <Pricing onSale={billingReady()} heading="h1" />;
}
