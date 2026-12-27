import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { InvoiceForm } from "@/features/contractor/invoice-form";
import { findJob } from "@/server/actions/contractor";
import { readInvoice } from "@/server/invoice-access";
import { homeFor, requireActor } from "@/server/session";

export const metadata: Metadata = { title: "New invoice" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireActor("/contractor");
  if (!actor.business) redirect(homeFor(actor));
  const q = await searchParams;
  const found = await findJob(actor.business, String(q.job ?? ""));
  if (!found) redirect("/contractor");
  const load = async (id: unknown, status: string) => {
    if (typeof id !== "string") return undefined;
    const x = await readInvoice(actor, id, "contractor");
    return x?.jobKey === found.job.key && x.detail.status === status ? x.detail : undefined;
  };
  const { job } = found;
  const b = actor.business;
  return (
    <InvoiceForm
      job={{ key: job.key, ref: job.ref, title: job.title, landlord: job.landlord, quote: job.quotes.find((x) => x.status === "Approved")?.amount }}
      draft={await load(q.draft, "Draft")}
      copyOf={await load(q.copy, "Rejected")}
      vatNumber={b.vatNumber ?? undefined}
      paymentDetails={b.paymentDetails ?? undefined}
      now={new Date().toISOString()}
    />
  );
}
