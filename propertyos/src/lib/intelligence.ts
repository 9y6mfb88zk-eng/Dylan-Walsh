import { addDays, daysBetween, isoDate, money, plural } from "./format";
import {
  byPriority, caseCost, contractorOf, documentStatus, daysOverdue, fullAddress, invoiceStage, isOpen, openCases, period, periodBefore, propertyOf, repeatGroups, sum, within,
} from "./selectors";
import type { Area, Category, DemoState, MaintenanceCase, Property } from "./types";

/**
 * Simulated property intelligence. These are fixed rules over the demo data, not a model.
 * Each finding lists the cases it came from, so the landlord can check it.
 * Findings describe patterns in the records. They never say what is wrong with a building.
 */

export const FINDING_KINDS = ["Repeat problem", "Rising cost", "Recurring visits", "Possible underlying issue", "Worth investigating"] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];

export const CHECK_TEXT: Record<FindingKind, { rule: string; clear: string }> = {
  "Repeat problem": { rule: "Three or more faults of the same type in 12 months", clear: "No type of fault has come back three times in 12 months." },
  "Rising cost": { rule: "Repair spend over the last 6 months against the 6 before", clear: "Repair spend is steady or falling." },
  "Recurring visits": { rule: "The same specialist booked three or more times in 12 months", clear: "No specialist has been back three times in 12 months." },
  "Possible underlying issue": { rule: "Separate faults that could share a cause", clear: "No linked faults found." },
  "Worth investigating": { rule: "A serious open case where a similar repair was done recently", clear: "No serious open case follows a recent repair." },
};

export interface Finding {
  id: string;
  kind: FindingKind;
  propertyId: string;
  strong: boolean;
  title: string;
  detail: string;
  /** What to ask a qualified person. */
  ask: string;
  figures: { label: string; value: string }[];
  caseIds: string[];
  category: Category;
  area: Area;
}

const has = (c: MaintenanceCase, words: RegExp) => words.test(`${c.title} ${c.description}`);
const lower = (c: Category) => c.toLowerCase();

const ASK: Record<Category, string> = {
  Plumbing: "Ask a plumber to inspect the pipework as a whole, and to say whether these faults are connected.",
  Heating: "Ask a Gas Safe registered engineer for a written view on repairing or replacing the boiler before agreeing to more work.",
  Electrical: "Ask a qualified electrician whether these faults are connected and whether an inspection of the wiring is due.",
  Roofing: "Ask a roofer for a full roof and gutter survey with photographs.",
  "Locks and security": "Ask a locksmith to check every external door and window in one visit.",
  "Damp and ventilation": "Ask a qualified surveyor or damp specialist to find where the moisture is coming from.",
  "General repairs": "Ask a surveyor whether these repairs are connected.",
};

