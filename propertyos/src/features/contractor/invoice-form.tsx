"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Panel } from "@/components/ui/panel";
import { type DraftLine, fromLine, lineProblem, LinesEditor, newLine, toLines } from "@/features/invoices/lines-editor";
import { addDays, isoDate, money } from "@/lib/format";
import type { InvoiceDetail } from "@/lib/types";
import { useBusy } from "@/lib/use-busy";
import { useJobAction } from "./use-job";

export interface InvoiceFor {
  key: string;
  ref: string;
  title: string;
  landlord: string;
  quote?: number;
}

/** Writing or changing an invoice. It is saved as a draft first, and only the contractor can see it until it is sent. */
export function InvoiceForm({ job, draft, copyOf, vatNumber, paymentDetails, now }: { job: InvoiceFor; draft?: InvoiceDetail; copyOf?: InvoiceDetail; vatNumber?: string; paymentDetails?: string; now: string }) {
  const act = useJobAction(job.key);
  const router = useRouter();
  const [busy, run] = useBusy();
  const vat = Boolean(vatNumber);
  const from = draft ?? copyOf;
  const [issuedOn, setIssuedOn] = useState(draft?.issuedOn ?? isoDate(now));
  const [dueOn, setDueOn] = useState(draft ? isoDate(draft.dueAt) : isoDate(addDays(now, 14)));
  const [lines, setLines] = useState<DraftLine[]>(() => from?.lines.map(fromLine) ?? [newLine({ description: job.title, vat: vat ? "20" : "", unitPrice: job.quote && !vat ? String(job.quote) : "" })]);
  const [notes, setNotes] = useState(from?.notes ?? "");
  const [tried, setTried] = useState(false);
  const problem = lineProblem(lines) ?? (!issuedOn || !dueOn ? "Choose both dates" : dueOn < issuedOn ? "The due date is before the invoice date" : undefined);

  const save = (send: boolean) => {
    setTried(true);
    if (problem) return;
    void run(async () => {
      const saved = await act("saveInvoice", { issuedOn, dueOn, lines: toLines(lines, vat), notes: notes.trim() || undefined }, draft?.id);
      if (!saved) return;
      const id = String(saved.data);
      if (send && !(await act("sendInvoice", id))) return router.replace(`/contractor/invoices/${id}`);
      router.push(`/contractor/invoices/${id}`);
    });
  };

  return (
    <>
      <Link href={`/contractor/jobs/${job.key}`} className="mb-3 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        {job.title}
      </Link>
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">{draft ? `Edit ${draft.number}` : "New invoice"}</h1>
      <p className="mt-1 text-sm text-muted">
        To {job.landlord} for {job.ref}.{job.quote ? ` Your approved price was ${money(job.quote)}.` : ""}
      </p>
      <Panel className="mt-5 p-4 sm:p-6">
        <form
          noValidate
          className="max-w-2xl space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            save(true);
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Invoice date">{(p) => <Input {...p} type="date" value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} />}</Field>
            <Field label="Payment due">{(p) => <Input {...p} type="date" min={issuedOn} value={dueOn} onChange={(e) => setDueOn(e.target.value)} />}</Field>
          </div>
          <p className="text-[13px] text-muted">
            {vat ? `Your VAT number, ${vatNumber}, is printed on the invoice.` : "No VAT is charged, because your business details don't have a VAT number."}{" "}
            <Link href="/contractor/settings" className="text-accent underline underline-offset-2">
              Business details
            </Link>
          </p>
          <LinesEditor lines={lines} onChange={setLines} vat={vat} />
          <Field label="Notes" optional>
            {(p) => <Textarea {...p} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />}
          </Field>
          {paymentDetails ? (
            <div className="rounded-md bg-canvas px-3 py-2.5 text-[13px]">
              <p className="font-medium text-ink">How to pay, as printed on the invoice</p>
              <p className="mt-0.5 whitespace-pre-line">{paymentDetails}</p>
            </div>
          ) : (
            <p className="rounded-md bg-warn-tint px-3 py-2.5 text-[13px] text-ink">
              Your invoice won&apos;t say how to pay you.{" "}
              <Link href="/contractor/settings" className="font-medium text-accent underline underline-offset-2">
                Add your payment details
              </Link>
            </p>
          )}
          {tried && problem ? (
            <p role="alert" className="text-sm text-danger">
              {problem}.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" variant="primary" size="lg" disabled={busy}>
              Send to {job.landlord}
            </Button>
            <Button size="lg" disabled={busy} onClick={() => save(false)}>
              Save as a draft
            </Button>
          </div>
        </form>
      </Panel>
    </>
  );
}
