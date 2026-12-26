import "server-only";
import { desc, eq, isNull, ne, sql } from "drizzle-orm";
import { notFound as notFoundPage } from "next/navigation";
import { planOf } from "@/config/plans";
import { db } from "./db";
import { analytics } from "./consent";
import { billingReady, emailReady, env } from "./env";
import { auditLog, contactMessages, emailOutbox, organisations, subscriptions } from "./schema";
import { requireActor } from "./session";

/** The admin area looks as if it does not exist to anyone else. */
export async function requireAdmin(next = "/admin") {
  const actor = await requireActor(next);
  if (!actor.admin) notFoundPage();
  return actor;
}

const n = (q: ReturnType<typeof sql>) => sql<number>`(${q})::int`;

/** Account names, plans and delivery problems. Never a customer's repairs, tenants, documents or finances. */
export async function loadAdmin() {
  const [accounts, messages, failures, log] = await Promise.all([
    db.select({
      id: organisations.id, name: organisations.name, createdAt: organisations.createdAt, suspendedAt: organisations.suspendedAt, plan: subscriptions.plan, status: subscriptions.status, trialEndsAt: subscriptions.trialEndsAt,
      properties: n(sql`select count(*) from properties p where p.org_id = ${organisations.id} and not p.sample`), people: n(sql`select count(*) from memberships m where m.org_id = ${organisations.id}`),
    }).from(organisations).leftJoin(subscriptions, eq(subscriptions.orgId, organisations.id)).orderBy(desc(organisations.createdAt)).limit(500),
    db.select().from(contactMessages).where(isNull(contactMessages.resolvedAt)).orderBy(desc(contactMessages.createdAt)).limit(100),
    db.select({ id: emailOutbox.id, recipient: emailOutbox.recipient, subject: emailOutbox.subject, status: emailOutbox.status, attempts: emailOutbox.attempts, lastError: emailOutbox.lastError, createdAt: emailOutbox.createdAt }).from(emailOutbox).where(ne(emailOutbox.status, "sent")).orderBy(desc(emailOutbox.createdAt)).limit(50),
    db.select().from(auditLog).where(isNull(auditLog.orgId)).orderBy(desc(auditLog.at)).limit(50),
  ]);
  const iso = (t: string) => new Date(t).toISOString();
  const e = env();
  return {
    accounts: accounts.map((a) => ({ ...a, plan: planOf(a.plan ?? "").name, createdAt: iso(a.createdAt), trialEndsAt: a.trialEndsAt ? iso(a.trialEndsAt) : undefined, suspended: Boolean(a.suspendedAt) })),
    messages: messages.map((m) => ({ id: m.id, name: m.name, email: m.email, topic: m.topic, message: m.message, at: iso(m.createdAt) })),
    failures: failures.map((f) => ({ ...f, createdAt: iso(f.createdAt) })),
    log: log.map((l) => ({ id: l.id, actor: l.actor, action: l.action, detail: l.detail, at: iso(l.at) })),
    setup: [
      { name: "Email", on: emailReady(), detail: emailReady() ? "SMTP is set up" : "Nothing is being sent. Set SMTP_URL and EMAIL_FROM" },
      { name: "Payments", on: billingReady(), detail: billingReady() ? (e.STRIPE_SECRET_KEY!.includes("_live_") ? "Stripe, live" : "Stripe, test mode") : "Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and the prices" },
      { name: "File storage", on: true, detail: e.STORAGE_DRIVER === "s3" ? "S3-compatible bucket" : "This server's disk. Needs a permanent volume and backups" },
      { name: "Virus scanning", on: Boolean(e.CLAMAV_HOST), detail: e.CLAMAV_HOST ? "ClamAV" : "Uploads are checked by type and rebuilt, but not scanned. Set CLAMAV_HOST" },
      { name: "Daily job", on: Boolean(e.CRON_SECRET), detail: e.CRON_SECRET ? "Allowed. Check that your scheduler calls it" : "Reminders can't run. Set CRON_SECRET" },
      { name: "Analytics", on: Boolean(analytics()), detail: analytics() ? "Loads on public pages, only with consent" : "Not in use" },
      { name: "Legal pages", on: e.LEGAL_REVIEWED && Boolean(e.COMPANY_NAME), detail: e.LEGAL_REVIEWED ? "Marked as reviewed" : "Shown as drafts until LEGAL_REVIEWED is set" },
      { name: "Search engines", on: e.SEARCH_INDEXING, detail: e.SEARCH_INDEXING ? "Allowed" : "Blocked until SEARCH_INDEXING is set" },
    ],
  };
}
export type AdminData = Awaited<ReturnType<typeof loadAdmin>>;
