import { FileQuestion } from "lucide-react";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Panel } from "@/components/ui/panel";
import { ContractorInvoice } from "@/features/contractor/invoice-page";
import { findJob } from "@/server/actions/contractor";
import { readInvoice } from "@/server/invoice-access";
import { requireActor } from "@/server/session";

export const metadata: Metadata = { title: "Invoice" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor("/contractor/invoices");
  const found = await readInvoice(actor, (await params).id, "contractor");
  if (!found) {
    return (
      <Panel>
        <EmptyState icon={FileQuestion} title="We can't find that invoice" body="It may have been deleted, or it belongs to another business." action={<ButtonLink href="/contractor/invoices">Your invoices</ButtonLink>} />
      </Panel>
    );
  }
  const job = await findJob(actor.business!, found.jobKey);
  return <ContractorInvoice invoice={found.detail} jobKey={found.jobKey} landlord={found.detail.customer.name} mine={Boolean(job)} now={new Date().toISOString()} />;
}
