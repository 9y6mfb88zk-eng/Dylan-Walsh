"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useActions, useDemo } from "@/lib/demo-context";
import { addDays, fromDateInput, isoDate } from "@/lib/format";
import { VISIT_WINDOWS, type MaintenanceCase } from "@/lib/types";
import { useRankedContractors } from "./case-controls";

function ContractorSelect({ item, value, onChange, error }: { item: MaintenanceCase; value: string; onChange: (id: string) => void; error?: string }) {
  const contractors = useRankedContractors(item);
  return (
    <Field label="Contractor" error={error}>
      {(p) => (
        <Select {...p} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose a contractor</option>
          {contractors.map((c) => (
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

export function VisitModal({ item, onClose }: { item: MaintenanceCase; onClose: () => void }) {
  const { now } = useDemo();
  const actions = useActions();
  const id = useId();
  const today = isoDate(now);
  const [contractorId, setContractorId] = useState(item.visit?.contractorId ?? item.contractorId ?? "");
  const [date, setDate] = useState(item.visit ? isoDate(item.visit.date) : isoDate(addDays(now, 1)));
  const [window, setWindow] = useState<string>(item.visit?.window ?? VISIT_WINDOWS[0]);
  const [tried, setTried] = useState(false);
  const dateError = !date ? "Choose a date" : date < today ? "Choose today or a later date" : undefined;
  return (
    <Modal
      title={item.visit ? "Change the visit" : "Book a visit"}
      description="The tenant sees the date and time in their portal."
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="primary">
            {item.visit ? "Save visit" : "Book visit"}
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
        {item.access ? (
          <p className="rounded-md bg-canvas px-3 py-2.5 text-[13px]">
            <span className="font-medium text-ink">Tenant access note:</span> {item.access}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

export function CompleteModal({ item, onClose }: { item: MaintenanceCase; onClose: () => void }) {
  const actions = useActions();
  const id = useId();
  const approved = item.quotes.find((q) => q.status === "Approved")?.amount;
  const [cost, setCost] = useState(String(approved ?? ""));
  const [tried, setTried] = useState(false);
  const bad = cost.trim() === "" || !(Number(cost) >= 0);
  return (
    <Modal
      title={item.status === "Completed" ? "Record the final cost" : "Complete this case"}
      description={item.title}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="primary">
            {item.status === "Completed" ? "Save cost" : "Complete case"}
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (bad) return;
          actions.completeCase(item.id, Number(cost));
          onClose();
        }}
      >
        <Field label="Final cost (£)" hint="This adds an unpaid invoice to Finance. Enter 0 if there was no charge." error={tried && bad ? "Enter the cost, or 0 if there was none" : undefined}>
          {(p) => <Input {...p} inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />}
        </Field>
      </form>
    </Modal>
  );
}
