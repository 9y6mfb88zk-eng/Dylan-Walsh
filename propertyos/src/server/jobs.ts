import "server-only";
import { and, eq, inArray, isNull, lt, notInArray, sql } from "drizzle-orm";
import { addDays, daysBetween, formatDate, formatLong, fromDateInput, isoDate, money, plural } from "@/lib/format";
import { toPounds } from "@/lib/invoice-math";
import { newCtx, tellContractor, tellTeam, tellTenants, type Ctx, type Notice } from "./context";
import { db, scoped } from "./db";
import { flushEmails } from "./email";
import { billingReady, env } from "./env";
import { explain } from "./errors";
import { deleteFile } from "./files";
import { audit } from "./audit";
import { auditLog, caseEvents, cases, contactMessages, contractors, documents, emailOutbox, files, invitations, invoices, notifications, organisations, properties, rateLimit, remindersSent, session, subscriptions, tenants, throttle, verification, visits } from "./schema";

/**
 * The daily job. Safe to run as often as you like: each reminder is recorded in the same transaction that sends it,
 * so a second run on the same day does nothing.
 */

const CERTIFICATE_DAYS = [0, 7, 30, 60];
const OVERDUE_DAYS = [14, 1];
const TRIAL_DAYS_LEFT = [0, 1, 7];

/** Runs `send` once for this key, ever. */
async function once(c: Ctx, key: string, send: () => Promise<unknown>) {
  const [first] = await c.tx.insert(remindersSent).values({ orgId: c.orgId, key }).onConflictDoNothing().returning({ key: remindersSent.key });
  if (first) await send();
  return first ? 1 : 0;
}

async function certificates(c: Ctx) {
  const until = isoDate(addDays(c.now, 60));
  const rows = await c.tx
    .select({ id: documents.id, name: documents.name, category: documents.category, expiresAt: documents.expiresAt, uploadedAt: documents.uploadedAt, propertyId: documents.propertyId, address: properties.address, city: properties.city })
    .from(documents).innerJoin(properties, and(eq(properties.orgId, documents.orgId), eq(properties.id, documents.propertyId)))
    .where(and(eq(documents.orgId, c.orgId), eq(properties.sample, false), sql`${documents.expiresAt} is not null`, sql`not (${documents.category} = any (${properties.notNeeded}))`));
  let sent = 0;
  for (const d of rows) {
    if (!d.expiresAt || d.expiresAt > until) continue;
    // A newer certificate of the same kind means this one has been replaced.
    if (rows.some((x) => x !== d && x.propertyId === d.propertyId && x.category === d.category && x.expiresAt! > d.expiresAt!)) continue;
    const left = daysBetween(c.now, fromDateInput(d.expiresAt));
    const stage = CERTIFICATE_DAYS.find((s) => left <= s);
    if (stage === undefined || left < -30) continue;
    const place = `${d.address}, ${d.city}`;
    const when = left < 0 ? `ran out on ${formatDate(fromDateInput(d.expiresAt))}` : left === 0 ? "runs out today" : `runs out in ${plural(left, "day")}`;
    sent += await once(c, `document:${d.id}:${d.expiresAt}:${stage}`, () =>
      tellTeam(c, { kind: "document", title: `${d.name} ${when}`, body: place, href: `/app/documents?q=${encodeURIComponent(d.address)}`, lines: [`${d.name} for ${place} ${when}.`, "Check what you need to renew. Once you have the new document, add it to the property and this reminder stops."], button: "Open documents" }),
    );
  }
  return sent;
}

