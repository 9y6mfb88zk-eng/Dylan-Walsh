"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useOutcome } from "@/features/account/profile";
import { isVatNumber } from "@/lib/invoice-math";
import { TRADES, type Trade } from "@/lib/types";
import { useBusy } from "@/lib/use-busy";
import { saveBusinessDetails } from "@/server/account-actions";

export interface BusinessValues {
  company: string;
  contactName: string;
  email: string;
  phone: string;
  trade: Trade | "";
  area: string;
  address: string;
  companyNumber: string;
  vatNumber: string;
  paymentDetails: string;
  invoicePrefix: string;
}

export function BusinessForm({ initial, button, onSaved }: { initial: BusinessValues; button: string; onSaved?: () => void }) {
  const settle = useOutcome();
  const [busy, run] = useBusy();
  const [f, setF] = useState(initial);
  const [vat, setVat] = useState(Boolean(initial.vatNumber));
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<BusinessValues>) => setF((x) => ({ ...x, ...patch }));
  const errors: Record<string, string | undefined> = {
    company: f.company.trim() ? undefined : "Enter your business name, or your own name if you work for yourself",
    contactName: f.contactName.trim() ? undefined : "Enter your name",
    trade: f.trade ? undefined : "Choose your main trade",
    area: f.area.trim() ? undefined : "Enter the area you cover",
    email: /^\S+@\S+\.\S+$/.test(f.email.trim()) ? undefined : "Enter a full email address",
    vatNumber: !vat || isVatNumber(f.vatNumber) ? undefined : "Enter a VAT number, like GB 123 4567 89",
  };
  const show = (k: string) => (tried ? errors[k] : undefined);
  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (Object.values(errors).some(Boolean)) return;
        void run(async () => (await settle(() => saveBusinessDetails({ ...f, vatNumber: vat ? f.vatNumber : "" }))) && onSaved?.());
      }}
    >
      <Field label="Business name" error={show("company")}>
        {(p) => <Input {...p} value={f.company} maxLength={120} autoComplete="organization" onChange={(e) => set({ company: e.target.value })} />}
      </Field>
      <Field label="Your name" error={show("contactName")}>
        {(p) => <Input {...p} value={f.contactName} maxLength={100} autoComplete="name" onChange={(e) => set({ contactName: e.target.value })} />}
      </Field>
      <Field label="Main trade" error={show("trade")}>
        {(p) => (
          <Select {...p} value={f.trade} onChange={(e) => set({ trade: e.target.value as Trade })}>
            <option value="">Choose a trade</option>
            {TRADES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Area you cover" error={show("area")}>
        {(p) => <Input {...p} value={f.area} maxLength={160} placeholder="Leeds and Bradford" onChange={(e) => set({ area: e.target.value })} />}
      </Field>
      <Field label="Business email" error={show("email")}>
        {(p) => <Input {...p} type="email" value={f.email} autoComplete="email" onChange={(e) => set({ email: e.target.value })} />}
      </Field>
      <Field label="Phone" optional>
        {(p) => <Input {...p} type="tel" value={f.phone} autoComplete="tel" onChange={(e) => set({ phone: e.target.value })} />}
      </Field>
      <h3 className="mt-2 text-sm font-semibold sm:col-span-2">On your invoices</h3>
      <Field label="Business address" optional className="sm:col-span-2">
        {(p) => <Textarea {...p} className="min-h-20!" value={f.address} maxLength={300} autoComplete="street-address" onChange={(e) => set({ address: e.target.value })} />}
      </Field>
      <Field label="How to pay you" optional className="sm:col-span-2" hint="Printed on your invoices. Landlords you invoice can see it.">
        {(p) => <Textarea {...p} className="min-h-20!" value={f.paymentDetails} maxLength={300} placeholder={"Account name\nSort code and account number"} autoComplete="off" onChange={(e) => set({ paymentDetails: e.target.value })} />}
      </Field>
      <Field label="Company number" optional>
        {(p) => <Input {...p} value={f.companyNumber} maxLength={12} onChange={(e) => set({ companyNumber: e.target.value })} />}
      </Field>
      <Field label="Invoice numbers start with" optional hint={`Your invoices will look like ${f.invoicePrefix}0001.`}>
        {(p) => <Input {...p} value={f.invoicePrefix} maxLength={10} onChange={(e) => set({ invoicePrefix: e.target.value })} />}
      </Field>
      <div className="sm:col-span-2">
        <label className="flex min-h-8 items-center gap-2.5 text-sm text-ink">
          <input type="checkbox" className="size-4 accent-accent" checked={vat} onChange={(e) => setVat(e.target.checked)} />
          My business is registered for VAT
        </label>
        <p className="text-[13px] text-muted">Only registered businesses can charge VAT.</p>
        {vat ? (
          <Field label="VAT number" className="mt-3 sm:max-w-xs" error={show("vatNumber")}>
            {(p) => <Input {...p} value={f.vatNumber} maxLength={20} onChange={(e) => set({ vatNumber: e.target.value })} />}
          </Field>
        ) : null}
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" variant="primary" disabled={busy}>
          {button}
        </Button>
      </div>
    </form>
  );
}
