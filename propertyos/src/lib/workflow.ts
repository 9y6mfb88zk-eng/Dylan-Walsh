import { formatShort, isoDate, money } from "./format";
import { CASE_STATUSES, type Availability, type CaseEvent, type CaseStatus, type Contractor, type MaintenanceCase, type Slot, type Visit } from "./types";

/**
 * Rules for moving a case forward. Each function takes a case and returns the next one with its history.
 * The sample data and the app both use these, so a case's status, quotations, visits and history always agree.
 *
 * Repair and payment are separate: a case is "Completed" when the work is done.
 * The invoice is then received, approved and paid as three further steps.
 */

export interface Step {
  at: string;
  by: string;
}

type Item = MaintenanceCase;
const rank = (s: CaseStatus) => CASE_STATUSES.indexOf(s);

const newId = () => crypto.randomUUID();

/** Steps the assigned contractor can see without being told separately. Messages and prices name their contractor. */
const FOR_CONTRACTOR: CaseEvent["kind"][] = ["status", "visit", "assign"];

const log = (c: Item, step: Step, event: Omit<CaseEvent, "id" | "at" | "author">): Item => ({
  ...c,
  events: [...c.events, { id: newId(), at: step.at, author: step.by, contractorId: FOR_CONTRACTOR.includes(event.kind) ? c.contractorId : undefined, ...event }],
});

export const bookedVisit = (c: Item) => c.visits.find((v) => v.state === "Booked");
export const latestVisit = (c: Item) => bookedVisit(c) ?? [...c.visits].reverse().find((v) => v.state === "Attended");
export const approvedQuote = (c: Item) => c.quotes.find((q) => q.status === "Approved");
export const pendingQuotes = (c: Item) => c.quotes.filter((q) => q.status === "Pending");

const setVisit = (c: Item, id: string, patch: Partial<Visit>): Item => ({ ...c, visits: c.visits.map((v) => (v.id === id ? { ...v, ...patch } : v)) });

const STATUS_TEXT: Partial<Record<CaseStatus, string>> = { "In progress": "Work started", Completed: "Repair completed" };

function move(c: Item, step: Step, to: CaseStatus, text?: string): Item {
  if (c.status === to) return c;
  const change = { from: c.status, to };
  return log({ ...c, status: to }, step, { kind: "status", text: text ?? STATUS_TEXT[to] ?? `Moved to ${to}`, change, tenantVisible: true });
}

export function opened(c: Omit<Item, "status" | "events" | "quotes" | "visits" | "completionPhotos">, step: Step): Item {
  return log({ ...c, status: "New", events: [], quotes: [], visits: [], completionPhotos: [] }, step, {
    kind: "report",
    text: c.reportedBy === "tenant" ? "Problem reported by tenant" : "Case created",
    tenantVisible: true,
  });
}

export const review = (c: Item, step: Step) => move(c, step, "Under review");

export function assign(c: Item, step: Step, contractor?: Contractor): Item {
  if (c.contractorId === contractor?.id) return c;
  // Prices still waiting from the previous contractor no longer apply.
  const quotes = c.quotes.map((q) => (q.status === "Pending" && q.contractorId !== contractor?.id ? { ...q, status: "Withdrawn" as const } : q));
  return log({ ...c, quotes, contractorId: contractor?.id, assignment: contractor?.access === "active" ? "Asked" : undefined, proposedTimes: undefined }, step, {
    kind: "assign",
    text: contractor ? `${contractor.company} assigned` : "Contractor removed",
    tenantVisible: Boolean(contractor),
  });
}

export const askForQuote = (c: Item, step: Step) => move(c, step, "Awaiting quotation");

export function receiveQuote(c: Item, step: Step, contractor: Contractor, amount: number, notes?: string): Item {
  let next = c.contractorId ? c : assign(c, step, contractor);
  // A new price from the same contractor replaces their last one.
  next = { ...next, quotes: next.quotes.map((q) => (q.status === "Pending" && q.contractorId === contractor.id ? { ...q, status: "Withdrawn" as const } : q)) };
  if (rank(next.status) < rank("Awaiting quotation")) next = askForQuote(next, step);
  next = { ...next, quotes: [...next.quotes, { id: newId(), contractorId: contractor.id, amount, notes, status: "Pending", receivedAt: step.at }] };
  return log(next, { ...step, by: contractor.company }, { kind: "quote", text: `Quotation received for ${money(amount)}`, tenantVisible: false, contractorId: contractor.id });
}

