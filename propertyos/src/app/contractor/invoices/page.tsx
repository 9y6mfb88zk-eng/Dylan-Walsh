import { ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, PageHeader, Panel, Stat, StatStrip } from "@/components/ui/panel";
import { Badge } from "@/components/ui/status";
import { STATE_TONE } from "@/features/invoices/invoice-sheet";
import { formatDate, money, plural } from "@/lib/format";
import { daysOverdue, invoiceState, sum, totalOwed } from "@/lib/selectors";
import { loadBusinessInvoices } from "@/server/actions/contractor";
import { homeFor, requireActor } from "@/server/session";

export const metadata: Metadata = { title: "Invoices" };

export default async function Page() {
  const actor = await requireActor("/contractor/invoices");
  if (!actor.business) redirect(homeFor(actor));
  const list = await loadBusinessInvoices(actor.business.id);
  const now = new Date().toISOString();
  const waiting = list.filter((i) => !["Draft", "Rejected", "Paid"].includes(i.status));
  const late = waiting.filter((i) => daysOverdue(i, now));
  const paid = list.filter((i) => i.status === "Paid");
  return (
    <>
      <PageHeader title="Invoices" description="Invoices you have sent through PropertyOS. Start a new one from a job." />
      {list.length ? (
        <>
          <StatStrip className="grid-cols-3">
            <Stat label="Waiting to be paid" value={money(totalOwed(waiting))} detail={plural(waiting.length, "invoice")} />
            <Stat label="Overdue" value={money(totalOwed(late))} detail={plural(late.length, "invoice")} />
            <Stat label="Paid" value={money(sum(paid))} detail={plural(paid.length, "invoice")} />
          </StatStrip>
          <Panel className="mt-5 overflow-hidden">
            <ul className="divide-y divide-line">
              {list.map((i) => {
                const state = invoiceState(i, now);
                return (
                  <li key={i.id}>
                    <Link href={`/contractor/invoices/${i.id}`} className="flex items-center justify-between gap-4 px-4 py-3.5 text-sm hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">
                          {i.number}, {i.description}
                        </span>
                        <span className="block truncate text-[13px] text-muted">
                          {i.landlord}, due {formatDate(i.dueAt)}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
                        <Badge tone={STATE_TONE[state] ?? "neutral"}>{state}</Badge>
                        <span className="font-medium text-ink tabular-nums">{money(i.amount)}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </>
      ) : (
        <Panel>
          <EmptyState icon={ReceiptText} title="No invoices yet" body="Once a job is approved, open it and choose New invoice." />
        </Panel>
      )}
    </>
  );
}