function forProperty(s: DemoState, p: Property): Finding[] {
  const out: Finding[] = [];
  const yearAgo = addDays(s.now, -365);
  const cases = s.cases.filter((c) => c.propertyId === p.id && !c.fromFinding && c.reportedAt >= yearAgo).sort((a, b) => a.reportedAt.localeCompare(b.reportedAt));
  const spent = (list: MaintenanceCase[]) => list.reduce((t, c) => t + (caseCost(s, c) ?? 0), 0);
  const add = (kind: FindingKind, key: string, f: Omit<Finding, "id" | "kind" | "propertyId" | "caseIds"> & { cases: MaintenanceCase[] }) => {
    const { cases: list, ...rest } = f;
    out.push({ ...rest, id: `${p.id}-${key}`, kind, propertyId: p.id, caseIds: list.map((c) => c.id).reverse() });
  };

  const byCategory = new Map<Category, MaintenanceCase[]>();
  for (const c of cases) if (c.category !== "General repairs") byCategory.set(c.category, [...(byCategory.get(c.category) ?? []), c]);

  for (const [category, list] of byCategory) {
    if (list.length < 3) continue;
    add("Repeat problem", `repeat-${category}`, {
      strong: list.length >= 4,
      title: `${list.length} ${lower(category)} faults in 12 months`,
      detail: `The latest is "${list.at(-1)!.title.toLowerCase()}". Similar faults keep being reported, so single repairs may not be solving the cause.`,
      ask: ASK[category],
      figures: [{ label: "Faults", value: String(list.length) }, { label: "Invoiced so far", value: money(spent(list)) }],
      cases: list, category, area: list.at(-1)!.area,
    });
  }

  const invoices = s.invoices.filter((i) => i.propertyId === p.id);
  const nowSpend = invoices.filter((i) => within(i.receivedAt, period("6m", s.now)));
  const before = periodBefore("6m", s.now)!;
  const recent = sum(nowSpend);
  const earlier = sum(invoices.filter((i) => within(i.receivedAt, before)));
  if (isoDate(p.managedSince) <= before.from && recent - earlier >= 200 && recent >= earlier * 1.3) {
    const ids = new Set(nowSpend.map((i) => i.caseId));
    const list = s.cases.filter((c) => ids.has(c.id)).sort((a, b) => (caseCost(s, a) ?? 0) - (caseCost(s, b) ?? 0));
    const top = list.at(-1)!;
    add("Rising cost", "spend", {
      strong: recent >= earlier * 2,
      title: `Repair spend is up ${money(recent - earlier)} in 6 months`,
      detail: `${money(recent)} over the last 6 months, against ${money(earlier)} in the same stretch before. The largest cost was "${top.title.toLowerCase()}" at ${money(caseCost(s, top) ?? 0)}.`,
      ask: "Look at which repairs are driving the increase before approving more work.",
      figures: [{ label: "6 months before", value: money(earlier) }, { label: "Last 6 months", value: money(recent) }],
      cases: list, category: top.category, area: top.area,
    });
  }

  for (const contractor of s.contractors.filter((c) => c.trade !== "General maintenance")) {
    const list = cases.filter((c) => c.visits.some((v) => v.contractorId === contractor.id && v.state !== "Cancelled"));
    const visits = list.flatMap((c) => c.visits.filter((v) => v.contractorId === contractor.id && v.state !== "Cancelled"));
    if (visits.length < 3) continue;
    const booked = visits.filter((v) => v.state === "Booked").length;
    add("Recurring visits", `visits-${contractor.id}`, {
      strong: visits.length >= 4,
      title: `${contractor.company}: ${plural(visits.length, "visit")} in 12 months`,
      detail: `${booked ? `${plural(visits.length - booked, "visit")} made and ${booked} booked. ` : ""}Repeat trips by one ${contractor.trade.toLowerCase()} can mean faults are being treated one at a time.`,
      ask: `Ask ${contractor.company} what they have seen across all of these visits, and what they would do next.`,
      figures: [{ label: "Visits", value: String(visits.length) }, { label: "Invoiced so far", value: money(spent(list)) }],
      cases: list, category: list.at(-1)!.category, area: list.at(-1)!.area,
    });
  }

  const damp = cases.filter((c) => has(c, /damp|mould|condensation/i));
  const water = cases.filter((c) => !damp.includes(c) && (c.category === "Plumbing" || c.category === "Roofing") && has(c, /leak|weep|seal|gutter|slate|tile/i));
  if (damp.length && water.length) {
    const list = cases.filter((c) => damp.includes(c) || water.includes(c));
    add("Possible underlying issue", "moisture", {
      strong: list.length >= 4,
      title: "Damp and water faults may be connected",
      detail: `${plural(damp.length, "damp report")} and ${plural(water.length, "leak or drainage fault")} in 12 months. Water escaping out of sight is one possible link. Other causes are just as possible until someone looks.`,
      ask: ASK["Damp and ventilation"],
      figures: [{ label: "Linked cases", value: String(list.length) }, { label: "Invoiced so far", value: money(spent(list)) }],
      cases: list, category: "Damp and ventilation", area: damp[0].area,
    });
  }
  const drains = cases.filter((c) => c.category === "Plumbing" && /block|slow|drain/i.test(c.title));
  if (new Set(drains.map((c) => c.area)).size > 1) {
    add("Possible underlying issue", "drainage", {
      strong: drains.length >= 3,
      title: "Slow drainage in more than one room",
      detail: `Drainage problems were reported in ${[...new Set(drains.map((c) => (c.area === "Whole home" ? "the whole home" : `the ${c.area.toLowerCase()}`)))].join(" and ")}. A shared waste pipe is one possible link.`,
      ask: "Ask a plumber whether a camera survey of the shared waste pipe is worthwhile.",
      figures: [{ label: "Linked cases", value: String(drains.length) }, { label: "Invoiced so far", value: money(spent(drains)) }],
      cases: drains, category: "Plumbing", area: drains.at(-1)!.area,
    });
  }
  for (const [category, list] of byCategory) {
    const priced = list.filter((c) => (caseCost(s, c) ?? 0) > 0);
    const costs = priced.map((c) => caseCost(s, c)!);
    if (priced.length < 3 || !costs.every((v, i) => i === 0 || v > costs[i - 1])) continue;
    add("Possible underlying issue", `climbing-${category}`, {
      strong: true,
      title: `Each ${lower(category)} repair has cost more than the last`,
      detail: `${costs.map(money).join(", then ")}. A fault that returns at a higher price each time may be a sign of wear that a further repair will not fix.`,
      ask: ASK[category],
      figures: [{ label: "First repair", value: money(costs[0]) }, { label: "Latest repair", value: money(costs.at(-1)!) }],
      cases: priced, category, area: priced.at(-1)!.area,
    });
  }

  for (const c of cases.filter((x) => isOpen(x) && (x.priority === "Urgent" || x.priority === "High")).sort(byPriority)) {
    const earlierJobs = cases.filter((x) => !isOpen(x) && x.category === c.category && c.category !== "General repairs" && daysBetween(x.completedAt ?? x.reportedAt, c.reportedAt) <= 183);
    if (!earlierJobs.length) continue;
    const pending = c.quotes.find((q) => q.status === "Pending");
    add("Worth investigating", `check-${c.id}`, {
      strong: c.priority === "Urgent",
      title: `${c.title} follows ${plural(earlierJobs.length, "recent repair")}`,
      detail: `${plural(earlierJobs.length, `${lower(c.category)} job was`, `${lower(c.category)} jobs were`)} finished in the 6 months before this report.${pending ? ` A ${money(pending.amount)} quotation is waiting for your decision.` : ""}`,
      ask: ASK[c.category],
      figures: [{ label: "Earlier jobs", value: String(earlierJobs.length) }, { label: "Spent on them", value: money(spent(earlierJobs)) }],
      cases: [...earlierJobs, c], category: c.category, area: c.area,
    });
  }
  return out.sort((a, b) => FINDING_KINDS.indexOf(a.kind) - FINDING_KINDS.indexOf(b.kind));
}

