import { allCertificates } from "./certificates";
import { suggestContractor } from "./contractors";
import { daysBetween, formatShort, isoDate, money, plural, relativeDay } from "./format";
import { findings } from "./intelligence";
import { byPriority, contractorOf, daysOverdue, invoiceStage, isOpen, owed, paymentStage, propertyOf } from "./selectors";
import type { Actions } from "./workspace";
import type { Workspace, MaintenanceCase } from "./types";
import { approvedQuote, bookedVisit, pendingQuotes } from "./workflow";

/**
 * Sorts everything in progress into two lists: what needs the landlord, and what is with someone else.
 * Every open case appears in exactly one of them.
 */

export type TaskKind = "Quotation" | "Report" | "Visit" | "Invoice" | "Certificate";

export interface TaskButton {
  label: string;
  /** Does the job straight away. */
  run?: (a: Actions) => unknown;
  /** Opens a form for the case. */
  open?: "visit" | "invoice" | "quote";
  /** Commits money, so it needs a role that can. */
  spend?: boolean;
}

export interface Task {
  id: string;
  kind: TaskKind;
  tone: "danger" | "warn" | "accent";
  title: string;
  place: string;
  detail: string;
  /** A suggestion worked out from the records by fixed rules. */
  hint?: string;
  href: string;
  item?: MaintenanceCase;
  buttons: TaskButton[];
}

export interface Waiting {
  id: string;
  title: string;
  place: string;
  detail: string;
  href: string;
}

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

