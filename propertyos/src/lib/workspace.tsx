"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { z } from "zod";
import { ConfirmModal, LinkModal, type Confirmation } from "@/components/ui/confirm";
import type { LandlordActions } from "@/server/actions/landlord";
import { markNotifications } from "@/server/account-actions";
import { landlord, type Result } from "@/server/mutate";
import { can, type Permission } from "@/server/permissions";
import type { Patch } from "@/server/workspace";
import { formatDate, money } from "./format";
import { contractorOf } from "./selectors";
import { useToasts } from "./toasts";
import type { Workspace } from "./types";

/**
 * The landlord app's records. The server loads them, this holds them while the page is open, and every
 * change goes to the server first. What comes back is only the records that changed.
 */

type Name = keyof LandlordActions;
export type Actions = { [K in Name]: (...args: z.input<LandlordActions[K]["args"]>) => Promise<Result | undefined> } & {
  markRead: (id: string) => void;
  markAllRead: () => void;
  /** Adds records that came back from somewhere other than an action, such as a file upload. */
  apply: (patch: Patch) => void;
  toast: (text: string) => void;
};

interface Value {
  state: Workspace;
  actions: Actions;
}
const Context = createContext<Value | null>(null);

const mergeBy = <T,>(list: T[], changed: T[] | undefined, removed: string[], id: (x: T) => string) => {
  if (!changed?.length && !removed.length) return list;
  const next = new Map(changed?.map((x) => [id(x), x]));
  const kept = list.filter((x) => !removed.includes(id(x))).map((x) => {
    const fresh = next.get(id(x));
    next.delete(id(x));
    return fresh ?? x;
  });
  return [...kept, ...next.values()];
};

function merge(s: Workspace, p: Patch): Workspace {
  const gone = new Set(p.removed.properties);
  const keep = <T extends { propertyId: string }>(list: T[]) => (gone.size ? list.filter((x) => !gone.has(x.propertyId)) : list);
  const invoices = keep(mergeBy([...s.invoices, ...s.rejectedInvoices], p.invoices, p.removed.invoices, (i) => i.id));
  const touched = p.invoices || p.removed.invoices.length || gone.size;
  return {
    ...s,
    now: p.now,
    properties: mergeBy(s.properties, p.properties, p.removed.properties, (x) => x.id),
    contractors: mergeBy(s.contractors, p.contractors, p.removed.contractors, (x) => x.id),
    cases: keep(mergeBy(s.cases, p.cases, p.removed.cases, (x) => x.id)),
    documents: keep(mergeBy(s.documents, p.documents, p.removed.documents, (x) => x.id)),
    invoices: touched ? invoices.filter((i) => i.status !== "Rejected") : s.invoices,
    rejectedInvoices: touched ? invoices.filter((i) => i.status === "Rejected") : s.rejectedInvoices,
    reviewedFindings: p.reviewedFindings ?? s.reviewedFindings,
  };
}

/** Decisions that tell somebody else or change what is owed are confirmed first, because they can't be quietly undone. */
const CONFIRM: { [K in Name]?: (s: Workspace, ...args: z.input<LandlordActions[K]["args"]>) => Confirmation | undefined } = {
  decideQuote: (s, id, quoteId, approve) => {
    const item = s.cases.find((c) => c.id === id);
    const quote = item?.quotes.find((q) => q.id === quoteId);
    const who = contractorOf(s, quote?.contractorId);
    if (!item || !quote) return undefined;
    const told = who?.access === "active" ? `${who.company} will be told straight away.` : `Remember to tell ${who?.company ?? "the contractor"}.`;
    return approve
      ? { title: `Approve ${money(quote.amount)}?`, body: `This agrees the price from ${who?.company ?? "the contractor"} for “${item.title}”. ${told}`, button: "Approve quotation" }
      : { title: "Decline this quotation?", body: `${money(quote.amount)} from ${who?.company ?? "the contractor"} for “${item.title}”. ${told}`, button: "Decline quotation", danger: true };
  },
  approveInvoice: (s, id) => {
    const i = s.invoices.find((x) => x.id === id);
    return i && { title: `Approve ${money(i.amount)} for payment?`, body: `Invoice ${i.number} from ${contractorOf(s, i.contractorId)?.company ?? "the contractor"}, due ${formatDate(i.dueAt)}. This does not send any money.`, button: "Approve invoice" };
  },
  payInvoice: (s, id, details) => {
    const i = s.invoices.find((x) => x.id === id);
    return i && !details ? { title: `Mark ${money(i.amount - i.paidAmount)} as paid?`, body: `Do this once you have paid invoice ${i.number} from your own bank. PropertyOS does not send money.`, button: "Mark as paid" } : undefined;
  },
  noCharge: () => ({ title: "Close with no charge?", body: "Use this when nobody will be sending an invoice for the repair.", button: "No charge" }),
  cancelVisit: () => ({ title: "Cancel this visit?", body: "The tenant and the contractor are told if they use PropertyOS.", button: "Cancel the visit", danger: true }),
  removeDocument: (s, id) => ({ title: "Delete this document?", body: `“${s.documents.find((d) => d.id === id)?.name ?? "It"}” will be deleted for good.`, button: "Delete document", danger: true }),
  removePhoto: () => ({ title: "Delete this photo?", body: "It will be deleted for good.", button: "Delete photo", danger: true }),
  removePayment: () => ({ title: "Remove this payment?", body: "Use this to correct a payment recorded by mistake. The amount goes back to being owed.", button: "Remove payment", danger: true }),
  deleteCase: () => ({ title: "Delete this case?", body: "Its photos, messages and history are deleted for good. Mark it as completed instead if you want to keep a record.", button: "Delete case", danger: true }),
  removeContractor: (s, id) => ({ title: `Remove ${contractorOf(s, id)?.company}?`, body: "Past jobs and invoices are kept. They can no longer be given work and lose access to your jobs.", button: "Remove contractor", danger: true }),
  moveOutTenant: () => ({ title: "Has this tenant moved out?", body: "They lose access to the tenant portal for this property. Past reports are kept.", button: "Remove tenant", danger: true }),
  removeSampleData: () => ({ title: "Remove the sample data?", body: "The fictional properties, cases and invoices are deleted, including anything you added to them. Your own records are not affected.", button: "Remove sample data", danger: true }),
};