export function findings(s: DemoState, propertyId?: string): Finding[] {
  return s.properties.filter((p) => !propertyId || p.id === propertyId).flatMap((p) => forProperty(s, p));
}

export const isReviewed = (s: DemoState, f: Finding) => s.reviewedFindings.includes(f.id);
export const inspectionFor = (s: DemoState, f: Finding) => s.cases.find((c) => c.fromFinding === f.id);

export interface Insight {
  id: string;
  title: string;
  detail: string;
  action: string;
  href: string;
  tone: "danger" | "warn" | "accent";
}

/** Suggested next actions across the portfolio, computed from the current data. */
export function insights(s: DemoState): Insight[] {
  const out: Insight[] = [];
  const place = (id: string) => propertyOf(s, id)?.address ?? "a property";

  for (const c of openCases(s)) {
    const pending = c.quotes.find((q) => q.status === "Pending");
    if (!pending) continue;
    out.push({
      id: `quote-${c.id}`,
      tone: c.priority === "Urgent" ? "danger" : "warn",
      title: `${money(pending.amount)} quotation needs a decision`,
      detail: `${c.title} at ${place(c.propertyId)} is ${c.priority.toLowerCase()} priority and waiting for your approval.`,
      action: "Review quotation",
      href: `/app/maintenance/${c.id}`,
    });
  }
  for (const c of openCases(s).filter((k) => k.status === "New").sort(byPriority)) {
    const age = daysBetween(c.reportedAt, s.now);
    if (age < 3 && c.priority !== "Urgent" && c.priority !== "High") continue;
    out.push({
      id: `new-${c.id}`,
      tone: c.priority === "Urgent" ? "danger" : "warn",
      title: `${c.title} has not been reviewed`,
      detail: `Reported ${age <= 0 ? "today" : `${plural(age, "day")} ago`} at ${place(c.propertyId)}. ${c.contractorId ? "" : "No contractor is assigned."}`.trim(),
      action: "Open case",
      href: `/app/maintenance/${c.id}`,
    });
  }
  for (const p of s.properties) {
    const list = findings(s, p.id).filter((f) => f.strong && !isReviewed(s, f) && !inspectionFor(s, f));
    if (!list.length) continue;
    out.push({
      id: `pattern-${p.id}`,
      tone: "accent",
      title: `${plural(list.length, "pattern")} to look at in ${p.address}`,
      detail: `${list[0].title}. ${contractorNote(s, list[0])}`.trim(),
      action: "View property intelligence",
      href: `/app/properties/${p.id}?tab=intelligence`,
    });
  }
  for (const i of s.invoices) {
    const stage = invoiceStage(i);
    const late = daysOverdue(i, s.now);
    if (stage === "Paid" || (stage === "To pay" && !late)) continue;
    out.push({
      id: `invoice-${i.id}`,
      tone: late ? "danger" : "warn",
      title: late ? `${money(i.amount)} invoice is ${plural(late, "day")} overdue` : `${money(i.amount)} invoice needs approval`,
      detail: `${i.description} at ${place(i.propertyId)}, from ${contractorOf(s, i.contractorId)?.company ?? "the contractor"}.`,
      action: "Open case",
      href: `/app/maintenance/${i.caseId}`,
    });
  }
  for (const d of s.documents) {
    const status = documentStatus(d, s.now);
    const left = d.expiresAt ? daysBetween(s.now, d.expiresAt) : 0;
    if (status !== "Expired" && !(status === "Expiring soon" && left <= 30)) continue;
    out.push({
      id: `doc-${d.id}`,
      tone: status === "Expired" ? "danger" : "warn",
      title: status === "Expired" ? `${d.name} has expired` : `${d.name} expires in ${plural(left, "day")}`,
      detail: `${fullAddress(propertyOf(s, d.propertyId))}. Book a renewal and upload the new record.`,
      action: "View documents",
      href: `/app/documents?status=${encodeURIComponent(status)}`,
    });
  }
  const rank = { danger: 0, warn: 1, accent: 2 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}

const contractorNote = (s: DemoState, f: Finding) => {
  const spent = f.caseIds.reduce((t, id) => t + sum(s.invoices.filter((i) => i.caseId === id)), 0);
  return spent ? `${money(spent)} invoiced so far.` : "";
};

/** Repeat repairs with spending, for the finance page. */
export function repeatSpend(s: DemoState, inScope: (receivedAt: string) => boolean) {
  return repeatGroups(s)
    .map((g) => {
      const ids = new Set(g.repeats.map((c) => c.id));
      const invoices = s.invoices.filter((i) => ids.has(i.caseId) && inScope(i.receivedAt));
      return { ...g, invoices, amount: sum(invoices) };
    })
    .filter((g) => g.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}
