"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { money } from "@/lib/format";
import { toPounds, totals, VAT_RATES } from "@/lib/invoice-math";
import type { InvoiceLine } from "@/lib/types";

/** What is typed, before it is turned into numbers. */
export interface DraftLine {
  key: number;
  description: string;
  quantity: string;
  unitPrice: string;
  /** "" means no VAT. */
  vat: string;
}

let next = 0;
export const newLine = (from: Partial<Omit<DraftLine, "key">> = {}): DraftLine => ({ key: ++next, description: "", quantity: "1", unitPrice: "", vat: "", ...from });
export const fromLine = (l: InvoiceLine): DraftLine => newLine({ description: l.description, quantity: String(l.quantity), unitPrice: String(l.unitPrice), vat: l.vatRate === null ? "" : String(l.vatRate) });

/** The first thing wrong with the lines, if anything is. */
export function lineProblem(lines: DraftLine[]): string | undefined {
  for (const [i, l] of lines.entries()) {
    const which = lines.length > 1 ? `Line ${i + 1}: ` : "";
    const say = (t: string) => (which ? which + t.charAt(0).toLowerCase() + t.slice(1) : t);
    if (!l.description.trim()) return say("Describe the work or materials");
    if (!(Number(l.quantity) > 0)) return say("Enter a quantity above zero");
    if (l.unitPrice.trim() === "" || !(Number(l.unitPrice) >= 0)) return say("Enter a price");
  }
  return undefined;
}

export const toLines = (lines: DraftLine[], vat: boolean): (InvoiceLine & { vatRate: 20 | 5 | 0 | null })[] =>
  lines.map((l) => ({ description: l.description.trim(), quantity: Number(l.quantity) || 0, unitPrice: Number(l.unitPrice) || 0, vatRate: vat && l.vat !== "" ? (Number(l.vat) as 20 | 5 | 0) : null }));

export function LinesEditor({ lines, onChange, vat }: { lines: DraftLine[]; onChange: (lines: DraftLine[]) => void; vat: boolean }) {
  const set = (key: number, patch: Partial<DraftLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const sums = totals(toLines(lines, vat).filter((l) => l.quantity > 0));
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-medium text-ink">What it is for</legend>
      <ul className="space-y-3">
        {lines.map((l, i) => {
          const name = lines.length > 1 ? `line ${i + 1}` : "the line";
          return (
            <li key={l.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] gap-2 rounded-md bg-canvas p-2.5">
              <Input aria-label={`Description of ${name}`} className="col-span-3" placeholder="Labour, two hours" maxLength={300} value={l.description} onChange={(e) => set(l.key, { description: e.target.value })} />
              <label className="text-[13px] text-muted">
                Quantity <span className="sr-only">for {name}</span>
                <Input className="mt-1" inputMode="decimal" value={l.quantity} onChange={(e) => set(l.key, { quantity: e.target.value })} />
              </label>
              <label className="text-[13px] text-muted">
                {vat ? "Unit price before VAT (£)" : "Unit price (£)"} <span className="sr-only">for {name}</span>
                <Input className="mt-1" inputMode="decimal" value={l.unitPrice} onChange={(e) => set(l.key, { unitPrice: e.target.value })} />
              </label>
              <IconButton label={`Remove ${name}`} className="self-end" disabled={lines.length === 1} onClick={() => onChange(lines.filter((x) => x.key !== l.key))}>
                <Trash2 className="size-4" strokeWidth={1.75} />
              </IconButton>
              {vat ? (
                <Select aria-label={`VAT for ${name}`} className="col-span-3" value={l.vat} onChange={(e) => set(l.key, { vat: e.target.value })}>
                  <option value="">No VAT on this line</option>
                  {VAT_RATES.map((r) => (
                    <option key={r} value={r}>
                      VAT at {r}%
                    </option>
                  ))}
                </Select>
              ) : null}
            </li>
          );
        })}
      </ul>
      <Button size="sm" variant="ghost" className="mt-1.5 -ml-2" disabled={lines.length >= 50} onClick={() => onChange([...lines, newLine({ vat: lines.at(-1)?.vat })])}>
        <Plus className="size-4" aria-hidden />
        Add a line
      </Button>
      <dl className="mt-2 space-y-1 border-t border-line pt-3 text-sm tabular-nums">
        {vat ? (
          <>
            <Row label="Subtotal" value={sums.net} />
            <Row label="VAT" value={sums.vat} />
          </>
        ) : null}
        <Row label="Total" value={sums.total} strong />
      </dl>
    </fieldset>
  );
}

const Row = ({ label, value, strong }: { label: string; value: number; strong?: boolean }) => (
  <div className={strong ? "flex justify-between font-semibold text-ink" : "flex justify-between"}>
    <dt>{label}</dt>
    <dd>{money(toPounds(value))}</dd>
  </div>
);
