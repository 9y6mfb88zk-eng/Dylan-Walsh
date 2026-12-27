import { daysBetween, formatMonth, formatMonthYear, formatShort, formatWeekday, isoDate, monthKey } from "./format";
import type { Availability, CaseStatus, Contractor, Workspace, DocumentStatus, Invoice, InvoiceStage, MaintenanceCase, Property, PropertyDocument } from "./types";

export const isOpen = (c: MaintenanceCase) => c.status !== "Completed";
export const openCases = (s: Workspace) => s.cases.filter(isOpen);

export const propertyOf = (s: Workspace, id: string) => s.properties.find((p) => p.id === id);
export const contractorOf = (s: Workspace, id?: string) => s.contractors.find((c) => c.id === id);
export const fullAddress = (p?: Property) => (p ? `${p.address}, ${p.city}` : "Unknown property");

const PRIORITY_RANK = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
export const byPriority = (a: MaintenanceCase, b: MaintenanceCase) =>
  PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.reportedAt.localeCompare(a.reportedAt);
export const byNewest = (a: MaintenanceCase, b: MaintenanceCase) => b.reportedAt.localeCompare(a.reportedAt);

/* Money. Spend always means invoices, counted on the day each one was received. */
export const sum = (list: { amount: number }[]) => Math.round(list.reduce((t, i) => t + i.amount, 0) * 100) / 100;

export const invoicesFor = (s: Workspace, caseId: string) => s.invoices.filter((i) => i.caseId === caseId);
export const invoiceStage = (i: Invoice): InvoiceStage => (i.paidAt ? "Paid" : i.approvedAt ? "To pay" : "To approve");
/** What is still to pay, after any part payments. */
export const owed = (i: Invoice) => Math.round((i.amount - i.paidAmount) * 100) / 100;
export const totalOwed = (list: Invoice[]) => Math.round(list.reduce((t, i) => t + owed(i), 0) * 100) / 100;
export const daysOverdue = (i: Invoice, now: string) => (i.paidAt ? 0 : Math.max(0, daysBetween(i.dueAt, now)));

/** The status to show people. Overdue is worked out, so it is never out of date. */
export const invoiceState = (i: Invoice, now: string) => (i.status !== "Rejected" && daysOverdue(i, now) ? "Overdue" : i.status);

/** What a case has cost. Undefined until an invoice arrives. */
export function caseCost(s: Workspace, c: MaintenanceCase) {
  const list = invoicesFor(s, c.id);
  return list.length ? sum(list) : c.noCharge ? 0 : undefined;
}

export type PaymentStage = "Awaiting invoice" | "Invoice to approve" | "Invoice to pay" | "Paid" | "No charge";
export function paymentStage(s: Workspace, c: MaintenanceCase): PaymentStage | undefined {
  const list = invoicesFor(s, c.id);
  if (!list.length) return isOpen(c) ? undefined : c.noCharge ? "No charge" : "Awaiting invoice";
  if (list.some((i) => !i.approvedAt)) return "Invoice to approve";
  return list.some((i) => !i.paidAt) ? "Invoice to pay" : "Paid";
}

/** Approved quotations whose invoice has not arrived. */
export const committed = (s: Workspace) =>
  s.cases.flatMap((item) => {
    const quote = item.quotes.find((q) => q.status === "Approved");
    if (!quote || item.noCharge || invoicesFor(s, item.id).some((i) => i.receivedAt >= quote.receivedAt)) return [];
    return [{ item, quote }];
  });

/** UK tax year: starts 6 April. */
export function taxYearStart(now: string) {
  const [y, m, d] = isoDate(now).split("-").map(Number);
  const start = m > 4 || (m === 4 && d >= 6) ? y : y - 1;
  return `${start}-04-06`;
}

export type Range = "6m" | "12m" | "tax" | "all";