export function tasks(s: Workspace): { needsYou: Task[]; waiting: Waiting[] } {
  const needsYou: Task[] = [];
  const waiting: Waiting[] = [];
  const place = (id: string) => propertyOf(s, id)?.address ?? "Unknown property";
  const today = isoDate(s.now);

  for (const c of s.cases.filter(isOpen).sort(byPriority)) {
    const base = { place: place(c.propertyId), href: `/app/maintenance/${c.id}`, item: c };
    const tone = c.priority === "Urgent" ? ("danger" as const) : ("warn" as const);
    const add = (t: Omit<Task, "id" | "tone" | "place" | "href" | "item">) => needsYou.push({ id: `case-${c.id}-${t.kind}`, tone, ...base, ...t });
    const wait = (detail: string) => waiting.push({ id: `wait-${c.id}`, title: c.title, place: base.place, href: base.href, detail });
    const contractor = contractorOf(s, c.contractorId);
    const visit = bookedVisit(c);
    const tenant = propertyOf(s, c.propertyId)?.tenantName?.split(" ")[0] ?? "The tenant";

    const quote = pendingQuotes(c).at(-1);
    if (quote) {
      const gap = c.estimate === undefined ? undefined : quote.amount - c.estimate;
      const pattern = findings(s, c.propertyId).find((f) => f.kind === "Repeat problem" && f.category === c.category);
      add({
        kind: "Quotation",
        title: `${money(quote.amount)} quotation for ${lowerFirst(c.title)}`,
        detail: `From ${contractorOf(s, quote.contractorId)?.company ?? "your contractor"}${gap === undefined ? "." : gap ? `, ${money(Math.abs(gap))} ${gap > 0 ? "over" : "under"} your estimate.` : ", matching your estimate."}`,
        hint: pattern ? `${pattern.title} here. Ask about the cause before you approve.` : undefined,
        buttons: [
          { label: `Approve ${money(quote.amount)}`, run: (a) => a.decideQuote(c.id, quote.id, true), spend: true },
          { label: "Decline", run: (a) => a.decideQuote(c.id, quote.id, false), spend: true },
        ],
      });
      continue;
    }

    if (visit) {
      if (visit.needsNewTime) {
        add({ kind: "Visit", title: `${tenant} needs another time for ${lowerFirst(c.title)}`, detail: `The visit is still booked for ${formatShort(visit.date)}, ${visit.window}.`, buttons: [{ label: "Change the visit", open: "visit" }] });
      } else if (isoDate(visit.date) < today) {
        add({
          kind: "Visit", title: `Did the visit for ${lowerFirst(c.title)} go ahead?`, detail: `${contractor?.company ?? "The contractor"} was due ${formatShort(visit.date)}, ${visit.window}.`,
          buttons: [{ label: "Repair is done", run: (a) => a.setStatus(c.id, "Completed") }, { label: "Book another", open: "visit" }],
        });
      } else {
        wait(`${contractor?.company ?? "Contractor"} visits ${lowerFirst(relativeDay(visit.date, s.now))}, ${visit.window}`);
      }
      continue;
    }
    if (c.status === "In progress") {
      wait(`${contractor?.company ?? "Contractor"} is doing the work`);
      continue;
    }
    if (c.proposedTimes?.length) {
      add({ kind: "Visit", title: `${contractor?.company ?? "The contractor"} suggested ${c.proposedTimes.length === 1 ? "a time" : "times"} for ${lowerFirst(c.title)}`, detail: `${formatShort(c.proposedTimes[0].date)}, ${c.proposedTimes[0].window}${c.proposedTimes.length > 1 ? ` and ${c.proposedTimes.length - 1} more` : ""}.`, buttons: [{ label: "Choose a time", open: "visit" }] });
      continue;
    }
    if (contractor && c.assignment === "Asked") {
      wait(`Waiting for ${contractor.company} to accept the job`);
      continue;
    }
    if (c.status === "Approved" || c.status === "Scheduled" || approvedQuote(c)) {
      add({
        kind: "Visit", title: `Book a visit for ${lowerFirst(c.title)}`, detail: `The cost is approved. ${contractor ? `${contractor.company} needs a date.` : "Choose who will go."}`,
        hint: c.availability?.slots.length ? `${tenant} has offered times.` : c.availability?.anyTime ? `${tenant} can do any weekday.` : undefined,
        buttons: [{ label: "Book visit", open: "visit" }],
      });
      continue;
    }
    if (contractor && c.status === "Awaiting quotation") {
      if (["Declined", "Withdrawn"].includes(c.quotes.at(-1)?.status ?? "")) {
        add({ kind: "Quotation", title: `Find another price for ${lowerFirst(c.title)}`, detail: `The last quotation was ${c.quotes.at(-1)!.status.toLowerCase()}.`, buttons: [{ label: "Record quotation", open: "quote" }] });
      } else {
        wait(`Waiting for a price from ${contractor.company}`);
      }
      continue;
    }

    const suggestion = contractor ? { contractor, reason: `${contractor.company} is assigned but has not been asked for a price.` } : suggestContractor(s, c);
    const age = daysBetween(c.reportedAt, s.now);
    add({
      kind: "Report",
      title: contractor ? `Ask for a price on ${lowerFirst(c.title)}` : `Choose someone for ${lowerFirst(c.title)}`,
      detail: `Reported ${age <= 0 ? "today" : age === 1 ? "yesterday" : `${age} days ago`}, ${c.priority.toLowerCase()} priority.`,
      hint: suggestion?.reason,
      buttons: suggestion ? [{ label: `Ask ${suggestion.contractor.company}`, run: (a) => a.requestQuote(c.id, suggestion.contractor.id) }] : [],
    });
  }

  for (const c of s.cases) {
    if (paymentStage(s, c) !== "Awaiting invoice") continue;
    const days = daysBetween(c.completedAt!, s.now);
    const who = contractorOf(s, c.contractorId)?.company ?? "the contractor";
    const base = { place: place(c.propertyId), href: `/app/maintenance/${c.id}` };
    if (days < 14) waiting.push({ id: `wait-${c.id}`, title: c.title, ...base, detail: `Repair finished. Waiting for an invoice from ${who}` });
    else {
      needsYou.push({
        id: `case-${c.id}-Invoice`, kind: "Invoice", tone: "accent", ...base, item: c,
        title: `Chase the invoice for ${lowerFirst(c.title)}`, detail: `${who} finished ${plural(days, "day")} ago.`,
        buttons: [{ label: "Record invoice", open: "invoice" }, { label: "No charge", run: (a) => a.noCharge(c.id), spend: true }],
      });
    }
  }

  for (const i of s.invoices) {
    const stage = invoiceStage(i);
    if (stage === "Paid") continue;
    const late = daysOverdue(i, s.now);
    const left = daysBetween(s.now, i.dueAt);
    const who = contractorOf(s, i.contractorId)?.company ?? "the contractor";
    const base = { place: place(i.propertyId), href: `/app/finance/invoices/${i.id}` };
    if (stage === "To approve") {
      const item = s.cases.find((c) => c.id === i.caseId);
      const agreed = item && approvedQuote(item);
      const gap = agreed ? i.amount - agreed.amount : 0;
      needsYou.push({
        id: `invoice-${i.id}`, kind: "Invoice", tone: late ? "danger" : "warn", ...base,
        title: `${money(i.amount)} invoice to approve`, detail: `${i.description}, from ${who}.`,
        hint: agreed ? (gap ? `${money(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than the quotation you approved.` : "Matches the quotation you approved.") : "There is no approved quotation to compare it with.",
        buttons: [{ label: `Approve ${money(i.amount)}`, run: (a) => a.approveInvoice(i.id), spend: true }],
      });
    } else if (left <= 7) {
      needsYou.push({
        id: `invoice-${i.id}`, kind: "Invoice", tone: late ? "danger" : "warn", ...base,
        title: late ? `${money(owed(i))} invoice is ${plural(late, "day")} overdue` : `${money(owed(i))} invoice is due ${lowerFirst(relativeDay(i.dueAt, s.now))}`,
        detail: `${i.description}, from ${who}. Pay it from your bank, then mark it here.`,
        buttons: [{ label: "Mark as paid", run: (a) => a.payInvoice(i.id), spend: true }],
      });
    } else {
      waiting.push({ id: `wait-${i.id}`, title: `${money(owed(i))} to ${who}`, ...base, detail: `Approved. Due ${formatShort(i.dueAt)}` });
    }
  }

  const certificates = allCertificates(s);
  for (const c of certificates) {
    if (c.renewal || !(c.state === "Expired" || (c.state === "Expiring soon" && c.left! <= 30))) continue;
    const suggestion = c.type.work ? suggestContractor(s, { category: c.type.work, propertyId: c.property.id }) : undefined;
    needsYou.push({
      id: `cert-${c.property.id}-${c.type.kind}`, kind: "Certificate", tone: c.state === "Expired" ? "danger" : "warn",
      title: c.state === "Expired" ? `${c.type.label} record has expired` : `${c.type.label} record expires ${lowerFirst(relativeDay(c.document!.expiresAt!, s.now))}`,
      place: c.property.address, detail: `${c.state === "Expired" ? "Ran out" : "Runs out"} ${formatShort(c.document!.expiresAt!)}.`,
      hint: suggestion?.reason,
      href: `/app/documents?certificate=${c.property.id}`,
      buttons: suggestion ? [{ label: `Ask ${suggestion.contractor.company}`, run: (a) => a.renewCertificate(c.property.id, c.type.kind, suggestion.contractor.id) }] : [],
    });
  }
  const missing = certificates.filter((c) => c.state === "No record");
  if (missing.length) {
    needsYou.push({
      id: "cert-missing", kind: "Certificate", tone: "accent", title: `${plural(missing.length, "record")} not on file`,
      place: [...new Set(missing.map((m) => m.property.address))].join(", "), detail: "Add them, or mark them as not needed.", href: "/app/documents", buttons: [],
    });
  }

  const rank = { danger: 0, warn: 1, accent: 2 };
  return { needsYou: needsYou.sort((a, b) => rank[a.tone] - rank[b.tone]), waiting };
}
