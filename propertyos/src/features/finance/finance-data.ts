import { formatMonth } from "@/lib/format";
import { monthsForRange, period, periodBefore, shiftMonths, spendIn, sum, taxYears, within, type Range } from "@/lib/selectors";
import type { Workspace, Invoice } from "@/lib/types";

export const RANGE_LABEL: Record<Range, string> = { "6m": "last 6 months", "12m": "last 12 months", tax: "this tax year", all: "all records" };

/** Invoices in a period, and in the matching period before when records go back far enough. */
export function compareInvoices(s: Workspace, invoices: Invoice[], range: Range) {
  const now = invoices.filter((i) => within(i.receivedAt, period(range, s.now)));
  const window = periodBefore(range, s.now);
  const before = window ? invoices.filter((i) => within(i.receivedAt, window)) : undefined;
  return { now, before, window };
}

/** Chart rows. Months with the same month a year earlier, or quarters when showing every record. */
export function trend(s: Workspace, invoices: Invoice[], range: Range) {
  const months = monthsForRange(range, s);
  if (range !== "all") {
    return months.map((m) => {
      const [y, mm] = shiftMonths(`${m.key}-01`, -12).split("-");
      return { label: m.label, full: m.full, spend: spendIn(invoices, m.key), before: spendIn(invoices, `${y}-${mm}`) };
    });
  }
  const quarters = new Map<string, { label: string; full: string; spend: number }>();
  for (const m of months) {
    const [y, mm] = m.key.split("-").map(Number);
    const q = Math.floor((mm - 1) / 3);
    const key = `${y}-${q}`;
    const name = (i: number) => formatMonth(new Date(Date.UTC(y, i, 15)).toISOString());
    const row = quarters.get(key) ?? { label: `${name(q * 3)} ${String(y).slice(2)}`, full: `${name(q * 3)} to ${name(q * 3 + 2)} ${y}`, spend: 0 };
    row.spend += spendIn(invoices, m.key);
    quarters.set(key, row);
  }
  return [...quarters.values()];
}

export function annual(s: Workspace, invoices: Invoice[]) {
  return taxYears(s).map((y) => {
    const list = invoices.filter((i) => within(i.receivedAt, y));
    return { ...y, count: list.length, spend: sum(list), average: list.length ? sum(list) / list.length : 0 };
  });
}
