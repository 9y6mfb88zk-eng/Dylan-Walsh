import { CERTIFICATES } from "./certificates";
import { parse, save, STORAGE_KEY } from "./persist";
import { buildSeed } from "./seed";
import {
  LANDLORD,
  type Area,
  type Availability,
  type CaseStatus,
  type Category,
  type Contractor,
  type DemoState,
  type DocumentCategory,
  type MaintenanceCase,
  type Notification,
  type Photo,
  type Priority,
  type Property,
  type PropertyDocument,
} from "./types";
import { addDays, money } from "./format";
import * as flow from "./workflow";

/**
 * Local store for the prototype. Every change the UI makes goes through `actions`,
 * so a later phase can replace these functions with API calls one at a time.
 * The rules for moving a case forward live in `workflow.ts`.
 * Changes are kept in this browser (see `persist.ts`) and never sent over the network.
 */

export interface NewCase {
  title: string;
  description: string;
  propertyId: string;
  category: Category;
  area: Area;
  priority: Priority;
  reportedBy: "tenant" | "landlord";
  availability?: Availability;
  photos?: Photo[];
  estimate?: number;
  fromFinding?: string;
  renews?: DocumentCategory;
}

export interface Toast {
  id: number;
  text: string;
  /** The data before and after the change. Undo is offered only while nothing else has changed. */
  before?: DemoState;
  after: DemoState;
}

/** Actions a landlord can take back from the message that confirms them. */
const UNDOABLE = [
  "reset", "removePropertyDate", "toggleFinding", "toggleCertificate", "setStatus", "setPriority", "setCategory", "setEstimate", "assign", "requestQuote", "renewCertificate",
  "decideQuote", "scheduleVisit", "recordInvoice", "noCharge", "approveInvoice", "payInvoice", "removeDocument",
] as const;

