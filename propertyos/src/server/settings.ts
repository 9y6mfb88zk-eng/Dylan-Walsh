import "server-only";
import { and, asc, count, desc, eq, gt, isNull, sql, sum } from "drizzle-orm";
import { PLANS, TRIAL_PLAN } from "@/config/plans";
import type { MemberRole } from "@/lib/types";
import { priceIds } from "./billing";
import { db, scoped } from "./db";
import { billingReady } from "./env";
import { lockReason, subscriptionOf } from "./plan";
import { auditLog, billingInvoices, files, invitations, memberships, organisations, properties, user } from "./schema";
import { toPounds } from "@/lib/invoice-math";

/** Everything the landlord settings pages show. Parts that only an owner may see are left out for everyone else. */
export async function loadSettings(orgId: string, role: MemberRole) {
  const owner = role === "owner";
  const people = await db.select({ id: user.id, name: user.name, email: user.email, role: memberships.role, twoFactor: user.twoFactorEnabled }).from(memberships).innerJoin(user, eq(user.id, memberships.userId)).where(eq(memberships.orgId, orgId)).orderBy(asc(memberships.createdAt));
  return scoped(orgId, async (tx) => {
    const [org] = await tx.select().from(organisations).where(eq(organisations.id, orgId));
    const sub = await subscriptionOf(tx, orgId);
    const [{ used }] = await tx.select({ used: count() }).from(properties).where(and(eq(properties.orgId, orgId), eq(properties.sample, false)));
    const [{ bytes }] = await tx.select({ bytes: sum(files.size) }).from(files).where(eq(files.orgId, orgId));
    const pending = owner ? await tx.select({ id: invitations.id, email: invitations.email, role: invitations.role, expiresAt: invitations.expiresAt }).from(invitations).where(and(eq(invitations.orgId, orgId), eq(invitations.type, "team"), isNull(invitations.acceptedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, sql`now()`))) : [];
    const history = owner ? await tx.select().from(billingInvoices).where(eq(billingInvoices.orgId, orgId)).orderBy(desc(billingInvoices.createdAt)).limit(36) : [];
    const log = owner ? await tx.select().from(auditLog).where(eq(auditLog.orgId, orgId)).orderBy(desc(auditLog.at)).limit(60) : [];
    return {
      org: { id: org.id, name: org.name, billingName: org.billingName ?? "", address: org.address ?? "", email: org.email ?? "", phone: org.phone ?? "", vatNumber: org.vatNumber ?? "", keepFormerTenants: org.keepFormerTenants, keepCasePhotos: org.keepCasePhotos },
      people: people.map((p) => ({ ...p, twoFactor: Boolean(p.twoFactor) })),
      pending: pending.map((p) => ({ ...p, role: p.role ?? ("viewer" as const), expiresAt: new Date(p.expiresAt).toISOString() })),
      billing: {
        ready: billingReady(),
        testMode: billingReady() && process.env.STRIPE_SECRET_KEY!.includes("_test_"),
        plan: sub?.plan ?? TRIAL_PLAN, status: sub?.status ?? "trialing", interval: sub?.interval ?? undefined,
        trialEndsAt: sub?.trialEndsAt ? new Date(sub.trialEndsAt).toISOString() : undefined,
        renewsAt: sub?.currentPeriodEnd ? new Date(sub.currentPeriodEnd).toISOString() : undefined,
        ending: sub?.cancelAtPeriodEnd ?? false, subscribed: Boolean(sub?.stripeSubscriptionId) && !["canceled", "incomplete_expired"].includes(sub!.status), customer: Boolean(sub?.stripeCustomerId), locked: lockReason(sub),
        offers: PLANS.map((p) => ({ id: p.id, month: Boolean(priceIds()[p.id]?.month), year: Boolean(priceIds()[p.id]?.year) })),
        history: history.map((h) => ({ id: h.id, number: h.number ?? h.id, total: toPounds(h.total), status: h.status, url: h.hostedUrl ?? undefined, at: new Date(h.createdAt).toISOString() })),
      },
      usage: { properties: used, people: people.length, bytes: Number(bytes ?? 0) },
      log: log.map((l) => ({ id: l.id, actor: l.actor, action: l.action, entity: l.entity ?? undefined, detail: l.detail ?? undefined, at: new Date(l.at).toISOString() })),
    };
  });
}
export type Settings = Awaited<ReturnType<typeof loadSettings>>;
