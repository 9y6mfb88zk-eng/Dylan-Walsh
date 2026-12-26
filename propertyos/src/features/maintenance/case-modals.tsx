"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useActions, useWorkspace } from "@/lib/workspace";
import { addDays, formatDate, formatShort, formatWeekday, fromDateInput, isoDate, money } from "@/lib/format";
import { AREAS, CATEGORIES, VISIT_WINDOWS, type Area, type Category, type MaintenanceCase } from "@/lib/types";
import { isVatNumber, toPounds, totals } from "@/lib/invoice-math";
import { useBusy } from "@/lib/use-busy";
import { type DraftLine, lineProblem, LinesEditor, newLine, toLines } from "@/features/invoices/lines-editor";
import { approvedQuote, bookedVisit } from "@/lib/workflow";
import { useRankedContractors } from "./case-controls";

function ContractorSelect({ item, value, onChange, error }: { item: MaintenanceCase; value: string; onChange: (id: string) => void; error?: string }) {
  const contractors = useRankedContractors(item);
  return (
    <Field label="Contractor" error={error}>
      {(p) => (
        <Select {...p} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose a contractor</option>
          {contractors.map(({ contractor: c }) => (
            <option key={c.id} value={c.id}>
              {c.company} ({c.trade.toLowerCase()})
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

export function QuoteModal({ item, onClose }: { item: MaintenanceCase; onClose: () => void }) {
  const actions = useActions();
  const id = useId();
  const [contractorId, setContractorId] = useState(item.contractorId ?? "");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, run] = useBusy();
  const [tried, setTried] = useState(false);
  const badAmount = !(Number(amount) > 0);
  return (
    <Modal
      title="Record a quotation"
      description={item.title}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="primary" disabled={busy}>
            Save quotation
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!contractorId || badAmount) return;
          void run(async () => {
            const result = await actions.addQuote(item.id, contractorId, Number(amount), notes.trim() || undefined);
            if (result?.ok) onClose();
          });
        }}
      >
        <ContractorSelect item={item} value={contractorId} onChange={setContractorId} error={tried && !contractorId ? "Choose a contractor" : undefined} />
        <Field label="Amount (£)" error={tried && badAmount ? "Enter an amount above zero" : undefined}>
          {(p) => <Input {...p} inputMode="decimal" value={amount} placeholder="240" onChange={(e) => setAmount(e.target.value)} />}
        </Field>
        <Field label="What it covers" optional>
          {(p) => <Textarea {...p} value={notes} onChange={(e) => setNotes(e.target.value)} />}
        </Field>
      </form>
    </Modal>
  );
}

type Window = (typeof VISIT_WINDOWS)[number];
const partOf = (window: string) => (window < "12" ? "Morning" : "Afternoon");
const WINDOW_FOR = { Morning: VISIT_WINDOWS[0], Afternoon: VISIT_WINDOWS.find((w) => partOf(w) === "Afternoon") ?? VISIT_WINDOWS[0] } as const;

export function VisitModal({ item, onClose }: { item: MaintenanceCase; onClose: () => void }) {
  const { now } = useWorkspace();
  const actions = useActions();
  const id = useId();
  const today = isoDate(now);
  const booked = bookedVisit(item);
  const slots = (item.availability?.slots ?? []).filter((x) => isoDate(x.date) >= today);
  const offered = (item.proposedTimes ?? []).filter((x) => isoDate(x.date) >= today);
  const [contractorId, setContractorId] = useState(booked?.contractorId ?? item.contractorId ?? "");
  const [date, setDate] = useState(isoDate((booked && !booked.needsNewTime ? booked.date : undefined) ?? offered[0]?.date ?? slots[0]?.date ?? booked?.date ?? addDays(now, 1)));
  const [window, setWindow] = useState<Window>((booked?.window as Window) ?? (offered[0]?.window as Window) ?? (slots[0] ? WINDOW_FOR[slots[0].part] : VISIT_WINDOWS[0]));
  const [busy, run] = useBusy();
  const [tried, setTried] = useState(false);
  const dateError = !date ? "Choose a date" : date < today ? "Choose today or a later date" : undefined;
  return (
    <Modal
      title={booked ? "Change the visit" : "Book a visit"}
      description="The tenant and the contractor are told if they use PropertyOS."
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="primary" disabled={busy}>
            {booked ? "Save visit" : "Book visit"}
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!contractorId || dateError) return;
          void run(async () => {
            const result = await actions.scheduleVisit(item.id, { contractorId, date, window });
            if (result?.ok) onClose();
          });
        }}
      >
        <ContractorSelect item={item} value={contractorId} onChange={setContractorId} error={tried && !contractorId ? "Choose a contractor" : undefined} />
        {offered.length ? (
          <div className="rounded-md bg-canvas px-3 py-2.5 text-[13px]">
            <p className="font-medium text-ink">Times the contractor suggested</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {offered.map((x) => (
                <button
                  key={`${x.date}${x.window}`}
                  type="button"
                  aria-pressed={isoDate(x.date) === date && x.window === window}
                  onClick={() => {
                    setDate(isoDate(x.date));
                    setWindow(x.window as Window);
                  }}
                  className={`h-9 rounded-md border px-2.5 text-ink ${isoDate(x.date) === date && x.window === window ? "border-accent bg-accent-tint" : "border-line-strong bg-surface hover:border-navy-300"}`}
                >
                  {formatWeekday(x.date)} {formatShort(x.date)}, {x.window}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {item.availability ? (
          <div className="rounded-md bg-canvas px-3 py-2.5 text-[13px]">
            <p className="font-medium text-ink">{item.availability.anyTime ? "The tenant can do any weekday." : slots.length ? "Times the tenant offered" : "The tenant has not picked times."}</p>
            {slots.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {slots.map((x) => {
                  const on = isoDate(x.date) === date && (window === WINDOW_FOR[x.part] || partOf(window) === x.part);
                  return (
                    <button
                      key={`${x.date}${x.part}`}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setDate(isoDate(x.date));
                        setWindow(WINDOW_FOR[x.part]);
                      }}
                      className={`h-9 rounded-md border px-2.5 text-ink ${on ? "border-accent bg-accent-tint" : "border-line-strong bg-surface hover:border-navy-300"}`}
                    >
                      {formatWeekday(x.date)} {formatShort(x.date)}, {x.part.toLowerCase()}
                    </button>
                  );
                })}
              </div>
            ) : null}
            {item.availability.note ? <p className="mt-1.5">{item.availability.note}</p> : null}
          </div>
        ) : null}
        <Field label="Date" error={tried ? dateError : undefined}>
          {(p) => <Input {...p} type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
        <Field label="Arrival window">
          {(p) => (
            <Select {...p} value={window} onChange={(e) => setWindow(e.target.value as Window)}>
              {VISIT_WINDOWS.map((w) => (
                <option key={w}>{w}</option>
              ))}
            </Select>
          )}
        </Field>
      </form>
    </Modal>
  );
}

const TERMS = ["7", "14", "30"];

/** Records an invoice that arrived by post or email. Contractors who use the portal send theirs straight in. */
export function InvoiceModal({ item, onClose }: { item: MaintenanceCase; onClose: () => void }) {
  const s = useWorkspace();
  const actions = useActions();
  const [busy, run] = useBusy();
  const id = useId();
  const quote = approvedQuote(item);
  const today = isoDate(s.now);
  const [contractorId, setContractorId] = useState(quote?.contractorId ?? item.contractorId ?? "");
  const [number, setNumber] = useState("");
  const [issuedOn, setIssuedOn] = useState(today);
  const [days, setDays] = useState("30");
  const known = s.contractors.find((c) => c.id === contractorId)?.vatNumber ?? "";
  const [vat, setVat] = useState(Boolean(known));
  const [vatNumber, setVatNumber] = useState(known);
  const [lines, setLines] = useState<DraftLine[]>(() => [newLine({ description: item.title, unitPrice: quote ? String(quote.amount) : "" })]);
  const [tried, setTried] = useState(false);

  const problem = lineProblem(lines);
  const vatProblem = vat && !isVatNumber(vatNumber) ? "Enter the VAT number printed on the invoice" : undefined;
  const dueOn = issuedOn ? isoDate(addDays(fromDateInput(issuedOn), Number(days))) : "";
  const total = toPounds(totals(toLines(lines, vat)).total);
  const gap = quote ? Math.round((total - quote.amount) * 100) / 100 : 0;

  return (
    <Modal
      title="Record an invoice"
      description={item.title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="primary" disabled={busy}>
            Save invoice
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (problem || vatProblem || !contractorId || !issuedOn) return;
          void run(async () => {
            const result = await actions.recordInvoice(item.id, { contractorId, number: number.trim() || undefined, supplierVatNumber: vat ? vatNumber.trim() : undefined, issuedOn, dueOn, lines: toLines(lines, vat) });
            if (result?.ok) onClose();
          });
        }}
      >
        <ContractorSelect item={item} value={contractorId} onChange={setContractorId} error={tried && !contractorId ? "Choose a contractor" : undefined} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Invoice number" optional hint={number ? undefined : "We'll make one up if it has none."}>
            {(p) => <Input {...p} value={number} maxLength={40} autoComplete="off" onChange={(e) => setNumber(e.target.value)} />}
          </Field>
          <Field label="Invoice date" error={tried && !issuedOn ? "Choose a date" : undefined}>
            {(p) => <Input {...p} type="date" value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} />}
          </Field>
          <Field label="Payment terms" hint={dueOn ? `Due ${formatDate(fromDateInput(dueOn))}` : undefined}>
            {(p) => (
              <Select {...p} value={days} onChange={(e) => setDays(e.target.value)}>
                {TERMS.map((d) => (
                  <option key={d} value={d}>
                    {d} days
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <div>
          <label className="flex min-h-8 items-center gap-2.5 text-sm text-ink">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={vat}
              onChange={(e) => {
                setVat(e.target.checked);
                if (e.target.checked) setLines(lines.map((l) => (l.vat ? l : { ...l, vat: "20" })));
              }}
            />
            This invoice charges VAT
          </label>
          {vat ? (
            <Field label="Supplier's VAT number" className="mt-2" error={tried ? vatProblem : undefined}>
              {(p) => <Input {...p} value={vatNumber} placeholder="GB 123 4567 89" autoComplete="off" onChange={(e) => setVatNumber(e.target.value)} />}
            </Field>
          ) : null}
        </div>
        <LinesEditor lines={lines} onChange={setLines} vat={vat} />
        {tried && problem ? (
          <p role="alert" className="text-[13px] text-danger">
            {problem}.
          </p>
        ) : null}
        <p className="rounded-md bg-canvas px-3 py-2.5 text-[13px]">
          {quote ? (gap ? `${money(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than the approved quotation of ${money(quote.amount)}.` : `Matches the approved quotation of ${money(quote.amount)}.`) : "There is no approved quotation to compare this with."} Recording an invoice does not approve or pay it.
        </p>
      </form>
    </Modal>
  );
}

/** Correcting what a case says. The history records that it changed. */
export function EditCaseModal({ item, onClose }: { item: MaintenanceCase; onClose: () => void }) {
  const actions = useActions();
  const [busy, run] = useBusy();
  const id = useId();
  const [f, setF] = useState({ title: item.title, description: item.description, area: item.area, category: item.category });
  const [tried, setTried] = useState(false);
  const bad = !f.title.trim() || !f.description.trim();
  return (
    <Modal
      title="Edit case"
      description={item.id}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="primary" disabled={busy}>
            Save changes
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (bad) return;
          void run(async () => {
            const result = await actions.editCase(item.id, f);
            if (result?.ok) onClose();
          });
        }}
      >
        <Field label="Title" error={tried && !f.title.trim() ? "Enter a short title" : undefined}>
          {(p) => <Input {...p} value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} />}
        </Field>
        <Field label="Description" error={tried && !f.description.trim() ? "Describe the problem" : undefined}>
          {(p) => <Textarea {...p} value={f.description} maxLength={4000} onChange={(e) => setF({ ...f, description: e.target.value })} />}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Category">
            {(p) => (
              <Select {...p} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Category })}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Area">
            {(p) => (
              <Select {...p} value={f.area} onChange={(e) => setF({ ...f, area: e.target.value as Area })}>
                {AREAS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      </form>
    </Modal>
  );
}
