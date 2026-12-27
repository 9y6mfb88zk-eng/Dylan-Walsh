"use client";

import { ReceiptText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Segmented } from "@/components/ui/form";
import { EmptyState, Panel, PanelHeader } from "@/components/ui/panel";
import { Badge, StatusLabel } from "@/components/ui/status";
import { Table, Tbody, Td, Th } from "@/components/ui/table";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";
import { formatDate, formatShort, money, plural } from "@/lib/format";
import { committed, contractorOf, daysOverdue, inRange, invoiceStage, owed, paymentStage, propertyOf, sum, totalOwed, type Range } from "@/lib/selectors";
import { RANGE_LABEL } from "./finance-data";

type Stage = "waiting" | "approve" | "pay" | "paid" | "rejected";
const EMPTY: Record<Stage, [string, string]> = {
  waiting: ["No invoices to chase", "Every completed repair has its invoice."],
  approve: ["Nothing to approve", "Invoices appear here when a contractor sends one, or when you record one on a case."],
  pay: ["Nothing to pay", "Invoices move here once you approve them."],
  paid: ["No paid invoices", "Invoices you mark as paid in this period appear here."],
  rejected: ["Nothing rejected", "Invoices you send back appear here. They are not counted as spend."],
};

/** Invoices by stage: not received, to approve, to pay, paid. */
export function Invoices({ range, propertyId }: { range: Range; propertyId: string }) {
  const s = useWorkspace();
  const actions = useActions();
  const canSpend = useCan("spend");
  const [stage, setStage] = useState<Stage>("approve");
  const [all, setAll] = useState(false);
  const mine = (x: { propertyId: string }) => !propertyId || x.propertyId === propertyId;

  const waiting = s.cases.filter((c) => mine(c) && paymentStage(s, c) === "Awaiting invoice");
  const invoices = s.invoices.filter(mine);
  const lists = {
    approve: invoices.filter((i) => invoiceStage(i) === "To approve"),
    pay: invoices.filter((i) => invoiceStage(i) === "To pay").sort((a, b) => a.dueAt.localeCompare(b.dueAt)),
    paid: invoices.filter((i) => i.paidAt && inRange(i.receivedAt, range, s.now)).sort((a, b) => b.paidAt!.localeCompare(a.paidAt!)),
    rejected: s.rejectedInvoices.filter(mine).reverse(),
  };
  const list = stage === "waiting" ? [] : lists[stage];
  const rows = all ? list : list.slice(0, 8);
  const agreed = committed(s).filter((x) => mine(x.item));

  return (
    <div className="space-y-5">
      <Panel className="overflow-hidden">
        <PanelHeader title="Invoices" description={stage === "waiting" ? "Repairs that are finished, with no invoice yet" : stage === "paid" ? `${money(sum(list))} paid, for invoices received in ${RANGE_LABEL[range]}` : stage === "pay" ? `${money(totalOwed(list))} left to pay` : `${money(sum(list))} in total`} />
        <div className="scroll-slim overflow-x-auto px-4 pb-3 sm:px-5">
          <Segmented
            label="Invoice stage"
            value={stage}
            onChange={(v) => {
              setStage(v);
              setAll(false);
            }}
            options={[
              { value: "waiting", label: `Not received ${waiting.length}` },
              { value: "approve", label: `To approve ${lists.approve.length}` },
              { value: "pay", label: `To pay ${lists.pay.length}` },
              { value: "paid", label: `Paid ${lists.paid.length}` },
              ...(lists.rejected.length ? [{ value: "rejected" as const, label: `Rejected ${lists.rejected.length}` }] : []),
            ]}
          />
        </div>
        {stage === "waiting" && waiting.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {waiting.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                <span className="min-w-0">
                  <span className="block font-medium text-ink">{c.title}</span>
                  <span className="block text-[13px] text-muted">
                    {propertyOf(s, c.propertyId)?.address}, completed {formatShort(c.completedAt!)} by {contractorOf(s, c.contractorId)?.company ?? "an unrecorded contractor"}
                  </span>
                </span>
                <ButtonLink size="sm" href={`/app/maintenance/${c.id}`}>
                  Open case
                </ButtonLink>
              </li>
            ))}
          </ul>
        ) : rows.length ? (
          <Table label={`Invoices: ${stage}`}>
            <thead>
              <tr>
                <Th>Invoice</Th>
                <Th className="hidden lg:table-cell">Contractor</Th>
                <Th className="hidden sm:table-cell">{stage === "paid" ? "Paid" : stage === "rejected" ? "Rejected" : "Due"}</Th>
                <Th className="text-right">Amount</Th>
                {!canSpend || (stage !== "approve" && stage !== "pay") ? null : (
                  <Th>
                    <span className="sr-only">Action</span>
                  </Th>
                )}
              </tr>
            </thead>
            <Tbody>
              {rows.map((i) => {
                const late = daysOverdue(i, s.now);
                const when = i.rejectedAt ? `Rejected ${formatShort(i.rejectedAt)}` : i.paidAt ? `Paid ${formatDate(i.paidAt)}` : late ? <Badge tone="danger">{plural(late, "day")} overdue</Badge> : `Due ${formatShort(i.dueAt)}`;
                return (
                  <tr key={i.id}>
                    <Td>
                      <Link href={`/app/finance/invoices/${i.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                        {i.description}
                      </Link>
                      <span className="block text-[13px] text-muted">
                        <span className="tabular-nums">{i.number}</span>, {propertyOf(s, i.propertyId)?.address}
                      </span>
                      <span className="mt-1 block text-[13px] sm:hidden">{when}</span>
                    </Td>
                    <Td className="hidden lg:table-cell">{contractorOf(s, i.contractorId)?.company ?? "Not recorded"}</Td>
                    <Td className="hidden whitespace-nowrap sm:table-cell">{when}</Td>
                    <Td className="text-right font-medium text-ink tabular-nums">
                      {money(stage === "pay" ? owed(i) : i.amount)}
                      {stage === "pay" && i.paidAmount ? <span className="block text-[13px] font-normal text-muted">of {money(i.amount)}</span> : null}
                    </Td>
                    {!canSpend || (stage !== "approve" && stage !== "pay") ? null : (
                      <Td className="w-28 text-right">
                        <Button size="sm" onClick={() => void (stage === "approve" ? actions.approveInvoice(i.id) : actions.payInvoice(i.id))} aria-label={stage === "approve" ? `Approve ${i.number}` : `Mark ${i.number} as paid`}>
                          {stage === "approve" ? "Approve" : "Mark paid"}
                        </Button>
                      </Td>
                    )}
                  </tr>
                );
              })}
            </Tbody>
          </Table>
        ) : (
          <EmptyState icon={ReceiptText} title={EMPTY[stage][0]} body={EMPTY[stage][1]} />
        )}
        {list.length > 8 ? (
          <div className="border-t border-line px-4 py-2 sm:px-5">
            <Button size="sm" variant="ghost" className="-ml-3" onClick={() => setAll(!all)}>
              {all ? "Show fewer" : `Show all ${list.length}`}
            </Button>
          </div>
        ) : null}
      </Panel>

      <Panel className="overflow-hidden">
        <PanelHeader title="Approved quotations" description="Agreed costs with no invoice yet. These are not counted as spend." />
        {agreed.length ? (
          <Table label="Approved quotations">
            <thead>
              <tr>
                <Th>Job</Th>
                <Th className="hidden md:table-cell">Contractor</Th>
                <Th className="hidden sm:table-cell">Repair status</Th>
                <Th className="text-right">Amount</Th>
              </tr>
            </thead>
            <Tbody>
              {agreed.map(({ item, quote }) => (
                <tr key={quote.id}>
                  <Td>
                    <Link href={`/app/maintenance/${item.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                      {item.title}
                    </Link>
                    <span className="block text-[13px] text-muted">{propertyOf(s, item.propertyId)?.address}</span>
                  </Td>
                  <Td className="hidden md:table-cell">{contractorOf(s, quote.contractorId)?.company}</Td>
                  <Td className="hidden sm:table-cell">
                    <StatusLabel status={item.status} />
                  </Td>
                  <Td className="text-right font-medium text-ink tabular-nums">{money(quote.amount)}</Td>
                </tr>
              ))}
            </Tbody>
          </Table>
        ) : (
          <p className="px-4 pb-5 text-sm text-muted sm:px-5">No approved quotations are waiting for an invoice.</p>
        )}
      </Panel>
    </div>
  );
}