export function createDemoStore(now: string) {
  const initial = buildSeed(now);
  let state = initial;
  let startedAt = now;
  let checkpoint: DemoState | undefined;
  let toasts: Toast[] = [];
  let counter = 0;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const set = (patch: Partial<DemoState>) => {
    state = { ...state, ...patch };
    save(state, startedAt);
    emit();
  };
  const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}${++counter}`;
  const stamp = () => new Date().toISOString();
  const me = (): flow.Step => ({ at: stamp(), by: LANDLORD.name });

  const contractor = (id?: string) => state.contractors.find((c) => c.id === id);
  const property = (id: string) => state.properties.find((p) => p.id === id);
  const find = (id: string) => state.cases.find((c) => c.id === id);
  const tenant = (c: MaintenanceCase): flow.Step => ({ at: stamp(), by: property(c.propertyId)?.tenantName ?? "Tenant" });

  const nextCaseId = () => `PM-${Math.max(1000, ...state.cases.map((c) => Number(c.id.slice(3)))) + 1}`;

  /** Runs a workflow step on one case. Returns false when nothing changed. */
  const update = (id: string, step: (c: MaintenanceCase) => MaintenanceCase) => {
    const current = find(id);
    if (!current) return false;
    const next = step(current);
    if (next === current) return false;
    set({ cases: state.cases.map((c) => (c.id === id ? next : c)) });
    return true;
  };

  const notify = (kind: Notification["kind"], title: string, body: string, href: string) =>
    set({ notifications: [{ id: uid("nt"), kind, title, body, href, at: stamp(), read: false }, ...state.notifications] });

  const toast = (text: string) => {
    const id = ++counter;
    const before = checkpoint !== state ? checkpoint : undefined;
    toasts = [...toasts.slice(-2), { id, text, before, after: state }];
    emit();
    setTimeout(() => {
      toasts = toasts.filter((t) => t.id !== id);
      emit();
    }, before ? 7000 : 3600);
  };

  const actions = {
    toast,

    reset() {
      startedAt = stamp();
      set(buildSeed(startedAt));
      toast("Demo data reset");
    },

    /* Properties */
    saveProperty(input: Omit<Property, "id" | "managedSince" | "dates" | "notNeeded">, id?: string) {
      const before = id ? property(id) : undefined;
      const saved: Property = { ...input, id: id ?? uid("prop"), managedSince: before?.managedSince ?? stamp(), dates: before?.dates ?? [], notNeeded: before?.notNeeded };
      set({ properties: before ? state.properties.map((p) => (p.id === id ? saved : p)) : [saved, ...state.properties] });
      toast(before ? "Property updated" : `${input.address} added`);
      return saved.id;
    },
    addPropertyDate(id: string, label: string, date: string) {
      set({ properties: state.properties.map((p) => (p.id === id ? { ...p, dates: [...p.dates, { id: uid("date"), label, date }] } : p)) });
      toast("Date added");
    },
    removePropertyDate(id: string, dateId: string) {
      set({ properties: state.properties.map((p) => (p.id === id ? { ...p, dates: p.dates.filter((d) => d.id !== dateId) } : p)) });
      toast("Date removed");
    },
    toggleCertificate(id: string, kind: DocumentCategory) {
      const off = property(id)?.notNeeded?.includes(kind);
      set({ properties: state.properties.map((p) => (p.id === id ? { ...p, notNeeded: off ? p.notNeeded?.filter((k) => k !== kind) : [...(p.notNeeded ?? []), kind] } : p)) });
      toast(off ? "Marked as needed" : "Marked as not needed");
    },
    toggleFinding(id: string) {
      const done = state.reviewedFindings.includes(id);
      set({ reviewedFindings: done ? state.reviewedFindings.filter((f) => f !== id) : [...state.reviewedFindings, id] });
      toast(done ? "Moved back to review" : "Marked as reviewed");
    },

    saveContractor(input: Omit<Contractor, "id">, id?: string) {
      const saved = { ...input, id: id ?? uid("con") };
      set({ contractors: id ? state.contractors.map((c) => (c.id === id ? saved : c)) : [saved, ...state.contractors] });
      toast(id ? "Contractor updated" : `${input.company} added`);
      return saved.id;
    },

    /* Cases */
    addCase(input: NewCase) {
      const id = nextCaseId();
      const home = property(input.propertyId);
      const author = input.reportedBy === "tenant" ? (home?.tenantName ?? "Tenant") : LANDLORD.name;
      const at = stamp();
      const created = flow.opened({ ...input, id, photos: input.photos ?? [], reportedAt: at }, { at, by: author });
      set({ cases: [...state.cases, created] });
      if (input.reportedBy === "tenant") {
        notify("case", `New report from ${author}`, `${input.title}, ${home?.address ?? ""}`, `/app/maintenance/${id}`);
      } else {
        toast(`${id} created`);
      }
      return id;
    },
    setStatus(id: string, status: CaseStatus) {
      if (update(id, (c) => flow.changeStatus(c, me(), status, state.contractors))) toast(status === "Completed" ? "Repair completed" : `${id} moved to ${status}`);
    },
    setPriority(id: string, priority: Priority) {
      const changed = update(id, (c) => (c.priority === priority ? c : flow.amend(c, me(), { priority }, `Priority changed from ${c.priority} to ${priority}`)));
      if (changed) toast(`Priority set to ${priority}`);
    },
    setCategory(id: string, category: Category) {
      const changed = update(id, (c) => (c.category === category ? c : flow.amend(c, me(), { category }, `Category changed from ${c.category} to ${category}`)));
      if (changed) toast(`Category set to ${category}`);
    },
    setEstimate(id: string, estimate?: number) {
      const text = estimate === undefined ? "Estimate removed" : `Estimate set to ${money(estimate)}`;
      if (update(id, (c) => (c.estimate === estimate ? c : flow.amend(c, me(), { estimate }, text)))) toast("Estimate updated");
    },
    assign(id: string, contractorId?: string) {
      const chosen = contractor(contractorId);
      if (update(id, (c) => flow.assign(c, me(), chosen))) toast(chosen ? `${chosen.company} assigned` : "Contractor removed");
    },
    /** Assigns a contractor and asks them for a price in one step. */
    requestQuote(id: string, contractorId: string) {
      const chosen = contractor(contractorId);
      if (chosen && update(id, (c) => flow.askForQuote(flow.assign(c, me(), chosen), me()))) toast(`Marked as asked: ${chosen.company}`);
    },
    renewCertificate(propertyId: string, kind: DocumentCategory, contractorId: string) {
      const type = CERTIFICATES.find((c) => c.kind === kind);
      const chosen = contractor(contractorId);
      if (!type?.work || !chosen) return;
      const at = stamp();
      const id = nextCaseId();
      const created = flow.opened(
        {
          id, title: `Renew ${type.noun}`, description: `Arrange a new ${type.noun} and add it to Documents when it arrives.`, propertyId, category: type.work,
          area: "Whole home", priority: "High", reportedBy: "landlord", reportedAt: at, photos: [], renews: kind,
        },
        { at, by: LANDLORD.name },
      );
      set({ cases: [...state.cases, flow.askForQuote(flow.assign(created, me(), chosen), me())] });
      toast(`${id} opened with ${chosen.company}`);
    },
    addNote(id: string, text: string, tenantVisible: boolean, author = LANDLORD.name) {
      update(id, (c) => flow.say(c, { at: stamp(), by: author }, text, tenantVisible));
      if (author !== LANDLORD.name) notify("case", `Message from ${author}`, find(id)?.title ?? "", `/app/maintenance/${id}`);
    },
    addQuote(id: string, contractorId: string, amount: number, notes?: string) {
      const from = contractor(contractorId);
      if (from && update(id, (c) => flow.receiveQuote(c, me(), from, amount, notes))) toast("Quotation recorded");
    },
    decideQuote(id: string, quoteId: string, approve: boolean) {
      const quote = find(id)?.quotes.find((q) => q.id === quoteId);
      update(id, (c) => (approve ? flow.approveQuote(c, me(), quoteId, contractor(quote?.contractorId)) : flow.declineQuote(c, me(), quoteId)));
      toast(approve ? "Quotation approved" : "Quotation declined");
    },
    scheduleVisit(id: string, visit: { contractorId: string; date: string; window: string }) {
      const visitor = contractor(visit.contractorId);
      if (visitor && update(id, (c) => flow.bookVisit(c, me(), visitor, visit.date, visit.window))) toast("Visit booked");
    },

    /* Payment: received, then approved, then paid */
    recordInvoice(caseId: string, input: { contractorId: string; amount: number; dueInDays: number }) {
      const item = find(caseId);
      if (!item) return;
      const id = `INV-${Math.max(2000, ...state.invoices.map((i) => Number(i.id.slice(4)))) + 1}`;
      const at = stamp();
      set({
        invoices: [
          ...state.invoices,
          {
            id, caseId, propertyId: item.propertyId, contractorId: input.contractorId, category: item.category,
            description: item.title, amount: input.amount, receivedAt: at, dueAt: addDays(at, input.dueInDays),
          },
        ],
      });
      update(caseId, (c) => flow.invoiceReceived(c, { at, by: contractor(input.contractorId)?.company ?? LANDLORD.name }, { id, amount: input.amount }));
      toast(`${id} recorded, ready to approve`);
    },
    noCharge(caseId: string) {
      if (update(caseId, (c) => flow.markNoCharge(c, me()))) toast("Closed with no charge");
    },
    approveInvoice(id: string) {
      const invoice = state.invoices.find((i) => i.id === id);
      if (!invoice || invoice.approvedAt) return;
      const step = me();
      set({ invoices: state.invoices.map((i) => (i.id === id ? { ...i, approvedAt: step.at } : i)) });
      update(invoice.caseId, (c) => flow.invoiceApproved(c, step, invoice));
      toast(`${id} approved for payment`);
    },
    payInvoice(id: string) {
      const invoice = state.invoices.find((i) => i.id === id);
      if (!invoice?.approvedAt || invoice.paidAt) return;
      const step = me();
      set({ invoices: state.invoices.map((i) => (i.id === id ? { ...i, paidAt: step.at } : i)) });
      update(invoice.caseId, (c) => flow.invoicePaid(c, step, invoice));
      toast(`${id} marked as paid`);
    },

    /* Tenant */
    confirmVisit(id: string) {
      const item = find(id);
      if (!item || !update(id, (c) => flow.confirmVisit(c, tenant(c)))) return;
      notify("visit", `${tenant(item).by} confirmed the visit`, item.title, `/app/maintenance/${id}`);
    },
    offerTimes(id: string, availability: Availability, summary: string) {
      const item = find(id);
      if (!item) return;
      update(id, (c) => flow.askForNewTime(c, tenant(c), availability, `I can't make that time. ${summary}`));
      notify("visit", `${tenant(item).by} asked for another time`, item.title, `/app/maintenance/${id}`);
    },
    sendFeedback(id: string, fixed: boolean, text?: string) {
      const item = find(id);
      if (!item) return;
      update(id, (c) => {
        let next = flow.feedback(c, tenant(c), fixed ? "fixed" : "problem");
        if (text) next = flow.say(next, tenant(c), text, true);
        return fixed ? next : flow.changeStatus(next, tenant(c), "Under review");
      });
      notify("case", fixed ? `${tenant(item).by} confirmed a repair` : `${tenant(item).by} says a repair needs another look`, item.title, `/app/maintenance/${id}`);
    },

    addDocument(input: Omit<PropertyDocument, "id" | "uploadedAt">) {
      set({ documents: [{ ...input, id: uid("doc"), uploadedAt: stamp() }, ...state.documents] });
      toast(`${input.name} added`);
    },
    removeDocument(id: string) {
      set({ documents: state.documents.filter((d) => d.id !== id) });
      toast("Document removed");
    },

    markRead(id: string) {
      set({ notifications: state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) });
    },
    markAllRead() {
      set({ notifications: state.notifications.map((n) => ({ ...n, read: true })) });
    },
  };

  // Remember the data before each of these, so the toast can offer to put it back.
  const table = actions as unknown as Record<string, (...args: unknown[]) => unknown>;
  for (const name of UNDOABLE) {
    const run = table[name];
    table[name] = (...args) => {
      checkpoint = state;
      try {
        return run(...args);
      } finally {
        checkpoint = undefined;
      }
    };
  }

  const undo = (toastId: number) => {
    const target = toasts.find((t) => t.id === toastId);
    if (!target?.before || target.after !== state) return;
    toasts = toasts.filter((t) => t.id !== toastId);
    // Restored exactly, so an earlier change that is still showing can be undone next.
    state = target.before;
    save(state, startedAt);
    toast("Change undone");
  };

  return {
    undo,
    /** Brings back what was saved in this browser. */
    restore(saved: DemoState) {
      state = { ...saved, now: stamp() };
      emit();
    },
    /** Takes on changes made in another window, so a tenant window and a landlord window stay in step. */
    syncFrom(event: StorageEvent) {
      if (event.key !== STORAGE_KEY) return;
      const next = parse(event.newValue);
      if (!next) return;
      const latest = next.notifications[0];
      const isNew = latest && !latest.read && !state.notifications.some((n) => n.id === latest.id);
      state = next;
      emit();
      if (isNew) toast(latest.title);
    },
    /** What the server rendered. React compares against this while the page starts up. */
    getInitial: () => initial,
    getState: () => state,
    getToasts: () => toasts,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    actions,
  };
}

export type DemoStore = ReturnType<typeof createDemoStore>;
export type DemoActions = DemoStore["actions"];
