import { buildSeed } from "./seed";
import {
  LANDLORD,
  type CaseEvent,
  type CaseStatus,
  type Category,
  type Contractor,
  type DemoState,
  type MaintenanceCase,
  type Notification,
  type Photo,
  type Priority,
  type Property,
  type PropertyDocument,
  type Visit,
} from "./types";
import { formatShort, money } from "./format";

/**
 * In-memory store for the prototype. Every change the UI makes goes through `actions`,
 * so a later phase can replace these functions with API calls one at a time.
 * Nothing is written to disk or sent over the network. Refreshing the page resets it.
 */

export interface NewCase {
  title: string;
  description: string;
  propertyId: string;
  category: Category;
  priority: Priority;
  reportedBy: "tenant" | "landlord";
  access?: string;
  photos?: Photo[];
  estimate?: number;
}

export interface Toast {
  id: number;
  text: string;
}

export function createDemoStore(now: string) {
  let state = buildSeed(now);
  let toasts: Toast[] = [];
  let counter = 0;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const set = (patch: Partial<DemoState>) => {
    state = { ...state, ...patch };
    emit();
  };
  const uid = (prefix: string) => `${prefix}-${++counter}`;
  const stamp = () => new Date().toISOString();

  const contractor = (id?: string) => state.contractors.find((c) => c.id === id);
  const property = (id: string) => state.properties.find((p) => p.id === id);
  const find = (id: string) => state.cases.find((c) => c.id === id);

  const log = (kind: CaseEvent["kind"], text: string, author = LANDLORD.name, tenantVisible = false): CaseEvent => ({
    id: uid("ev"),
    at: stamp(),
    kind,
    text,
    author,
    tenantVisible,
  });

  const patchCase = (id: string, patch: Partial<MaintenanceCase>, ...events: CaseEvent[]) =>
    set({
      cases: state.cases.map((c) => (c.id === id ? { ...c, ...patch, events: [...c.events, ...events] } : c)),
    });

  const notify = (kind: Notification["kind"], title: string, body: string, href: string) =>
    set({ notifications: [{ id: uid("nt"), kind, title, body, href, at: stamp(), read: false }, ...state.notifications] });

  const toast = (text: string) => {
    const id = ++counter;
    toasts = [...toasts.slice(-2), { id, text }];
    emit();
    setTimeout(() => {
      toasts = toasts.filter((t) => t.id !== id);
      emit();
    }, 3600);
  };

  const actions = {
    toast,

    reset() {
      state = buildSeed(stamp());
      emit();
      toast("Demo data reset");
    },

    saveProperty(input: Omit<Property, "id">, id?: string) {
      const saved = { ...input, id: id ?? uid("prop") };
      set({ properties: id ? state.properties.map((p) => (p.id === id ? saved : p)) : [saved, ...state.properties] });
      toast(id ? "Property updated" : `${input.address} added`);
      return saved.id;
    },

    saveContractor(input: Omit<Contractor, "id">, id?: string) {
      const saved = { ...input, id: id ?? uid("con") };
      set({ contractors: id ? state.contractors.map((c) => (c.id === id ? saved : c)) : [saved, ...state.contractors] });
      toast(id ? "Contractor updated" : `${input.company} added`);
      return saved.id;
    },

    addCase(input: NewCase) {
      const next = Math.max(1000, ...state.cases.map((c) => Number(c.id.slice(3)))) + 1;
      const id = `PM-${next}`;
      const home = property(input.propertyId);
      const author = input.reportedBy === "tenant" ? (home?.tenantName ?? "Tenant") : LANDLORD.name;
      const created: MaintenanceCase = {
        ...input,
        id,
        photos: input.photos ?? [],
        status: "New",
        reportedAt: stamp(),
        quotes: [],
        events: [log("report", input.reportedBy === "tenant" ? "Issue reported" : "Case created", author, true)],
      };
      set({ cases: [...state.cases, created] });
      if (input.reportedBy === "tenant") {
        notify("case", `New report from ${author}`, `${input.title}, ${home?.address ?? ""}`, `/app/maintenance/${id}`);
      } else {
        toast(`${id} created`);
      }
      return id;
    },

    setStatus(id: string, status: CaseStatus) {
      const current = find(id);
      if (!current || current.status === status) return;
      patchCase(
        id,
        { status, completedAt: status === "Completed" ? stamp() : undefined },
        log("status", status === "Completed" ? "Work completed" : status === "In progress" ? "Work started" : `Moved to ${status}`, LANDLORD.name, true),
      );
      toast(`${id} moved to ${status}`);
    },

    setPriority(id: string, priority: Priority) {
      if (find(id)?.priority === priority) return;
      patchCase(id, { priority }, log("status", `Priority changed to ${priority}`));
      toast(`Priority set to ${priority}`);
    },

    setCategory(id: string, category: Category) {
      if (find(id)?.category === category) return;
      patchCase(id, { category }, log("status", `Category changed to ${category}`));
      toast(`Category set to ${category}`);
    },

    setEstimate(id: string, estimate?: number) {
      if (find(id)?.estimate === estimate) return;
      patchCase(id, { estimate });
      toast("Estimate updated");
    },

    assign(id: string, contractorId?: string) {
      const current = find(id);
      if (!current || current.contractorId === contractorId) return;
      const company = contractor(contractorId)?.company;
      patchCase(id, { contractorId }, log("assign", company ? `${company} assigned` : "Contractor removed", LANDLORD.name, Boolean(company)));
      toast(company ? `${company} assigned` : "Contractor removed");
    },

    addNote(id: string, text: string, tenantVisible: boolean, author = LANDLORD.name) {
      patchCase(id, {}, log(tenantVisible ? "message" : "note", text, author, tenantVisible));
      if (author !== LANDLORD.name) {
        notify("case", `Message from ${author}`, find(id)?.title ?? "", `/app/maintenance/${id}`);
      }
    },

    addQuote(id: string, contractorId: string, amount: number, notes?: string) {
      const current = find(id);
      if (!current) return;
      const early = current.status === "New" || current.status === "Under review";
      patchCase(
        id,
        {
          contractorId: current.contractorId ?? contractorId,
          status: early ? "Awaiting quotation" : current.status,
          quotes: [...current.quotes, { id: uid("qt"), contractorId, amount, notes, status: "Pending", receivedAt: stamp() }],
        },
        log("quote", `Quotation received for ${money(amount)}`, contractor(contractorId)?.company),
      );
      toast("Quotation recorded");
    },

    decideQuote(id: string, quoteId: string, approve: boolean) {
      const current = find(id);
      const quote = current?.quotes.find((q) => q.id === quoteId);
      if (!current || !quote) return;
      const beforeApproval = ["New", "Under review", "Awaiting quotation"].includes(current.status);
      patchCase(
        id,
        {
          quotes: current.quotes.map((q) =>
            q.id === quoteId
              ? { ...q, status: approve ? "Approved" : "Declined" }
              : approve && q.status !== "Declined" ? { ...q, status: "Declined" } : q,
          ),
          contractorId: approve ? quote.contractorId : current.contractorId,
          status: approve && beforeApproval ? "Approved" : current.status,
        },
        log("quote", `Quotation for ${money(quote.amount)} ${approve ? "approved" : "declined"}`),
      );
      toast(approve ? "Quotation approved" : "Quotation declined");
    },

    scheduleVisit(id: string, visit: Visit) {
      const current = find(id);
      if (!current) return;
      const company = contractor(visit.contractorId)?.company ?? "contractor";
      const started = ["In progress", "Completed"].includes(current.status);
      patchCase(
        id,
        { visit, contractorId: visit.contractorId, status: started ? current.status : "Scheduled" },
        log("visit", `Visit booked with ${company} for ${formatShort(visit.date)}, ${visit.window}`, LANDLORD.name, true),
      );
      toast("Visit booked");
    },

    completeCase(id: string, cost: number) {
      const current = find(id);
      if (!current) return;
      const at = stamp();
      patchCase(
        id,
        { status: "Completed", completedAt: current.completedAt ?? at, finalCost: cost },
        ...(current.status === "Completed" ? [] : [log("status", "Work completed", LANDLORD.name, true)]),
        log("cost", `Final cost recorded: ${money(cost)}`),
      );
      if (cost > 0) {
        const next = Math.max(2300, ...state.invoices.map((i) => Number(i.id.slice(4)))) + 1;
        const due = new Date(Date.now() + 30 * 86_400_000).toISOString();
        set({
          invoices: [
            ...state.invoices,
            {
              id: `INV-${next}`, caseId: id, propertyId: current.propertyId, contractorId: current.contractorId,
              category: current.category, description: current.title, amount: cost, issuedAt: at, dueAt: due,
            },
          ],
        });
      }
      toast(cost > 0 ? "Case completed and invoice added to Finance" : "Case completed");
    },

    payInvoice(id: string) {
      set({ invoices: state.invoices.map((i) => (i.id === id ? { ...i, paidAt: stamp() } : i)) });
      toast(`${id} marked as paid`);
    },

    addDocument(input: Omit<PropertyDocument, "id" | "uploadedAt">) {
      set({ documents: [{ ...input, id: uid("doc"), uploadedAt: stamp() }, ...state.documents] });
      toast(`${input.name} added`);
    },

    removeDocument(id: string) {
      const target = state.documents.find((d) => d.id === id);
      if (target?.url) URL.revokeObjectURL(target.url);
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

  return {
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