/** Changes to more than a few records, or to settings that the server loads with the page. */
const RELOAD = new Set<Name>(["addSampleData", "removeSampleData", "saveAccount", "saveRetention", "inviteMember", "revokeInvite", "setMemberRole", "removeMember"]);

/** How often to look for changes made by other people while the page is open. */
const REFRESH_MS = 60_000;

export function WorkspaceProvider({ initial, children }: { initial: Workspace; children: ReactNode }) {
  const router = useRouter();
  const { toast, track } = useToasts();
  const [state, setState] = useState(initial);
  const [seen, setSeen] = useState(initial);
  const [asking, setAsking] = useState<Confirmation & { answer: (yes: boolean) => void }>();
  const [link, setLink] = useState<{ url: string; message: string }>();
  const latest = useRef(state);
  const running = useRef(new Map<string, Promise<Result | undefined>>());

  // The server sent a newer copy. A copy that was read before our last change is out of date, so it is ignored.
  if (initial !== seen) {
    setSeen(initial);
    if (initial.account.id !== state.account.id || initial.now >= state.now) setState(initial);
  }
  useEffect(() => {
    latest.current = state;
  }, [state]);

  useEffect(() => {
    let last = Date.now();
    const check = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 10_000 || document.querySelector("dialog[open]")) return;
      last = Date.now();
      router.refresh();
    };
    const timer = setInterval(check, REFRESH_MS);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [router]);

  const run = useCallback(
    async (name: Name, args: unknown[]): Promise<Result | undefined> => {
      const question = (CONFIRM[name] as ((s: Workspace, ...a: unknown[]) => Confirmation | undefined) | undefined)?.(latest.current, ...args);
      if (question && !(await new Promise<boolean>((answer) => setAsking({ ...question, answer })))) return undefined;
      const key = JSON.stringify([name, args]);
      const already = running.current.get(key);
      if (already) return already;
      const work = track(() => landlord(latest.current.account.id, name, args)).then((result) => {
        running.current.delete(key);
        if (!result) return undefined;
        if (!result.ok) toast(result.message, "problem");
        else {
          if (result.patch) setState((s) => merge(s, result.patch!));
          if (RELOAD.has(name)) router.refresh();
          if (result.link) setLink({ url: result.link, message: result.message ?? "" });
          else if (result.message) toast(result.message);
        }
        return result;
      });
      running.current.set(key, work);
      return work;
    },
    [router, toast, track],
  );

  const actions = useMemo(() => {
    const read = (id?: string) => {
      setState((s) => ({ ...s, notifications: s.notifications.map((n) => (!id || n.id === id ? { ...n, read: true } : n)) }));
      void track(() => markNotifications(id));
    };
    const own = {
      markRead: (id: string) => read(id),
      markAllRead: () => read(),
      apply: (patch: Patch) => setState((s) => merge(s, patch)),
      toast: (text: string) => toast(text),
    };
    const made = new Map<string, unknown>(Object.entries(own));
    // One function per server action, made the first time it is used.
    // eslint-disable-next-line react-hooks/refs -- nothing is read here: the refs are only used once an action is called
    return new Proxy({} as Actions, {
      get(_, name) {
        if (typeof name !== "string") return undefined;
        if (!made.has(name)) made.set(name, (...args: unknown[]) => run(name as Name, args));
        return made.get(name);
      },
    });
  }, [run, toast, track]);

  const value = useMemo(() => ({ state, actions }), [state, actions]);
  return (
    <Context value={value}>
      {children}
      {asking ? (
        <ConfirmModal
          {...asking}
          onAnswer={(yes) => {
            asking.answer(yes);
            setAsking(undefined);
          }}
        />
      ) : null}
      {link ? <LinkModal {...link} onClose={() => setLink(undefined)} /> : null}
    </Context>
  );
}

function useValue() {
  const value = useContext(Context);
  if (!value) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return value;
}

export const useWorkspace = () => useValue().state;
export const useActions = () => useValue().actions;

/** Whether the signed-in person's role allows something. The server checks again when they do it. */
export function useCan(permission: Permission) {
  const { me } = useWorkspace();
  return can(me.role, permission);
}

