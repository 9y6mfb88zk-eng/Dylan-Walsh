import type { InvoiceLine } from "./types";

/**
 * Invoice arithmetic, in whole pence so nothing is lost to rounding.
 * VAT is worked out once per rate on the total of the lines at that rate, and halves round up.
 */
export const toPence = (pounds: number) => Math.round(pounds * 100);
export const toPounds = (pence: number) => pence / 100;

/** VAT rates a VAT-registered supplier can choose. Null, no VAT, is always available. */
export const VAT_RATES = [20, 5, 0] as const;

export const lineNet = (l: Pick<InvoiceLine, "quantity" | "unitPrice">) => Math.round((Math.round(l.quantity * 1000) * toPence(l.unitPrice)) / 1000);

export interface VatLine {
  rate: number;
  net: number;
  vat: number;
}

/** Everything in pence. */
export function totals(lines: InvoiceLine[]) {
  const byRate = new Map<number, number>();
  let net = 0;
  for (const l of lines) {
    const amount = lineNet(l);
    net += amount;
    if (l.vatRate !== null) byRate.set(l.vatRate, (byRate.get(l.vatRate) ?? 0) + amount);
  }
  const breakdown: VatLine[] = [...byRate].sort((a, b) => b[0] - a[0]).map(([rate, amount]) => ({ rate, net: amount, vat: Math.round((amount * rate) / 100) }));
  const vat = breakdown.reduce((t, b) => t + b.vat, 0);
  return { net, vat, total: net + vat, breakdown };
}

/** UK VAT numbers: GB and 9 digits, 12 for branches, or GD/HA for government and health bodies. Checks the format only. */
export const isVatNumber = (v: string) => /^(GB)?(\d{9}|\d{12}|(GD|HA)\d{3})$/i.test(v.replace(/\s/g, ""));
