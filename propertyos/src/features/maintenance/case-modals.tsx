"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useActions, useDemo } from "@/lib/demo-context";
import { addDays, formatDate, formatShort, formatWeekday, fromDateInput, isoDate, money } from "@/lib/format";
import { VISIT_WINDOWS, type MaintenanceCase } from "@/lib/types";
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
          <Button type="submit" form={id} variant="primary">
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
          actions.addQuote(item.id, contractorId, Number(amount), notes.trim() || undefined);
          onClose();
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

const partOf = (window: string) => (window < "12" ? "Morning" : "Afternoon");
const WINDOW_FOR = { Morning: VISIT_WINDOWS[0], Afternoon: VISIT_WINDOWS.find((w) => partOf(w) === "Afternoon") ?? VISIT_WINDOWS[0] } as const;

export function VisitModal({ item, onClose }: { item: MaintenanceCase; onClose: () => void }) {
  const { now } = useDemo();
  const actions = useActions();
  const id = useId();
  const today = isoDate(now);
  const booked = bookedVisit(item);
  const slots = (item.availability?.slots ?? []).filter((x) => isoDate(x.date) >= today);
  const [contractorId, setContractorId] = useState(booked?.contractorId ?? item.contractorId ?? "");
  const [date, setDate] = useState(isoDate(booked?.date ?? slots[0]?.date ?? addDays(now, 1)));
  const [window, setWindow] = useState<string>(booked?.window ?? (slots[0] ? WINDOW_FOR[slots[0].part] : VISIT_WINDOWS[0]));
  const [tried, setTried] = useState(false);
  const dateError = !date ? "Choose a date" : date < today ? "Choose today or a later date" : undefined;
  return (
    <Modal
      title={booked ? "Change the visit" : "Book a visit"}
      description="The tenant sees the date and time in their portal."
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="primary">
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
          actions.scheduleVisit(item.id, { contractorId, date: fromDateInput(date), window });
          onClose();
        }}
      >
        <ContractorSelect item={item} value={contractorId} onChange={setContractorId} error={tried && !contractorId ? "Choose a contractor" : undefined} />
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
            <Select {...p} value={window} onChange={(e) => setWindow(e.target.value)}>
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

export function InvoiceModal({ item, onClose }: { item: MaintenanceCase; onClose: () => void }) {
  const { now } = useDemo();
  const actions = useActions();
  const id = useId();
  const quote = approvedQuote(item);
  const [contractorId, setContractorId] = useState(quote?.contractorId ?? item.contractorId ?? "");
  const [amount, setAmount] = useState(String(quote?.amount ?? ""));
  const [days, setDays] = useState("30");
  const [tried, setTried] = useState(false);
  const value = Number(amount);
  const bad = !(value > 0);
  const gap = quote && !bad ? value - quote.amount : 0;
  return (
    <Modal
      title="Record an invoice"
      description={item.title}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="primary">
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
          if (bad || !contractorId) return;
          actions.recordInvoice(item.id, { contractorId, amount: value, dueInDays: Number(days) });
          onClose();
        }}
      >
        <ContractorSelect item={item} value={contractorId} onChange={setContractorId} error={tried && !contractorId ? "Choose a contractor" : undefined} />
        <Field
          label="Invoice amount (£)"
          error={tried && bad ? "Enter an amount above zero" : undefined}
          hint={quote ? (gap ? `${money(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than the approved quotation of ${money(quote.amount)}.` : `Matches the approved quotation of ${money(quote.amount)}.`) : "There is no approved quotation to compare this with."}
        >
          {(p) => <Input {...p} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}
        </Field>
        <Field label="Payment terms" hint={`Due ${formatDate(addDays(now, Number(days)))}. Recording an invoice does not approve or pay it.`}>
          {(p) => (
            <Select {...p} value={days} onChange={(e) => setDays(e.target.value)}>
              {["7", "14", "30"].map((d) => (
                <option key={d} value={d}>
                  {d} days
                </option>
              ))}
            </Select>
          )}
        </Field>
      </form>
    </Modal>
  );
}