export function approveQuote(c: Item, step: Step, quoteId: string, contractor?: Contractor): Item {
  const quote = c.quotes.find((q) => q.id === quoteId);
  if (!quote) return c;
  let next: Item = {
    ...c,
    quotes: c.quotes.map((q) => (q.id === quoteId ? { ...q, status: "Approved" } : q.status === "Pending" || q.status === "Approved" ? { ...q, status: "Declined" } : q)),
  };
  next = log(next, step, { kind: "quote", text: `Quotation for ${money(quote.amount)} approved`, tenantVisible: false, contractorId: quote.contractorId });
  if (contractor && contractor.id !== next.contractorId) next = assign(next, step, contractor);
  return rank(next.status) < rank("Approved") ? move(next, step, "Approved") : next;
}

export function declineQuote(c: Item, step: Step, quoteId: string): Item {
  const quote = c.quotes.find((q) => q.id === quoteId);
  if (!quote) return c;
  return log({ ...c, quotes: c.quotes.map((q) => (q.id === quoteId ? { ...q, status: "Declined" } : q)) }, step, {
    kind: "quote",
    text: `Quotation for ${money(quote.amount)} declined`,
    tenantVisible: false,
    contractorId: quote.contractorId,
  });
}

export function bookVisit(c: Item, step: Step, contractor: Contractor, date: string, window: string): Item {
  const current = bookedVisit(c);
  let next = assign(c, step, contractor);
  const when = `${formatShort(date)}, ${window}`;
  if (current) {
    next = setVisit(next, current.id, { date, window, contractorId: contractor.id, tenantConfirmed: false, needsNewTime: false });
    next = { ...next, proposedTimes: undefined };
    return log(next, step, { kind: "visit", text: `Visit moved to ${when}`, tenantVisible: true });
  }
  const followUp = next.visits.some((v) => v.state === "Attended");
  next = { ...next, proposedTimes: undefined, visits: [...next.visits, { id: newId(), date, window, contractorId: contractor.id, state: "Booked" }] };
  next = log(next, step, { kind: "visit", text: `${followUp ? "Follow-up visit" : "Visit"} booked with ${contractor.company} for ${when}`, tenantVisible: true });
  return rank(next.status) < rank("Scheduled") ? move(next, step, "Scheduled") : next;
}

export function askForNewTime(c: Item, step: Step, availability: Availability, text: string): Item {
  const visit = bookedVisit(c);
  const next = visit ? setVisit(c, visit.id, { tenantConfirmed: false, needsNewTime: true }) : c;
  return say({ ...next, availability }, step, text, true);
}

export function confirmVisit(c: Item, step: Step): Item {
  const visit = bookedVisit(c);
  if (!visit || visit.tenantConfirmed) return c;
  return log(setVisit(c, visit.id, { tenantConfirmed: true, needsNewTime: false }), step, { kind: "visit", text: "Visit time confirmed by tenant", tenantVisible: true });
}

/** The contractor has turned up. A visit booked for a later day is moved to the day work began. */
function attend(c: Item, step: Step): Item {
  const visit = bookedVisit(c);
  if (!visit) return c;
  const early = isoDate(visit.date) > isoDate(step.at);
  return setVisit(c, visit.id, { state: "Attended", date: early ? step.at : visit.date });
}

export const start = (c: Item, step: Step) => move(attend(c, step), step, "In progress");

export function complete(c: Item, step: Step): Item {
  if (c.status === "Completed") return c;
  let next = c;
  const visit = bookedVisit(c);
  if (visit && c.status === "In progress" && isoDate(visit.date) > isoDate(step.at)) {
    next = log(setVisit(next, visit.id, { state: "Cancelled" }), step, { kind: "visit", text: "Follow-up visit cancelled, no longer needed", tenantVisible: true });
  } else {
    next = attend(next, step);
  }
  for (const q of pendingQuotes(next)) next = declineQuote(next, step, q.id);
  return move({ ...next, completedAt: step.at }, step, "Completed");
}

/** A status chosen by hand. Keeps quotations and visits in line with the new status. */
export function changeStatus(c: Item, step: Step, to: CaseStatus, contractors: Contractor[] = []): Item {
  if (c.status === to) return c;
  if (to === "Completed") return complete(c, step);
  if (to === "In progress" && c.status !== "Completed") return start(c, step);
  const pending = pendingQuotes(c).at(-1);
  if (to === "Approved" && rank(c.status) < rank("Approved") && pending) {
    return approveQuote(c, step, pending.id, contractors.find((x) => x.id === pending.contractorId));
  }
  let next = c;
  const reopening = c.status === "Completed";
  if (reopening) next = { ...next, completedAt: undefined, noCharge: undefined, tenantFeedback: undefined };
  const visit = bookedVisit(next);
  if (visit && rank(to) < rank("Scheduled")) {
    next = log(setVisit(next, visit.id, { state: "Cancelled" }), step, { kind: "visit", text: `Visit on ${formatShort(visit.date)} cancelled`, tenantVisible: true });
  }
  const approved = approvedQuote(next);
  if (approved && rank(to) < rank("Approved")) {
    next = { ...next, quotes: next.quotes.map((q) => (q.id === approved.id ? { ...q, status: "Pending" } : q)) };
    next = log(next, step, { kind: "quote", text: `Approval of the ${money(approved.amount)} quotation withdrawn`, tenantVisible: false, contractorId: approved.contractorId });
  }
  return move(next, step, to, reopening ? `Case reopened, moved to ${to}` : undefined);
}

