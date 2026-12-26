import { addDays, daysBetween, formatMonth, formatMonthYear, isoDate, money, monthKey, plural } from "./format";
import {
  CATEGORIES,
  type CaseStatus,
  type Contractor,
  type DemoState,
  type DocumentStatus,
  type Invoice,
  type MaintenanceCase,
  type Property,
  type PropertyDocument,
} from "./types";

export const isOpen = (c: MaintenanceCase) => c.status !== "Completed";
export const openCases = (s: DemoState) => s.cases.filter(isOpen);

export const propertyOf = (s: DemoState, id: string) => s.properties.find((p) => p.id === id);
export const contractorOf = (s: DemoState, id?: string) => s.contractors.find((c) => c.id === id);
export const fullAddress = (p?: Property) => (p ? `${p.address}, ${p.city}` : "Unknown property");

const PRIORITY_RANK = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
export const byPriority = (a: MaintenanceCase, b: MaintenanceCase) =>
  PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.reportedAt.localeCompare(a.reportedAt);
export const byNewest = (a: MaintenanceCase, b: MaintenanceCase) => b.reportedAt.localeCompare(a.reportedAt);

export const invoiceDate = (i: Invoice) => i.issuedAt;
export const sum = (list: { amount: number }[]) => list.reduce((t, i) => t + i.amount, 0);

/** UK tax year: starts 6 April. */
export function taxYearStart(now: string) {
  const [y, m, d] = isoDate(now).split("-").map(Number);
  const start = m > 4 || (m === 4 && d >= 6) ? y : y - 1;
  return `${start}-04-06`;
}

export type Range = "6m" | "12m" | "tax";

export function inRange(iso: string, range: Range, now: string) {
  if (range === "tax") return isoDate(iso) >= taxYearStart(now);
  return lastMonths(range === "6m" ? 6 : 12, now).some((m) => m.key === monthKey(iso));
}

export function lastMonths(count: number, now: string) {
  const [y, m] = isoDate(now).split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const iso = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 15, 12)).toISOString();
    return { key: monthKey(iso), label: formatMonth(iso), full: formatMonthYear(iso) };
  });
}

export function monthsForRange(range: Range, now: string) {
  if (range !== "tax") return lastMonths(range === "6m" ? 6 : 12, now);
  const start = taxYearStart(now).slice(0, 7);
  return lastMonths(12, now).filter((m) => m.key >= start);
}

export const spendIn = (invoices: Invoice[], key: string) => sum(invoices.filter((i) => monthKey(invoiceDate(i)) === key));

export function groupSpend(invoices: Invoice[], by: (i: Invoice) => string) {
  const totals = new Map<string, { amount: number; count: number }>();
  for (const i of invoices) {
    const t = totals.get(by(i)) ?? { amount: 0, count: 0 };
    totals.set(by(i), { amount: t.amount + i.amount, count: t.count + 1 });
  }
  return [...totals].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.amount - a.amount);
}

export function documentStatus(doc: PropertyDocument, now: string): DocumentStatus {
  if (!doc.expiresAt) return "No expiry";
  const left = daysBetween(now, doc.expiresAt);
  return left < 0 ? "Expired" : left <= 60 ? "Expiring soon" : "Current";
}

export const jobsFor = (s: DemoState, c: Contractor) => {
  const all = s.cases.filter((k) => k.contractorId === c.id);
  return { active: all.filter(isOpen), completed: all.filter((k) => !isOpen(k)) };
};

export function upcomingVisits(s: DemoState) {
  const today = isoDate(s.now);
  return s.cases
    .filter((c) => c.visit && isOpen(c) && isoDate(c.visit.date) >= today)
    .sort((a, b) => `${isoDate(a.visit!.date)}${a.visit!.window}`.localeCompare(`${isoDate(b.visit!.date)}${b.visit!.window}`));
}

export interface Insight {
  id: string;
  title: string;
  detail: string;
  action: string;
  href: string;
  tone: "danger" | "warn" | "accent";
}

/** Rule-based suggestions computed from the current data. */
export function insights(s: DemoState): Insight[] {
  const out: Insight[] = [];
  const place = (id: string) => propertyOf(s, id)?.address ?? "a property";

  for (const c of openCases(s)) {
    const pending = c.quotes.filter((q) => q.status === "Pending");
    if (pending.length) {
      out.push({
        id: `quote-${c.id}`,
        tone: c.priority === "Urgent" ? "danger" : "warn",
        title: `${money(pending[0].amount)} quotation needs a decision`,
        detail: `${c.title} at ${place(c.propertyId)} is ${c.priority.toLowerCase()} priority and waiting for your approval.`,
        action: "Review quotation",
        href: `/app/maintenance/${c.id}`,
      });
    }
  }
  for (const c of openCases(s).filter((k) => k.status === "New").sort(byPriority)) {
    const age = daysBetween(c.reportedAt, s.now);
    if (age >= 3 || c.priority === "Urgent" || c.priority === "High") {
      out.push({
        id: `new-${c.id}`,
        tone: c.priority === "Urgent" ? "danger" : "warn",
        title: `${c.title} has not been reviewed`,
        detail: `Reported ${age <= 0 ? "today" : `${plural(age, "day")} ago`} at ${place(c.propertyId)}. ${c.contractorId ? "" : "No contractor is assigned."}`.trim(),
        action: "Open case",
        href: `/app/maintenance/${c.id}`,
      });
    }
  }
  const yearAgo = addDays(s.now, -365);
  for (const p of s.properties) {
    for (const category of CATEGORIES.filter((c) => c !== "General repairs")) {
      const repeat = s.cases.filter((c) => c.propertyId === p.id && c.category === category && c.reportedAt >= yearAgo);
      if (repeat.length >= 4) {
        const spent = repeat.reduce((t, c) => t + (c.finalCost ?? 0), 0);
        out.push({
          id: `repeat-${p.id}-${category}`,
          tone: "accent",
          title: `Repeat ${category.toLowerCase()} faults at ${p.address}`,
          detail: `${repeat.length} cases in 12 months, ${money(spent)} spent so far. It may be worth comparing repair with replacement.`,
          action: "View property",
          href: `/app/properties/${p.id}`,
        });
      }
    }
  }
  for (const d of s.documents) {
    const status = documentStatus(d, s.now);
    const left = d.expiresAt ? daysBetween(s.now, d.expiresAt) : 0;
    if (status === "Expired" || (status === "Expiring soon" && left <= 30)) {
      out.push({
        id: `doc-${d.id}`,
        tone: status === "Expired" ? "danger" : "warn",
        title: status === "Expired" ? `${d.name} has expired` : `${d.name} expires in ${plural(left, "day")}`,
        detail: `${fullAddress(propertyOf(s, d.propertyId))}. Book a renewal and upload the new record.`,
        action: "View documents",
        href: `/app/documents?status=${encodeURIComponent(status)}`,
      });
    }
  }
  const rank = { danger: 0, warn: 1, accent: 2 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}

/** Plain-English stages for tenants. */
export const TENANT_STAGES = ["Received", "Being reviewed", "Arranging a visit", "Visit booked", "Work under way", "Fixed"] as const;
export const tenantStage = (status: CaseStatus) =>
  ({ New: 0, "Under review": 1, "Awaiting quotation": 2, Approved: 2, Scheduled: 3, "In progress": 4, Completed: 5 })[status];