async function overdueInvoices(c: Ctx, today: string) {
  const rows = await c.tx.select({ id: invoices.id, number: invoices.number, dueOn: invoices.dueOn, total: invoices.total, paid: invoices.paid, supplier: invoices.supplier, sample: properties.sample })
    .from(invoices).innerJoin(properties, and(eq(properties.orgId, invoices.orgId), eq(properties.id, invoices.propertyId)))
    .where(and(eq(invoices.orgId, c.orgId), notInArray(invoices.status, ["Draft", "Rejected", "Paid"]), lt(invoices.dueOn, today)));
  let sent = 0;
  for (const i of rows) {
    if (i.sample) continue;
    const late = daysBetween(fromDateInput(i.dueOn), c.now);
    const stage = OVERDUE_DAYS.find((s) => late >= s);
    if (stage === undefined) continue;
    const left = money(toPounds(i.total - i.paid));
    sent += await once(c, `invoice:${i.id}:${stage}`, () => tellTeam(c, { kind: "invoice", title: `Invoice ${i.number} is ${plural(late, "day")} overdue`, body: `${left} to ${i.supplier.name}`, href: `/app/finance/invoices/${i.id}`, lines: [`${left} is still to pay on invoice ${i.number} from ${i.supplier.name}. It was due on ${formatDate(fromDateInput(i.dueOn))}.`, "If you have already paid it, record the payment and this stops."], button: "Open the invoice" }));
  }
  return sent;
}

async function visitsTomorrow(c: Ctx) {
  const tomorrow = isoDate(addDays(c.now, 1));
  const rows = await c.tx.select({ id: visits.id, date: visits.date, window: visits.window, contractorId: visits.contractorId, company: contractors.company, caseId: cases.id, ref: cases.ref, title: cases.title, propertyId: cases.propertyId, address: properties.address })
    .from(visits).innerJoin(cases, and(eq(cases.orgId, visits.orgId), eq(cases.id, visits.caseId))).innerJoin(properties, and(eq(properties.orgId, cases.orgId), eq(properties.id, cases.propertyId))).innerJoin(contractors, and(eq(contractors.orgId, visits.orgId), eq(contractors.id, visits.contractorId)))
    .where(and(eq(visits.orgId, c.orgId), eq(visits.state, "Booked"), eq(visits.needsNewTime, false), sql`${visits.date} between now() and now() + interval '3 days'`));
  let sent = 0;
  for (const v of rows) {
    const date = new Date(v.date).toISOString();
    if (isoDate(date) !== tomorrow) continue;
    const when = `${formatLong(date)}, ${v.window}`;
    sent += await once(c, `visit:${v.id}:${tomorrow}`, async () => {
      const n: Notice = { kind: "visit", title: `Visit tomorrow: ${v.title}`, body: when, href: "" };
      await tellTenants(c, v.propertyId, { ...n, href: `/tenant/reports/PM-${v.ref}`, lines: [`${v.company} is due to visit you on ${when}.`, "If you can't be home, let your landlord know as soon as you can."], button: "Open your report" });
      await tellContractor(c, v.contractorId, { ...n, href: `/contractor/jobs/${v.caseId}`, lines: [`You are due at ${v.address} on ${when}.`], button: "Open the job" });
    });
  }
  return sent;
}

async function trial(c: Ctx) {
  if (!billingReady()) return 0;
  const [s] = await c.tx.select().from(subscriptions).where(eq(subscriptions.orgId, c.orgId));
  if (!s?.trialEndsAt || s.status !== "trialing" || s.stripeSubscriptionId) return 0;
  const left = daysBetween(c.now, new Date(s.trialEndsAt).toISOString());
  const stage = TRIAL_DAYS_LEFT.find((d) => left <= d);
  if (stage === undefined || left < -14) return 0;
  const title = left > 0 ? `Your free trial ends in ${plural(left, "day")}` : "Your free trial has ended";
  return once(c, `trial:${stage}`, () => tellTeam(c, { kind: "account", title, body: "Choose a plan to carry on making changes", href: "/app/settings?tab=billing", lines: [left > 0 ? "Choose a plan before then to carry on without a break." : "Your account is now read-only until you choose a plan. Everything you added is safe, and your tenants can still report problems.", "Nothing is charged unless you choose a plan."], button: "See plans" }));
}

