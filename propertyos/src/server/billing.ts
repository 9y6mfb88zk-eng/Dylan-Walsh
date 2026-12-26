import "server-only";
import { eq, sql } from "drizzle-orm";
import Stripe from "stripe";
import { PLANS, planOf, priceVariable, type Interval } from "@/config/plans";
import { audit } from "./audit";
import { newCtx, tellTeam } from "./context";
import { db, type Tx } from "./db";
import { flushEmails } from "./email";
import { billingReady, env } from "./env";
import { explain, UserError } from "./errors";
import { billingInvoices, organisations, stripeEvents, subscriptions } from "./schema";
import type { Actor } from "./session";

/**
 * Subscriptions, handled by Stripe. Card details are entered on Stripe's own pages and never reach this server.
 * A plan only becomes active when Stripe tells us so through a signed webhook, never because someone
 * came back from the payment page.
 */

let client: Stripe | undefined;
export function stripe() {
  if (!billingReady()) throw new UserError("Payments are not set up on this server yet, so plans can't be changed here.", 503);
  const host = env().STRIPE_API_HOST;
  const at = host ? new URL(host) : undefined;
  return (client ??= new Stripe(env().STRIPE_SECRET_KEY!, { maxNetworkRetries: 2, timeout: 15_000, telemetry: false, appInfo: { name: "PropertyOS" }, ...(at ? { host: at.hostname, port: Number(at.port || 443), protocol: at.protocol === "http:" ? "http" : "https" } : {}) }));
}

/** Stripe price ids from the environment, by plan. */
export const priceIds = () => Object.fromEntries(PLANS.map((p) => [p.id, { month: process.env[priceVariable(p.id, "month")] || undefined, year: process.env[priceVariable(p.id, "year")] || undefined }])) as Record<string, Record<Interval, string | undefined>>;

const planForPrice = (price: string) => {
  for (const [plan, p] of Object.entries(priceIds())) {
    if (p.month === price) return { plan, interval: "month" as const };
    if (p.year === price) return { plan, interval: "year" as const };
  }
  return undefined;
};

const settingsPage = () => `${env().APP_URL}/app/settings?tab=billing`;

async function customerFor(orgId: string, actor: Actor) {
  const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.orgId, orgId));
  if (sub?.stripeCustomerId) return { sub, customer: sub.stripeCustomerId };
  const [org] = await db.select().from(organisations).where(eq(organisations.id, orgId));
  const made = await stripe().customers.create({ name: org.billingName ?? org.name, email: actor.email, metadata: { orgId } }, { idempotencyKey: `customer-${orgId}` });
  await db.update(subscriptions).set({ stripeCustomerId: made.id }).where(eq(subscriptions.orgId, orgId));
  return { sub, customer: made.id };
}

/** Where to send an owner who wants a plan: Stripe's payment page the first time, Stripe's own plan change page after that. */
export async function checkoutUrl(orgId: string, actor: Actor, planId: string, interval: Interval): Promise<string> {
  const plan = PLANS.find((p) => p.id === planId);
  if (!plan) throw new UserError("Choose a plan.");
  const price = priceIds()[plan.id][interval];
  if (!price) throw new UserError(`The ${plan.name} plan can't be bought yet, because its price has not been set up in Stripe.`, 503);
  const { sub, customer } = await customerFor(orgId, actor);
  if (sub?.stripeSubscriptionId && !["canceled", "incomplete_expired"].includes(sub.status)) return portalUrl(orgId, actor);
  const session = await stripe().checkout.sessions.create({
    mode: "subscription", customer, client_reference_id: orgId, line_items: [{ price, quantity: 1 }],
    success_url: `${settingsPage()}&checkout=done`, cancel_url: `${settingsPage()}&checkout=cancelled`,
    subscription_data: { metadata: { orgId } }, metadata: { orgId }, allow_promotion_codes: true, billing_address_collection: "required", customer_update: { name: "auto", address: "auto" }, tax_id_collection: { enabled: true }, automatic_tax: { enabled: env().STRIPE_AUTOMATIC_TAX },
  });
  if (!session.url) throw new UserError("Stripe did not give us a payment page. Please try again.");
  await audit(db, { orgId, userId: actor.id, actor: actor.name, action: "billing.checkout", detail: `${plan.name}, ${interval}ly` });
  return session.url;
}

/** Stripe's customer portal: change plan, update the card, see receipts, cancel. */
export async function portalUrl(orgId: string, actor: Actor): Promise<string> {
  const { customer } = await customerFor(orgId, actor);
  const session = await stripe().billingPortal.sessions.create({ customer, return_url: settingsPage() });
  await audit(db, { orgId, userId: actor.id, actor: actor.name, action: "billing.portal" });
  return session.url;
}

