import type { Metadata } from "next";
import { LandlordInvoice } from "@/features/invoices/landlord-invoice";
import { readInvoice } from "@/server/invoice-access";
import { activeMembership, requireActor } from "@/server/session";

export const metadata: Metadata = { title: "Invoice" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const found = await readInvoice(actor, (await params).id, "landlord");
  // Someone on two teams only sees invoices for the account they have open.
  return <LandlordInvoice invoice={found?.orgId === activeMembership(actor)?.orgId ? found?.detail : undefined} />;
}
