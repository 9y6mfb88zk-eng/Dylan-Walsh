import "server-only";
import type { MemberRole, NotificationKind } from "@/lib/types";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { audit } from "./audit";
import type { Tx } from "./db";
import { queueEmail } from "./email";
import { businesses, contractors, memberships, notifications, tenants, user } from "./schema";

/** One change to one account's records, made by one person inside one transaction. */
export interface Ctx {
  tx: Tx;
  orgId: string;
  user: { id: string; name: string };
  /** Set when a landlord team member is acting. */
  role?: MemberRole;
  /** The name shown in the case history: a person, or a contractor's company. */
  by: string;
  now: string;
  /** What changed, so only that is sent back to the browser. */
  touched: { cases: Set<string>; properties: Set<string>; contractors: Set<string>; invoices: Set<string>; documents: Set<string>; findings: boolean };
  removed: Record<"properties" | "contractors" | "cases" | "invoices" | "documents", string[]>;
  /** Queued emails to send once the change is saved. */
  emails: string[];
  /** Stored files to delete once the change is saved. */
  orphans: string[];
}

export const newCtx = (tx: Tx, orgId: string, who: { id: string; name: string }, by = who.name): Ctx => ({
  tx, orgId, user: { id: who.id, name: who.name }, by, now: new Date().toISOString(),
  touched: { cases: new Set(), properties: new Set(), contractors: new Set(), invoices: new Set(), documents: new Set(), findings: false },
  removed: { properties: [], contractors: [], cases: [], invoices: [], documents: [] },
  emails: [], orphans: [],
});

export const log = (c: Ctx, action: string, entity?: string, detail?: string) => audit(c.tx, { orgId: c.orgId, userId: c.user.id, actor: c.user.name, action, entity, detail });

export interface Notice {
  kind: NotificationKind;
  title: string;
  body: string;
  /** The page for this in the reader's own part of the app. */
  href: string;
  /** Used in place of the title and body in the email, when more explanation helps. */
  lines?: string[];
  button?: string;
}

type Person = { id: string; name: string; email: string; muted: string[]; suspendedAt: string | null };
const person = { id: user.id, name: user.name, email: user.email, muted: user.mutedEmails, suspendedAt: user.suspendedAt };

async function tell(c: Ctx, people: Person[], n: Notice) {
  const seen = new Set([c.user.id]);
  for (const p of people) {
    if (seen.has(p.id) || p.suspendedAt) continue;
    seen.add(p.id);
    await c.tx.insert(notifications).values({ orgId: c.orgId, userId: p.id, kind: n.kind, title: n.title, body: n.body, href: n.href, at: c.now });
    if (p.muted.includes(n.kind)) continue;
    c.emails.push(await queueEmail(c.tx, c.orgId, p.email, {
      template: `notice-${n.kind}`, subject: n.title, heading: n.title, lines: n.lines ?? [n.body],
      button: { label: n.button ?? "Open in PropertyOS", href: n.href }, note: "You can choose which emails you get in your account settings.",
    }));
  }
  return seen.size - 1;
}

/** Tells everyone on the landlord's team who handles repairs. */
export async function tellTeam(c: Ctx, n: Notice) {
  return tell(c, await c.tx.select(person).from(memberships).innerJoin(user, eq(user.id, memberships.userId)).where(and(eq(memberships.orgId, c.orgId), inArray(memberships.role, ["owner", "manager", "coordinator"]))), n);
}

/** Tells the tenants living at a property who use the portal. Returns how many were told. */
export async function tellTenants(c: Ctx, propertyId: string, n: Notice) {
  return tell(c, await c.tx.select(person).from(tenants).innerJoin(user, eq(user.id, tenants.userId)).where(and(eq(tenants.orgId, c.orgId), eq(tenants.propertyId, propertyId), isNull(tenants.movedOutAt))), n);
}

/** Tells a contractor if they use the portal. Returns 0 when they have no account, so the landlord can be asked to contact them. */
export async function tellContractor(c: Ctx, contractorId: string | undefined, n: Notice) {
  if (!contractorId) return 0;
  return tell(c, await c.tx.select(person).from(contractors).innerJoin(businesses, eq(businesses.id, contractors.businessId)).innerJoin(user, eq(user.id, businesses.ownerId)).where(and(eq(contractors.orgId, c.orgId), eq(contractors.id, contractorId))), n);
}