type Status = typeof subscriptions.$inferSelect.status;
const STATUSES: Status[] = ["trialing", "active", "past_due", "unpaid", "canceled", "incomplete", "incomplete_expired", "paused"];
const known = (status: string): Status => {
  const found = STATUSES.find((s) => s === status);
  if (!found) throw new Error(`Stripe sent a subscription status we don't know: ${status}`);
  return found;
};

const at = (seconds?: number | null) => (seconds ? new Date(seconds * 1000).toISOString() : null);
const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : x?.id);

const orgOf = async (tx: Tx, customer?: string) => {
  if (!customer) return undefined;
  const [row] = await tx.select().from(subscriptions).where(eq(subscriptions.stripeCustomerId, customer)).for("update");
  return row;
};

/**
 * Applies one event from Stripe. Each event is recorded in the same transaction as its effect, so a repeat does nothing.
 * Events can arrive late or out of order, so the subscription is read from Stripe again rather than trusted from the event.
 */
export async function applyEvent(event: Stripe.Event): Promise<"done" | "repeat" | "ignored"> {
  const emails: string[] = [];
  const outcome = await db.transaction(async (tx) => {
    const [first] = await tx.insert(stripeEvents).values({ id: event.id, type: event.type }).onConflictDoNothing().returning();
    if (!first) return "repeat" as const;

    const notify = async (orgId: string, title: string, body: string) => {
      const c = newCtx(tx as Tx, orgId, { id: "stripe", name: "Billing" });
      await tellTeam(c, { kind: "account", title, body, href: "/app/settings?tab=billing", button: "Open billing" });
      emails.push(...c.emails);
    };

    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const given = event.data.object;
        const row = await orgOf(tx as Tx, idOf(given.customer));
        if (!row) return "ignored" as const;
        // An older subscription ending must not switch off a newer one.
        if (event.type === "customer.subscription.deleted" && row.stripeSubscriptionId && row.stripeSubscriptionId !== given.id) return "ignored" as const;
        const s = event.type === "customer.subscription.deleted" ? given : await stripe().subscriptions.retrieve(given.id);
        const item = s.items.data[0];
        const chosen = item && planForPrice(item.price.id);
        if (!chosen && s.status !== "canceled") throw new Error(`No plan is configured for Stripe price ${item?.price.id}`);
        await tx.update(subscriptions).set({
          ...(chosen ?? {}), status: known(s.status), stripeSubscriptionId: s.id, currentPeriodEnd: at(item?.current_period_end), cancelAtPeriodEnd: s.cancel_at_period_end || Boolean(s.cancel_at), updatedAt: sql`now()`,
        }).where(eq(subscriptions.orgId, row.orgId));
        if (chosen && s.status === "active" && row.status !== "active") await notify(row.orgId, `You are on the ${planOf(chosen.plan).name} plan`, "Stripe has confirmed your payment. Receipts are in your billing settings.");
        if (s.status === "canceled" && row.status !== "canceled") await notify(row.orgId, "Your subscription has ended", "Your account is now read-only. Everything you added is safe, and you can choose a plan at any time.");
        await audit(tx as Tx, { orgId: row.orgId, actor: "Stripe", action: `billing.${s.status}`, detail: chosen ? planOf(chosen.plan).name : undefined });
        return "done" as const;
      }
      case "invoice.paid":
      case "invoice.payment_failed":
      case "invoice.finalized":
      case "invoice.voided":
      case "invoice.marked_uncollectible": {
        const i = event.data.object;
        const row = await orgOf(tx as Tx, idOf(i.customer));
        if (!row || !i.id) return "ignored" as const;
        const status = event.type === "invoice.payment_failed" ? "failed" : (i.status ?? "open");
        const values = { id: i.id, orgId: row.orgId, number: i.number, total: i.total, currency: i.currency, status, hostedUrl: i.hosted_invoice_url ?? null, createdAt: at(i.created)! };
        // A late "failed" or "open" must not replace "paid".
        await tx.insert(billingInvoices).values(values).onConflictDoUpdate({ target: billingInvoices.id, set: { status, number: values.number, total: values.total, hostedUrl: values.hostedUrl }, setWhere: sql`${billingInvoices.status} <> 'paid'` });
        if (event.type === "invoice.payment_failed") await notify(row.orgId, "Your payment didn't go through", "Stripe could not take payment for your plan. Update your card to keep your account running. Stripe will try again.");
        return "done" as const;
      }
      default:
        return "ignored" as const;
    }
  });
  if (emails.length) void flushEmails(emails).catch((e) => explain(e, "email"));
  return outcome;
}