export const say = (c: Item, step: Step, text: string, tenantVisible: boolean) => log(c, step, { kind: tenantVisible ? "message" : "note", text, tenantVisible });

/** A message between the landlord and the contractor. The tenant does not see it. */
export const sayToContractor = (c: Item, step: Step, text: string, contractorId: string) => log(c, step, { kind: "message", text, tenantVisible: false, contractorId });

/* What a contractor does from their own portal. */

export function acceptJob(c: Item, step: Step): Item {
  if (c.assignment !== "Asked") return c;
  return log({ ...c, assignment: "Accepted" }, step, { kind: "assign", text: `${step.by} accepted the job`, tenantVisible: false });
}

/** Takes the contractor off the case, so it goes back to the landlord to choose someone else. */
export function turnDownJob(c: Item, step: Step, reason?: string): Item {
  const contractorId = c.contractorId;
  let next = log(c, step, { kind: "assign", text: `${step.by} cannot take the job${reason ? `: ${reason}` : ""}`, tenantVisible: false });
  const visit = bookedVisit(next);
  if (visit) next = log(setVisit(next, visit.id, { state: "Cancelled" }), step, { kind: "visit", text: `Visit on ${formatShort(visit.date)} cancelled`, tenantVisible: true });
  next = { ...next, contractorId: undefined, assignment: undefined, proposedTimes: undefined, quotes: next.quotes.map((q) => (q.contractorId === contractorId && (q.status === "Pending" || q.status === "Approved") ? { ...q, status: "Withdrawn" as const } : q)) };
  return move(next, step, "Under review");
}

export function withdrawQuote(c: Item, step: Step, quoteId: string): Item {
  const quote = c.quotes.find((q) => q.id === quoteId && q.status === "Pending");
  if (!quote) return c;
  return log({ ...c, quotes: c.quotes.map((q) => (q === quote ? { ...q, status: "Withdrawn" as const } : q)) }, step, { kind: "quote", text: `Quotation for ${money(quote.amount)} withdrawn`, tenantVisible: false, contractorId: quote.contractorId });
}

export function proposeTimes(c: Item, step: Step, times: Slot[]): Item {
  const text = `Can come ${times.map((t) => `${formatShort(t.date)}, ${t.window}`).join("; ")}`;
  return log({ ...c, proposedTimes: times }, step, { kind: "visit", text, tenantVisible: false });
}

export function cancelVisit(c: Item, step: Step): Item {
  const visit = bookedVisit(c);
  if (!visit) return c;
  const next = log(setVisit(c, visit.id, { state: "Cancelled" }), step, { kind: "visit", text: `Visit on ${formatShort(visit.date)} cancelled`, tenantVisible: true });
  return next.status === "Scheduled" ? move(next, step, "Approved") : next;
}

/** A change to the details of a case. */
export const amend = (c: Item, step: Step, patch: Partial<Item>, text: string) => log({ ...c, ...patch }, step, { kind: "edit", text, tenantVisible: false });

export const markNoCharge = (c: Item, step: Step) => log({ ...c, noCharge: true }, step, { kind: "invoice", text: "No charge for this repair", tenantVisible: false });

export function feedback(c: Item, step: Step, value: "fixed" | "problem"): Item {
  return log({ ...c, tenantFeedback: value }, step, {
    kind: "feedback",
    text: value === "fixed" ? "Tenant confirmed the problem is fixed" : "Tenant says the problem is not fixed",
    tenantVisible: true,
  });
}

type Billed = { number: string; amount: number; contractorId?: string };
const bill = (c: Item, step: Step, i: Billed, text: string) => log(c, step, { kind: "invoice", text, tenantVisible: false, contractorId: i.contractorId });
export const invoiceReceived = (c: Item, step: Step, i: Billed) => bill(c, step, i, `Invoice ${i.number} received for ${money(i.amount)}`);
export const invoiceApproved = (c: Item, step: Step, i: Billed) => bill(c, step, i, `Invoice ${i.number} approved for payment`);
export const invoiceRejected = (c: Item, step: Step, i: Billed) => bill(c, step, i, `Invoice ${i.number} rejected`);
export const invoicePaid = (c: Item, step: Step, i: Billed) => bill(c, step, i, `Invoice ${i.number} paid`);
export const invoicePartPaid = (c: Item, step: Step, i: Billed, part: number) => bill(c, step, i, `${money(part)} paid towards invoice ${i.number}`);
