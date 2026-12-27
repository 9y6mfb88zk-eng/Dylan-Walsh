"use client";

import { ArrowLeft, Download, Pencil, Printer, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonClass, ButtonLink } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { InvoiceSheet } from "@/features/invoices/invoice-sheet";
import { formatDate, money } from "@/lib/format";
import { daysOverdue, owed } from "@/lib/selectors";
import type { InvoiceDetail } from "@/lib/types";
import { useBusy } from "@/lib/use-busy";
import { useJobAction } from "./use-job";

export function ContractorInvoice({ invoice: i, jobKey, landlord, mine, now }: { invoice: InvoiceDetail; jobKey: string; landlord: string; mine: boolean; now: string }) {
  const act = useJobAction(jobKey);
  const router = useRouter();
  const [busy, run] = useBusy();
  const [deleting, setDeleting] = useState(false);
  const late = daysOverdue(i, now);
  const text = {
    Draft: "Only you can see this draft. Check it, then send it.",
    Submitted: `Sent to ${landlord}. They have not opened it yet.`,
    "Awaiting approval": `${landlord} has it and needs to approve it.`,
    Approved: late ? `Approved. Payment is ${late} days late.` : `Approved. Payment is due ${formatDate(i.dueAt)}.`,
    "Partially paid": `${money(i.paidAmount)} has been recorded as paid. ${money(owed(i))} is left.`,
    Paid: `${landlord} has recorded this as paid.`,
    Rejected: i.rejectionReason ? `${landlord} sent this back: “${i.rejectionReason}”` : `${landlord} sent this back.`,
  }[i.status];
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/contractor/invoices" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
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
      <section aria-label="Where this invoice stands" className="mb-5 rounded-lg border border-accent-soft bg-accent-tint p-4 text-[15px] text-ink sm:p-5 print:hidden">
        <p>{text}</p>
        {mine ? (
          <div className="mt-3 flex flex-wrap gap-2.5 empty:hidden">
            {i.status === "Draft" ? (
              <>
                <Button variant="primary" disabled={busy} onClick={() => void run(() => act("sendInvoice", i.id))}>
                  Send to {landlord}
                </Button>
                <ButtonLink href={`/contractor/invoices/new?job=${jobKey}&draft=${i.id}`}>
                  <Pencil className="size-4" aria-hidden />
                  Edit
                </ButtonLink>
                <Button variant="danger" onClick={() => setDeleting(true)}>
                  <Trash2 className="size-4" aria-hidden />
                  Delete
                </Button>
              </>
            ) : null}
            {i.status === "Rejected" ? (
              <ButtonLink variant="primary" href={`/contractor/invoices/new?job=${jobKey}&copy=${i.id}`}>
                Send a corrected invoice
              </ButtonLink>
            ) : null}
          </div>
        ) : null}
      </section>
      <InvoiceSheet invoice={i} now={now} />
      {deleting ? (
        <Modal
          title="Delete this draft?"
          size="sm"
          onClose={() => setDeleting(false)}
          footer={
            <>
              <Button onClick={() => setDeleting(false)}>Keep it</Button>
              <Button variant="danger" disabled={busy} onClick={() => void run(async () => (await act("deleteInvoice", i.id)) && router.push(`/contractor/jobs/${jobKey}`))}>
                Delete draft
              </Button>
            </>
          }
        >
          <p className="text-sm">The number {i.number} won&apos;t be used again.</p>
        </Modal>
      ) : null}
    </>
  );
}
