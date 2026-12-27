import "server-only";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { planOf, TRIAL_DAYS, TRIAL_PLAN } from "@/config/plans";
import { db, type Tx } from "./db";
import { billingReady } from "./env";
import { UserError } from "./errors";
import { invitations, memberships, properties, subscriptions } from "./schema";

export type Subscription = typeof subscriptions.$inferSelect;

export const startTrial = (tx: Tx | typeof db, orgId: string) =>
  tx.insert(subscriptions).values({ orgId, plan: TRIAL_PLAN, status: "trialing", trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 86_400_000).toISOString() });

/** Why an account is read-only, if it is. Accounts are never locked while billing is not set up, because nobody could pay. */
export function lockReason(s: Subscription | undefined): string | undefined {
  if (!billingReady() || !s) return undefined;
  if (s.status === "trialing" && !s.stripeSubscriptionId && s.trialEndsAt && Date.parse(s.trialEndsAt) < Date.now()) return "Your free trial has ended. Choose a plan to make changes. Everything you have added is safe.";
  if (["canceled", "unpaid", "incomplete_expired", "paused"].includes(s.status)) return "Your subscription is not active. Choose a plan to make changes. Everything you have added is safe.";
  return undefined;
}

export async function subscriptionOf(tx: Tx, orgId: string) {
  const [row] = await tx.select().from(subscriptions).where(eq(subscriptions.orgId, orgId));
  return row as Subscription | undefined;
}

export async function needRoomFor(tx: Tx, orgId: string, what: "properties" | "members", sample = false) {
  const plan = planOf((await subscriptionOf(tx, orgId))?.plan ?? TRIAL_PLAN);
  if (what === "properties") {
    if (sample) return;
    const [{ n }] = await tx.select({ n: count() }).from(properties).where(and(eq(properties.orgId, orgId), eq(properties.sample, false)));
    if (n >= plan.properties) throw new UserError(`Your ${plan.name} plan covers ${plan.properties} properties. Change plan to add more.`);
    return;
  }
  const [{ n }] = await tx.select({ n: count() }).from(memberships).where(eq(memberships.orgId, orgId));
  const [{ m }] = await tx.select({ m: count() }).from(invitations).where(and(eq(invitations.orgId, orgId), eq(invitations.type, "team"), isNull(invitations.acceptedAt), isNull(invitations.revokedAt), sql`${invitations.expiresAt} > now()`));
  if (n + m >= plan.members) throw new UserError(`Your ${plan.name} plan covers ${plan.members === 1 ? "one person" : `${plan.members} people`}. Change plan to add more.`);
}
