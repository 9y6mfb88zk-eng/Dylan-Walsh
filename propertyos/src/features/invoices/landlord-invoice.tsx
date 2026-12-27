"use client";

import { ArrowLeft, Download, FileQuestion, Printer, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, buttonClass, ButtonLink, IconButton } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { FormModal } from "@/components/ui/form-modal";
import { EmptyState, Panel, PanelHeader } from "@/components/ui/panel";
import { formatDate, formatShort, fromDateInput, isoDate, money, plural } from "@/lib/format";
import { daysOverdue, invoiceStage, owed } from "@/lib/selectors";
import type { InvoiceDetail } from "@/lib/types";
import { useBusy } from "@/lib/use-busy";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";
import { approvedQuote } from "@/lib/workflow";
import { InvoiceSheet } from "./invoice-sheet";

export function LandlordInvoice({ invoice: i }: { invoice?: InvoiceDetail }) {
  const s = useWorkspace();
  const actions = useActions();
  const router = useRouter();
  const canSpend = useCan("spend");
  const canWork = useCan("work");
  const [busy, run] = useBusy();
  const [open, setOpen] = useState<"reject" | "pay">();
  const submitted = i?.status === "Submitted" && canWork ? i.id : undefined;

  // Opening an invoice a contractor sent marks it as being looked at.
  useEffect(() => {
    if (submitted) void actions.seenInvoice(submitted).then((x) => x?.ok && router.refresh());
  }, [submitted, actions, router]);

  if (!i) {
    return (
      <Panel>
        <EmptyState icon={FileQuestion} title="We can't find that invoice" body="It may have been removed, or it belongs to another account." action={<ButtonLink href="/app/finance?tab=invoices">All invoices</ButtonLink>} />
      </Panel>
    );
  }
  const item = s.cases.find((c) => c.id === i.caseId);
  const quote = item && approvedQuote(item);
  const gap = quote ? Math.round((i.amount - quote.amount) * 100) / 100 : 0;
  const rejected = i.status === "Rejected";
  const stage = invoiceStage(i);
  const late = rejected ? 0 : daysOverdue(i, s.now);
  const history = item?.events.filter((e) => e.kind === "invoice" && e.text.includes(i.number)).reverse() ?? [];
  const after = (work: Promise<{ ok: boolean } | undefined>) => work.then((x) => (x?.ok ? (router.refresh(), x) : undefined));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/app/finance?tab=invoices" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden />
          Invoices
        </Link>
        <div className="flex gap-2">
          <Button onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden />
            Print
          </Button>
          <a href={`/api/invoices/${i.id}/pdf`} download className={buttonClass()}>
            <Download className="size-4" aria-hidden />
            Download PDF
          </a>
        </div>
      </div>
      <h1 className="sr-only">Invoice {i.number}</h1>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px] print:block">
        <InvoiceSheet invoice={i} now={s.now} />
        <div className="space-y-5 print:hidden">
          <Panel>
            <PanelHeader title={rejected ? "Rejected" : stage === "To approve" ? "Check and approve" : stage === "To pay" ? "Pay this invoice" : "Paid"} />
            <div className="space-y-3 px-4 pb-5 text-sm sm:px-5">
              {late ? <p className="font-medium text-danger">{plural(late, "day")} overdue</p> : null}
              {rejected ? (
                <p>
                  Sent back{i.rejectedAt ? ` on ${formatShort(i.rejectedAt)}` : ""}. {i.rejectionReason ? `“${i.rejectionReason}”` : ""} It is not counted as spend.
                </p>
              ) : stage === "To approve" ? (
                <p>{quote ? (gap ? `This is ${money(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than the quotation you approved for ${money(quote.amount)}.` : `This matches the quotation you approved for ${money(quote.amount)}.`) : "There is no approved quotation to compare this with."}</p>
              ) : stage === "To pay" ? (
                <p>{money(owed(i))} is left to pay. Pay it from your own bank, then record it here. PropertyOS does not send money.</p>
              ) : (
                <p>Paid in full{i.paidAt ? ` on ${formatDate(i.paidAt)}` : ""}.</p>
              )}
              {canSpend && !rejected && stage !== "Paid" ? (
                <div className="flex flex-wrap gap-2">
                  {stage === "To approve" ? (
                    <Button variant="primary" disabled={busy} onClick={() => void run(() => after(actions.approveInvoice(i.id)))}>
                      Approve
                    </Button>
                  ) : (
                    <Button variant="primary" onClick={() => setOpen("pay")}>
                      Record a payment
                    </Button>
                  )}
                  {i.paidAmount ? null : (
                    <Button variant="danger" onClick={() => setOpen("reject")}>
                      Reject
                    </Button>
                  )}
                </div>
              ) : null}
            </div>
          </Panel>
          {i.payments.length ? (
            <Panel>
              <PanelHeader title="Payments" />
              <ul className="divide-y divide-line px-4 pb-3 text-sm sm:px-5">
                {i.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span>
                      <span className="block font-medium text-ink tabular-nums">{money(p.amount)}</span>
                      <span className="block text-[13px] text-muted">
                        {formatDate(fromDateInput(p.paidOn))}
                        {p.reference ? `, reference ${p.reference}` : ""}, recorded by {p.recordedBy}
                      </span>
                    </span>
                    {canSpend ? (
                      <IconButton label={`Remove payment of ${money(p.amount)}`} onClick={() => void run(() => after(actions.removePayment(p.id)))}>
                        <Trash2 className="size-4" strokeWidth={1.75} />
                      </IconButton>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
          <Panel>
            <PanelHeader title="The repair" />
            <div className="px-4 pb-5 text-sm sm:px-5">
              <Link href={`/app/maintenance/${i.caseId}`} className="font-medium text-ink hover:text-accent hover:underline">
                {i.description}
              </Link>
              <p className="text-muted">
                {i.caseId}, {i.place}
              </p>
              {history.length ? (
                <ol className="mt-3 space-y-2 border-t border-line pt-3">
                  {history.map((e) => (
                    <li key={e.id}>
                      <span className="block text-ink">{e.text}</span>
                      <span className="block text-[13px] text-muted">
                        {e.author}, {formatShort(e.at)}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : null}
            </div>
          </Panel>
          <p className="text-[13px] text-muted">PropertyOS keeps a record of invoices. It does not check VAT numbers with HMRC and is not an accounting system.</p>
        </div>
      </div>
      {open === "reject" ? <Reject invoice={i} onClose={() => setOpen(undefined)} onDone={() => router.refresh()} /> : null}
      {open === "pay" ? <Pay invoice={i} today={isoDate(s.now)} onClose={() => setOpen(undefined)} onDone={() => router.refresh()} /> : null}
    </>
  );
}

function Reject({ invoice: i, onClose, onDone }: { invoice: InvoiceDetail; onClose: () => void; onDone: () => void }) {
  const actions = useActions();
  const [reason, setReason] = useState("");
  return (
    <FormModal
      title={`Reject ${i.number}?`}
      description={`${money(i.amount)} from ${i.supplier.name}`}
      button="Reject invoice"
      danger
      disabled={!reason.trim()}
      onClose={onClose}
      onSubmit={async () => {
        const x = await actions.rejectInvoice(i.id, reason.trim());
        if (x?.ok) onDone();
        return x?.ok;
      }}
    >
      <Field label="What is wrong with it?" hint="If the contractor uses PropertyOS, they see this and can send a corrected invoice.">
        {(p) => <Textarea {...p} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />}
      </Field>
    </FormModal>
  );
}

function Pay({ invoice: i, today, onClose, onDone }: { invoice: InvoiceDetail; today: string; onClose: () => void; onDone: () => void }) {
  const actions = useActions();
  const left = owed(i);
  const [amount, setAmount] = useState(left.toFixed(2));
  const [paidOn, setPaidOn] = useState(today);
  const [reference, setReference] = useState("");
  const value = Number(amount);
  const bad = !(value > 0) || value > left;
  return (
    <FormModal
      title="Record a payment"
      description={`${i.number}, ${money(left)} left to pay`}
      button="Save payment"
      disabled={bad || !paidOn}
      onClose={onClose}
      onSubmit={async () => {
        const x = await actions.payInvoice(i.id, { amount: value, paidOn, reference: reference.trim() || undefined });
        if (x?.ok) onDone();
        return x?.ok;
      }}
    >
      <p className="text-sm">Do this after you have paid from your own bank. No money moves from here.</p>
      <Field label="Amount paid (£)" error={bad ? `Enter an amount up to ${money(left)}` : undefined}>
        {(p) => <Input {...p} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}
      </Field>
      <Field label="Date paid">{(p) => <Input {...p} type="date" max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />}</Field>
      <Field label="Payment reference" optional>
        {(p) => <Input {...p} value={reference} maxLength={60} placeholder={i.number} onChange={(e) => setReference(e.target.value)} />}
      </Field>
    </FormModal>
  );
}
