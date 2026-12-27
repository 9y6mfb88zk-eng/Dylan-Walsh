import type { ReactNode } from "react";
import { Badge } from "@/components/ui/status";
import { formatDate, fromDateInput, money } from "@/lib/format";
import { toPounds, totals } from "@/lib/invoice-math";
import { invoiceState, owed } from "@/lib/selectors";
import type { InvoiceDetail, Party } from "@/lib/types";

export const STATE_TONE: Record<string, "ok" | "danger" | "warn" | "accent" | "neutral"> = { Paid: "ok", Rejected: "danger", Overdue: "danger", Draft: "warn", Submitted: "accent", "Awaiting approval": "accent", Approved: "neutral", "Partially paid": "neutral" };

/** The invoice as a document, on screen and on paper. */
export function InvoiceSheet({ invoice: i, now }: { invoice: InvoiceDetail; now: string }) {
  const charged = i.lines.some((l) => l.vatRate !== null);
  const state = invoiceState(i, now);
  return (
    <article aria-label={`Invoice ${i.number}`} className="rounded-lg border border-line bg-surface p-5 text-sm shadow-raise sm:p-8 print:border-0 print:p-0 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
        <Who party={i.supplier} title={<p className="text-lg font-semibold text-ink">{i.supplier.name}</p>} />
        <dl className="space-y-1 sm:text-right">
          <Fact label="Invoice">{i.number}</Fact>
          <Fact label="Date">{formatDate(fromDateInput(i.issuedOn))}</Fact>
          <Fact label="Due">{formatDate(i.dueAt)}</Fact>
          <Fact label="Status">
            <Badge tone={STATE_TONE[state] ?? "neutral"}>{state}</Badge>
          </Fact>
        </dl>
      </div>
      <div className="mt-7 grid gap-5 sm:grid-cols-2">
        <Who
          party={i.customer}
          title={
            <>
              <p className="text-[13px] text-muted">Bill to</p>
              <p className="font-medium text-ink">{i.customer.name}</p>
            </>
          }
        />
        <div>
          <p className="text-[13px] text-muted">Work at</p>
          <p className="font-medium text-ink">{i.place}</p>
          <p className="text-muted">
            {i.description} ({i.caseId})
          </p>
        </div>
      </div>
      <table className="mt-7 w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-line-strong text-[13px] text-muted">
            <th className="py-2 pr-3 font-medium">Description</th>
            <th className="hidden px-3 py-2 text-right font-medium sm:table-cell print:table-cell">Quantity</th>
            <th className="hidden px-3 py-2 text-right font-medium sm:table-cell print:table-cell">Unit price</th>
            {charged ? <th className="px-3 py-2 text-right font-medium">VAT</th> : null}
            <th className="py-2 pl-3 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {i.lines.map((l, n) => (
            <tr key={n} className="border-b border-line align-top text-ink">
              <td className="py-2.5 pr-3">
                {l.description}
                <span className="block text-[13px] text-muted sm:hidden print:hidden">
                  {l.quantity} at {money(l.unitPrice)}
                </span>
              </td>
              <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell print:table-cell">{l.quantity}</td>
              <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell print:table-cell">{money(l.unitPrice)}</td>
              {charged ? <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{l.vatRate === null ? "No VAT" : `${l.vatRate}%`}</td> : null}
              <td className="py-2.5 pl-3 text-right tabular-nums">{money(l.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="mt-4 ml-auto max-w-xs space-y-1.5 tabular-nums">
        {charged ? (
          <>
            <Sum label="Subtotal">{money(i.net)}</Sum>
            {totals(i.lines).breakdown.map((b) => (
              <Sum key={b.rate} label={`VAT at ${b.rate}%`}>
                {money(toPounds(b.vat))}
              </Sum>
            ))}
          </>
        ) : null}
        <Sum label="Total" strong>
          {money(i.amount)}
        </Sum>
        {i.payments.length ? (
          <>
            <Sum label="Paid so far">{money(i.paidAmount)}</Sum>
            <Sum label="Left to pay" strong>
              {money(owed(i))}
            </Sum>
          </>
        ) : null}
      </dl>
      {i.supplier.paymentDetails ? (
        <div className="mt-6 border-t border-line pt-4">
          <h2 className="text-[13px] font-medium text-muted">How to pay</h2>
          <p className="mt-1 whitespace-pre-line text-ink">{i.supplier.paymentDetails}</p>
          <p className="mt-1 text-muted">Use {i.number} as the reference.</p>
        </div>
      ) : null}
      {i.notes ? (
        <div className="mt-6 border-t border-line pt-4">
          <h2 className="text-[13px] font-medium text-muted">Notes</h2>
          <p className="mt-1 whitespace-pre-line text-ink">{i.notes}</p>
        </div>
      ) : null}
    </article>
  );
}

function Who({ party: p, title }: { party: Party; title: ReactNode }) {
  return (
    <div className="min-w-0 text-muted">
      {title}
      {p.contact && p.contact !== p.name ? <p>{p.contact}</p> : null}
      {p.address ? <p className="whitespace-pre-line">{p.address}</p> : null}
      {p.email ? <p className="break-all">{p.email}</p> : null}
      {p.phone ? <p>{p.phone}</p> : null}
      {p.vatNumber ? <p>VAT number {p.vatNumber}</p> : null}
      {p.companyNumber ? <p>Company number {p.companyNumber}</p> : null}
    </div>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex gap-2 sm:justify-end">
    <dt className="text-muted">{label}</dt>
    <dd className="font-medium text-ink">{children}</dd>
  </div>
);
const Sum = ({ label, strong, children }: { label: string; strong?: boolean; children: ReactNode }) => (
  <div className={strong ? "flex justify-between gap-6 text-base font-semibold text-ink" : "flex justify-between gap-6"}>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);
