"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useBusy } from "@/lib/use-busy";
import { useActions } from "@/lib/workspace";
import { CONTRACTOR_STATUSES, TRADES, type Contractor, type ContractorStatus, type Trade } from "@/lib/types";

export function ContractorFormModal({ contractor, onClose, onSaved }: { contractor?: Contractor; onClose: () => void; onSaved?: () => void }) {
  const actions = useActions();
  const formId = useId();
  const [busy, run] = useBusy();
  const [tried, setTried] = useState(false);
  const [f, setF] = useState({
    name: contractor?.name ?? "",
    company: contractor?.company ?? "",
    trade: contractor?.trade ?? ("" as Trade | ""),
    phone: contractor?.phone ?? "",
    email: contractor?.email ?? "",
    area: contractor?.area ?? "",
    status: contractor?.status ?? ("Available" as ContractorStatus),
  });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const errors: Record<string, string | undefined> = {
    name: f.name.trim() ? undefined : "Enter a contact name",
    company: f.company.trim() ? undefined : "Enter the company name",
    trade: f.trade ? undefined : "Choose a trade",
    phone: !f.phone.trim() || f.phone.replace(/\D/g, "").length >= 10 ? undefined : "Enter a full phone number",
    email: !f.email.trim() || /^\S+@\S+\.\S+$/.test(f.email.trim()) ? undefined : "Enter an email like name@company.co.uk",
    area: f.area.trim() ? undefined : "Enter the area they cover",
  };
  const show = (k: string) => (tried ? errors[k] : undefined);

  return (
    <Modal
      title={contractor ? "Edit contractor" : "Add a contractor"}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={formId} variant="primary" disabled={busy}>
            {contractor ? "Save changes" : "Add contractor"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (Object.values(errors).some(Boolean)) return;
          void run(async () => {
            const result = await actions.saveContractor({ name: f.name.trim(), company: f.company.trim(), trade: f.trade as Trade, phone: f.phone.trim(), email: f.email.trim(), area: f.area.trim(), status: f.status }, contractor?.id);
            if (!result?.ok) return;
            onSaved?.();
            onClose();
          });
        }}
      >
        <Field label="Contact name" error={show("name")}>
          {(p) => <Input {...p} value={f.name} autoComplete="off" onChange={(e) => set({ name: e.target.value })} />}
        </Field>
        <Field label="Company" error={show("company")}>
          {(p) => <Input {...p} value={f.company} autoComplete="off" onChange={(e) => set({ company: e.target.value })} />}
        </Field>
        <Field label="Trade" error={show("trade")}>
          {(p) => (
            <Select {...p} value={f.trade} onChange={(e) => set({ trade: e.target.value as Trade })}>
              <option value="">Choose a trade</option>
              {TRADES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Status">
          {(p) => (
            <Select {...p} value={f.status} onChange={(e) => set({ status: e.target.value as ContractorStatus })}>
              {CONTRACTOR_STATUSES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Phone" optional error={show("phone")}>
          {(p) => <Input {...p} type="tel" value={f.phone} autoComplete="off" onChange={(e) => set({ phone: e.target.value })} />}
        </Field>
        <Field label="Email" optional error={show("email")} hint="Needed to invite them to the contractor portal.">
          {(p) => <Input {...p} type="email" value={f.email} autoComplete="off" onChange={(e) => set({ email: e.target.value })} />}
        </Field>
        <Field label="Service area" error={show("area")} className="sm:col-span-2">
          {(p) => <Input {...p} value={f.area} placeholder="Greater Manchester" autoComplete="off" onChange={(e) => set({ area: e.target.value })} />}
        </Field>
      </form>
    </Modal>
  );
}