/** Moves a YYYY-MM-DD date by whole months, keeping it inside the target month. */
export function shiftMonths(date: string, months: number) {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/** First and last day of a period, as YYYY-MM-DD. */
export function period(range: Range, now: string) {
  const to = isoDate(now);
  const month = `${to.slice(0, 7)}-01`;
  return { from: range === "all" ? "0000-01-01" : range === "tax" ? taxYearStart(now) : shiftMonths(month, range === "6m" ? -5 : -11), to };
}

/** The matching days one period earlier, so a part-finished month is compared fairly. */
export function periodBefore(range: Range, now: string) {
  if (range === "all") return undefined;
  const { from, to } = period(range, now);
  const back = range === "6m" ? -6 : -12;
  return { from: shiftMonths(from, back), to: shiftMonths(to, back) };
}

export const within = (iso: string, p: { from: string; to: string }) => {
  const day = isoDate(iso);
  return day >= p.from && day <= p.to;
};
export const inRange = (iso: string, range: Range, now: string) => within(iso, period(range, now));

export function lastMonths(count: number, now: string) {
  const [y, m] = isoDate(now).split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const iso = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 15, 12)).toISOString();
    return { key: monthKey(iso), label: formatMonth(iso), full: formatMonthYear(iso) };
  });
}

/** Months from the earliest record up to this one. */
export function allMonths(s: Workspace) {
  const first = monthKey(s.properties.reduce((min, p) => (p.managedSince < min ? p.managedSince : min), s.now));
  const [y, m] = isoDate(s.now).split("-").map(Number);
  const [fy, fm] = first.split("-").map(Number);
  return lastMonths((y - fy) * 12 + (m - fm) + 1, s.now);
}

export function monthsForRange(range: Range, s: Workspace) {
  if (range === "all") return allMonths(s);
  if (range !== "tax") return lastMonths(range === "6m" ? 6 : 12, s.now);
  const start = taxYearStart(s.now).slice(0, 7);
  return lastMonths(13, s.now).filter((m) => m.key >= start);
}

/** Tax years with records, newest first. */
export function taxYears(s: Workspace) {
  const first = isoDate(s.properties.reduce((min, p) => (p.managedSince < min ? p.managedSince : min), s.now));
  const out: { label: string; from: string; to: string; partial?: string }[] = [];
  for (let from = taxYearStart(s.now); ; from = shiftMonths(from, -12)) {
    const year = Number(from.slice(0, 4));
    const current = !out.length;
    const started = from < first;
    out.push({
      label: `${year}/${String(year + 1).slice(2)}`,
      from,
      to: `${year + 1}-04-05`,
      partial: current ? "to date" : started ? `records from ${formatMonthYear(`${first}T12:00:00Z`)}` : undefined,
    });
    if (from <= first || out.length > 9) return out;
  }
}

/**
 * A repair counts as a repeat when the same property had another job in the same category in the 12 months before it.
 * General repairs are left out because they are usually unrelated. Inspections opened from a finding do not count.
 */