/** Removes what the landlord asked us not to keep. */
async function retention(c: Ctx, org: { keepFormerTenants: number | null; keepCasePhotos: number | null }) {
  let removed = 0;
  if (org.keepFormerTenants) {
    const gone = await c.tx.select({ id: tenants.id, name: tenants.name, email: tenants.email }).from(tenants).where(and(eq(tenants.orgId, c.orgId), sql`${tenants.movedOutAt} < now() - make_interval(months => ${org.keepFormerTenants})`, sql`${tenants.name} <> 'Former tenant'`));
    for (const t of gone) {
      await c.tx.update(caseEvents).set({ author: "Former tenant" }).where(and(eq(caseEvents.orgId, c.orgId), eq(caseEvents.author, t.name), inArray(caseEvents.caseId, c.tx.select({ id: cases.id }).from(cases).where(and(eq(cases.orgId, c.orgId), eq(cases.tenantId, t.id))))));
      await c.tx.delete(invitations).where(and(eq(invitations.orgId, c.orgId), eq(invitations.tenantId, t.id)));
      await c.tx.update(tenants).set({ name: "Former tenant", email: null, phone: null, userId: null }).where(eq(tenants.id, t.id));
      removed += 1;
    }
  }
  if (org.keepCasePhotos) {
    const old = await c.tx.delete(files).where(and(eq(files.orgId, c.orgId), inArray(files.kind, ["case_photo", "completion_photo"]), inArray(files.caseId, c.tx.select({ id: cases.id }).from(cases).where(and(eq(cases.orgId, c.orgId), eq(cases.status, "Completed"), sql`${cases.completedAt} < now() - make_interval(months => ${org.keepCasePhotos})`))))).returning({ key: files.storageKey });
    c.orphans.push(...old.map((f) => f.key));
    removed += old.length;
  }
  if (removed) await audit(c.tx, { orgId: c.orgId, actor: "PropertyOS", action: "retention.applied", detail: `${plural(removed, "record")} removed under your data settings` });
  return removed;
}

/** Clears out what the service itself no longer needs. Matches the periods in the privacy policy. */
async function tidy() {
  await db.delete(session).where(sql`${session.expiresAt} < now()`);
  await db.delete(verification).where(sql`${verification.expiresAt} < now()`);
  await db.delete(throttle).where(sql`${throttle.resetsAt} < now()`);
  await db.delete(rateLimit).where(sql`${rateLimit.lastRequest} < ${Date.now() - 86_400_000}`);
  await db.delete(invitations).where(sql`${invitations.createdAt} < now() - interval '90 days'`);
  await db.delete(notifications).where(sql`${notifications.at} < now() - interval '12 months'`);
  await db.delete(contactMessages).where(sql`${contactMessages.createdAt} < now() - interval '12 months'`);
  await db.delete(emailOutbox).where(sql`${emailOutbox.createdAt} < now() - interval '12 months'`);
  await db.update(emailOutbox).set({ html: null, body: null }).where(sql`${emailOutbox.createdAt} < now() - interval '30 days' and ${emailOutbox.html} is not null`);
  await db.delete(auditLog).where(sql`${auditLog.at} < now() - make_interval(months => ${env().AUDIT_RETENTION_MONTHS})`);
}

export async function runDaily() {
  const report = { accounts: 0, reminders: 0, removed: 0, emailsSent: 0, emailsFailed: 0, problems: 0 };
  const accounts = await db.select({ id: organisations.id, keepFormerTenants: organisations.keepFormerTenants, keepCasePhotos: organisations.keepCasePhotos }).from(organisations).where(isNull(organisations.suspendedAt));
  for (const org of accounts) {
    // One account's problem must not stop the rest.
    try {
      const c = await scoped(org.id, async (tx) => {
        const c = newCtx(tx, org.id, { id: "daily-job", name: "PropertyOS" });
        const today = isoDate(c.now);
        report.reminders += (await certificates(c)) + (await overdueInvoices(c, today)) + (await visitsTomorrow(c)) + (await trial(c));
        report.removed += await retention(c, org);
        return c;
      });
      for (const key of c.orphans) await deleteFile(key).catch((e) => explain(e, "daily.delete-file"));
      report.accounts += 1;
    } catch (e) {
      report.problems += 1;
      explain(e, "daily.account");
    }
  }
  try {
    await tidy();
  } catch (e) {
    report.problems += 1;
    explain(e, "daily.tidy");
  }
  const mail = await flushEmails();
  return { ...report, emailsSent: mail.sent, emailsFailed: mail.failed };
}