export function repeatGroups(s: Workspace) {
  const groups = new Map<string, MaintenanceCase[]>();
  for (const c of [...s.cases].sort((a, b) => a.reportedAt.localeCompare(b.reportedAt))) {
    if (c.category === "General repairs" || c.fromFinding || c.renews) continue;
    const key = `${c.propertyId}|${c.category}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  return [...groups].map(([key, cases]) => ({
    key,
    propertyId: cases[0].propertyId,
    category: cases[0].category,
    cases,
    repeats: cases.filter((c, i) => i > 0 && daysBetween(cases[i - 1].reportedAt, c.reportedAt) <= 365),
  }));
}

export const spendIn = (invoices: Invoice[], key: string) => sum(invoices.filter((i) => monthKey(i.receivedAt) === key));

export function groupSpend(invoices: Invoice[], by: (i: Invoice) => string) {
  const totals = new Map<string, { amount: number; count: number }>();
  for (const i of invoices) {
    const t = totals.get(by(i)) ?? { amount: 0, count: 0 };
    totals.set(by(i), { amount: t.amount + i.amount, count: t.count + 1 });
  }
  return [...totals].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.amount - a.amount);
}

/** Pass every document to spot one that a newer record has replaced. */
export function documentStatus(doc: PropertyDocument, now: string, all: PropertyDocument[] = []): DocumentStatus {
  if (!doc.expiresAt) return "No expiry";
  if (doc.category !== "Warranties" && all.some((d) => d.propertyId === doc.propertyId && d.category === doc.category && (d.expiresAt ?? "") > doc.expiresAt!)) return "Replaced";
  const left = daysBetween(now, doc.expiresAt);
  return left < 0 ? "Expired" : left <= 60 ? "Expiring soon" : "Current";
}

export const jobsFor = (s: Workspace, c: Contractor) => {
  const all = s.cases.filter((k) => k.contractorId === c.id);
  return { active: all.filter(isOpen), completed: all.filter((k) => !isOpen(k)) };
};

/** Booked visits from today on, soonest first. */
export function upcomingVisits(s: Workspace) {
  const today = isoDate(s.now);
  return s.cases
    .flatMap((item) => item.visits.filter((v) => v.state === "Booked" && isoDate(v.date) >= today).map((visit) => ({ item, visit })))
    .sort((a, b) => `${isoDate(a.visit.date)}${a.visit.window}`.localeCompare(`${isoDate(b.visit.date)}${b.visit.window}`));
}

export interface KeyDate {
  id: string;
  label: string;
  date: string;
  source: "Tenancy" | "Document" | "Visit" | "Servicing" | "Added by you";
  href?: string;
}

/** Every date that matters for a property, gathered from its other records. */
export function keyDates(s: Workspace, p: Property): KeyDate[] {
  const out: KeyDate[] = p.dates.map((d) => ({ ...d, source: "Added by you" }));
  if (p.boilerServiceDue) out.push({ id: "boiler", label: "Boiler service due", date: p.boilerServiceDue, source: "Servicing" });
  if (p.tenancyEnd) out.push({ id: "end", label: p.tenantName ? `${p.tenantName} moves out` : "Tenancy ends", date: p.tenancyEnd, source: "Tenancy" });
  else if (p.tenancyStart) {
    let next = isoDate(p.tenancyStart);
    while (next < isoDate(s.now)) next = shiftMonths(next, 12);
    out.push({ id: "anniversary", label: "Tenancy anniversary", date: `${next}T12:00:00.000Z`, source: "Tenancy" });
  }
  for (const d of s.documents) if (d.propertyId === p.id && d.expiresAt && documentStatus(d, s.now, s.documents) !== "Replaced") out.push({ id: d.id, label: `${d.name} expires`, date: d.expiresAt, source: "Document" });
  for (const { item, visit } of upcomingVisits(s)) {
    if (item.propertyId === p.id) out.push({ id: visit.id, label: `Visit: ${item.title}`, date: visit.date, source: "Visit", href: `/app/maintenance/${item.id}` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export const describeAvailability = (a: Availability) => {
  const times = a.anyTime ? "Any weekday" : a.slots.map((x) => `${formatWeekday(x.date)} ${formatShort(x.date)} ${x.part.toLowerCase()}`).join(", ");
  return [times, a.note].filter(Boolean).join(". ");
};

/** Plain-English stages for tenants. */
export const TENANT_STAGES = ["Received", "Being reviewed", "Arranging a visit", "Visit booked", "Work under way", "Fixed"] as const;
export const tenantStage = (status: CaseStatus) =>
  ({ New: 0, "Under review": 1, "Awaiting quotation": 2, Approved: 2, Scheduled: 3, "In progress": 4, Completed: 5 })[status];

/** Repairs finished in the last 30 days that the tenant has not commented on. */
export const awaitingFeedback = (c: MaintenanceCase, now: string) =>
  c.reportedBy === "tenant" && c.status === "Completed" && !c.tenantFeedback && daysBetween(c.completedAt ?? c.reportedAt, now) <= 30;

/** When a tenant-facing stage was reached, from the case history. */
export function tenantStageDates(c: MaintenanceCase) {
  const out: (string | undefined)[] = [c.reportedAt];
  for (const e of c.events) {
    if (!e.change) continue;
    const to = tenantStage(e.change.to);
    if (to < tenantStage(e.change.from)) out.length = to + 1;
    if (to !== tenantStage(e.change.from)) out[to] = e.at;
  }
  return out;
}

export const TENANT_NEXT = [
  "Your landlord will read your report and decide what is needed.",
  "Your landlord is working out who should look at it.",
  "A contractor is being arranged. You will see the visit here once it is booked.",
  "Someone needs to be home to let the contractor in at the time shown.",
  "The contractor has started. You will be told when the repair is finished.",
  "The repair is finished.",
];
