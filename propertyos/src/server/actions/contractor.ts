import "server-only";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { formatShort, isoDate, money } from "@/lib/format";
import { isVatNumber } from "@/lib/invoice-math";
import { TRADES, type CaseEvent, type Invoice, type MaintenanceCase, type Party, type Photo, type PropertyDocument, type Quote, type Slot, type Visit } from "@/lib/types";
import * as flow from "@/lib/workflow";
import { byKey, changeCase, day, fileUrl, iso, loadCases } from "../cases";
import { log, tellTeam, tellTenants, type Ctx } from "../context";
import { db, scoped, type Tx } from "../db";
import { notFound, UserError } from "../errors";
import * as inp from "../input";
import { billed, insertInvoice, lockInvoice, onCase, replaceLines, toInvoice } from "../invoices";
import { businesses, cases, contractors, documents, files, invoices, organisations, properties, tenants } from "../schema";
import type { Actor } from "../session";
import { limit } from "../throttle";
import { loadContractors } from "../workspace";
import type { Done } from "./landlord";

export type Business = typeof businesses.$inferSelect;

/** What a contractor sees of a job. The full address and the tenant's details appear once they accept it. */
export interface Job {
  key: string;
  ref: string;
  landlord: string;
  title: string;
  description: string;
  category: MaintenanceCase["category"];
  area: MaintenanceCase["area"];
  priority: MaintenanceCase["priority"];
  status: MaintenanceCase["status"];
  reportedAt: string;
  completedAt?: string;
  accepted: boolean;
  place: string;
  tenant?: { name: string; phone?: string };
  availability?: MaintenanceCase["availability"];
  proposedTimes?: Slot[];
  quotes: Quote[];
  visits: Visit[];
  photos: Photo[];
  completionPhotos: Photo[];
  events: CaseEvent[];
  invoices: Invoice[];
  documents: PropertyDocument[];
}

/** The landlord accounts that have this business in their directory. */
export const linksOf = (businessId: string) =>
  db.select({ orgId: contractors.orgId, contractorId: contractors.id, landlord: organisations.name }).from(contractors).innerJoin(organisations, eq(organisations.id, contractors.orgId)).where(and(eq(contractors.businessId, businessId), isNull(contractors.archivedAt), isNull(organisations.suspendedAt)));

type Link = Awaited<ReturnType<typeof linksOf>>[number];

async function jobs(tx: Tx, link: Link, business: Business, only?: string): Promise<Job[]> {
  const list = await loadCases(tx, and(eq(cases.orgId, link.orgId), eq(cases.contractorId, link.contractorId), only ? eq(cases.id, only) : undefined));
  if (!list.length) return [];
  const homes = await tx.select().from(properties).where(and(eq(properties.orgId, link.orgId), inArray(properties.id, [...new Set(list.map((c) => c.propertyId))])));
  const people = await tx.select().from(tenants).where(and(eq(tenants.orgId, link.orgId), isNull(tenants.movedOutAt), inArray(tenants.propertyId, homes.map((h) => h.id)))).orderBy(asc(tenants.createdAt));
  const bills = await tx.select().from(invoices).where(and(eq(invoices.orgId, link.orgId), eq(invoices.businessId, business.id), inArray(invoices.caseId, list.map((c) => c.key))));
  const papers = only ? await tx.select({ d: documents, size: files.size, mime: files.mime }).from(documents).leftJoin(files, eq(files.id, documents.fileId)).where(and(eq(documents.orgId, link.orgId), eq(documents.propertyId, list[0].propertyId), eq(documents.sharedWithContractors, true))) : [];
  return list.map((c) => {
    const home = homes.find((h) => h.id === c.propertyId)!;
    const tenant = people.find((t) => t.propertyId === c.propertyId);
    const accepted = c.assignment !== "Asked";
    return {
      key: c.key, ref: c.id, landlord: link.landlord, title: c.title, description: c.description, category: c.category, area: c.area, priority: c.priority, status: c.status, reportedAt: c.reportedAt, completedAt: c.completedAt, accepted,
      place: accepted ? `${home.address}, ${home.city} ${home.postcode}` : `${home.city}, ${home.postcode.split(" ")[0]}`,
      tenant: accepted && tenant ? { name: tenant.name, phone: tenant.phone ?? undefined } : undefined,
      availability: c.availability, proposedTimes: c.proposedTimes, quotes: c.quotes.filter((q) => q.contractorId === link.contractorId), visits: c.visits.filter((v) => v.contractorId === link.contractorId), photos: c.photos, completionPhotos: c.completionPhotos,
      events: c.events.filter((e) => e.contractorId === link.contractorId), invoices: bills.filter((i) => i.caseId === c.key).map((i) => toInvoice(i, Number(c.id.slice(3)))),
      documents: accepted ? papers.map(({ d, size, mime }) => ({ id: d.id, name: d.name, propertyId: d.propertyId, category: d.category, uploadedAt: iso(d.uploadedAt), expiresAt: day(d.expiresAt), sizeKb: (size ?? 0) / 1024, url: d.fileId ? fileUrl(d.fileId) : undefined, mime: mime ?? undefined, sharedWithTenant: false, sharedWithContractors: true })) : [],
    };
  });
}

export async function loadJobs(business: Business): Promise<Job[]> {
  const out: Job[] = [];
  // One account at a time, so each query is limited to a single landlord's records.
  for (const link of await linksOf(business.id)) out.push(...(await scoped(link.orgId, (tx) => jobs(tx, link, business))));
  return out.sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
}

export async function findJob(business: Business, key: string): Promise<{ link: Link; job: Job } | undefined> {
  if (!z.uuid().safeParse(key).success) return undefined;
  for (const link of await linksOf(business.id)) {
    const [job] = await scoped(link.orgId, (tx) => jobs(tx, link, business, key));
    if (job) return { link, job };
  }
  return undefined;
}

/** Every invoice this business has raised, across landlords, including jobs it no longer has. */
export async function loadBusinessInvoices(businessId: string) {
  const rows = await db.select({ i: invoices, ref: cases.ref, landlord: organisations.name }).from(invoices).innerJoin(cases, eq(cases.id, invoices.caseId)).innerJoin(organisations, eq(organisations.id, invoices.orgId)).where(eq(invoices.businessId, businessId)).orderBy(desc(invoices.createdAt));
  return rows.map((r) => ({ ...toInvoice(r.i, r.ref), landlord: r.landlord, jobKey: r.i.caseId }));
}

export const supplierOf = (b: Business): Party => ({ name: b.company, contact: b.contactName, address: b.address ?? undefined, email: b.email, phone: b.phone || undefined, vatNumber: b.vatNumber ?? undefined, companyNumber: b.companyNumber ?? undefined, paymentDetails: b.paymentDetails ?? undefined });

/* ── What a contractor can do ─────────────────────────────────────────────────── */

export interface JobCtx {
  key: string;
  contractorId: string;
  business: Business;
}
type Run<A extends unknown[]> = (c: Ctx, j: JobCtx, ...args: A) => Promise<Done | string | void>;
/** Every contractor action is about one job. The first argument from the browser is its key, which is checked before `run`. */
const def = <T extends z.ZodType<unknown[]>>(args: T, run: Run<z.output<T>>) => ({ args, run });
const step = (c: Ctx): flow.Step => ({ at: c.now, by: c.by });
const own = (j: JobCtx) => and(byKey(j.key), eq(cases.contractorId, j.contractorId))!;
const landlordPage = (id: string) => `/app/maintenance/${id}`;
const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const mustHaveAccepted = (item: MaintenanceCase) => {
  if (item.assignment === "Asked") throw new UserError("Accept the job first.");
  return item;
};
const open = (item: MaintenanceCase) => {
  if (item.status === "Completed") throw new UserError("This job is already finished.");
  return item;
};

async function ownDraft(c: Ctx, j: JobCtx, id: string) {
  const i = await lockInvoice(c, id);
  if (i.businessId !== j.business.id || i.caseId !== j.key) throw notFound("That invoice");
  if (i.status !== "Draft") throw new UserError("This invoice has already been sent, so it can't be changed.");
  return i;
}

export const contractorActions = {
  accept: def(z.tuple([]), async (c, j) => {
    const { after, changed } = await changeCase(c, own(j), (item) => flow.acceptJob(item, step(c)));
    if (changed) await tellTeam(c, { kind: "case", title: `${c.by} accepted ${lower(after.title)}`, body: after.status === "Awaiting quotation" ? "They will send you a price." : "You can book a visit with them.", href: landlordPage(after.id) });
    return "Job accepted";
  }),
  decline: def(z.tuple([inp.maybeProse(300, "The reason")]), async (c, j, reason) => {
    const { after } = await changeCase(c, own(j), (item) => flow.turnDownJob(open(item), step(c), reason));
    await tellTeam(c, { kind: "case", title: `${c.by} can't take ${lower(after.title)}`, body: reason ?? "Choose another contractor.", href: landlordPage(after.id), button: "Choose someone else" });
    await log(c, "job.declined", after.id);
    return "The landlord has been told";
  }),
  sendQuote: def(z.tuple([inp.price, inp.maybeProse(1000, "The note")]), async (c, j, amount, notes) => {
    const [me] = await loadContractors(c.tx, c.orgId, [j.contractorId]);
    const { after } = await changeCase(c, own(j), (item) => {
      if (flow.approvedQuote(open(item))) throw new UserError("A price has already been approved. Send the landlord a message if it needs to change.");
      return flow.receiveQuote(flow.acceptJob(item, step(c)), step(c), me, amount, notes);
    });
    await tellTeam(c, { kind: "quote", title: `Quotation received for ${money(amount)}`, body: `${c.by} for ${lower(after.title)}`, href: landlordPage(after.id), lines: [`${c.by} has quoted ${money(amount)} for ${lower(after.title)}.`, ...(notes ? [notes] : [])], button: "Approve or decline" });
    await log(c, "quote.sent", after.id, money(amount));
    return "Price sent";
  }),
  withdrawQuote: def(z.tuple([inp.uuid]), async (c, j, quoteId) => {
    const { after, changed } = await changeCase(c, own(j), (item) => (item.quotes.some((q) => q.id === quoteId && q.contractorId === j.contractorId) ? flow.withdrawQuote(item, step(c), quoteId) : item));
    if (!changed) throw new UserError("That price has already been decided.");
    await tellTeam(c, { kind: "quote", title: `${c.by} withdrew their quotation`, body: after.title, href: landlordPage(after.id) });
    return "Price withdrawn";
  }),
  proposeTimes: def(z.tuple([z.array(inp.slot).min(1, "Choose at least one time.").max(6)]), async (c, j, times) => {
    if (times.some((t) => isoDate(t.date) < isoDate(c.now))) throw new UserError("Choose times from today onwards.");
    const { after } = await changeCase(c, own(j), (item) => flow.proposeTimes(mustHaveAccepted(open(item)), step(c), times));
    await tellTeam(c, { kind: "visit", title: `${c.by} suggested ${times.length === 1 ? "a time" : "times"}`, body: `${after.title}. ${times.map((t) => `${formatShort(t.date)}, ${t.window}`).join("; ")}`, href: landlordPage(after.id), button: "Book a visit" });
    return "Times sent to the landlord";
  }),
  start: def(z.tuple([]), async (c, j) => {
    const { after, changed } = await changeCase(c, own(j), (item) => {
      mustHaveAccepted(open(item));
      if (!["Approved", "Scheduled", "In progress"].includes(item.status)) throw new UserError("The landlord needs to approve the job before work starts.");
      return flow.start(item, step(c));
    });
    if (changed) await tellTeam(c, { kind: "case", title: `Work has started on ${lower(after.title)}`, body: c.by, href: landlordPage(after.id) });
    return "Marked as started";
  }),
  complete: def(z.tuple([inp.maybeProse(2000, "The note")]), async (c, j, note) => {
    const { after } = await changeCase(c, own(j), (item) => {
      mustHaveAccepted(open(item));
      if (!["Approved", "Scheduled", "In progress"].includes(item.status)) throw new UserError("The landlord needs to approve the job first.");
      return flow.complete(note ? flow.sayToContractor(item, step(c), note, j.contractorId) : item, step(c));
    });
    await tellTeam(c, { kind: "case", title: `Repair finished: ${after.title}`, body: c.by, href: landlordPage(after.id), lines: [`${c.by} has finished ${lower(after.title)}.`, ...(note ? [note] : [])] });
    await tellTenants(c, after.propertyId, { kind: "case", title: "Your repair is finished", body: `${after.title}. Let your landlord know if it is fixed.`, href: `/tenant/reports/${after.id}`, button: "Tell us if it is fixed" });
    await log(c, "job.completed", after.id);
    return "Marked as finished";
  }),
  message: def(z.tuple([inp.prose(2000, "The message")]), async (c, j, text) => {
    await limit(`message:${c.user.id}`, 40, 3600);
    const { after } = await changeCase(c, own(j), (item) => flow.sayToContractor(item, step(c), text, j.contractorId));
    await tellTeam(c, { kind: "case", title: `Message from ${c.by}`, body: after.title, href: landlordPage(after.id), lines: [after.title, text] });
    return "Message sent";
  }),
  /** Saves a draft. It gets the next number in this business's own series when it is first saved. */
  saveInvoice: def(z.tuple([inp.invoice, inp.uuid.optional()]), async (c, j, input, id) => {
    const [item] = await c.tx.select().from(cases).where(own(j));
    if (!item) throw notFound("That job");
    if (["New", "Under review", "Awaiting quotation"].includes(item.status)) throw new UserError("You can send an invoice once the job has been approved.");
    const supplier = supplierOf(j.business);
    if (id) {
      const draft = await ownDraft(c, j, id);
      await replaceLines(c, id, { ...input, number: draft.number }, supplier);
      return { message: "Draft saved", data: id };
    }
    const [b] = await c.tx.update(businesses).set({ nextInvoiceNumber: sql`${businesses.nextInvoiceNumber} + 1` }).where(eq(businesses.id, j.business.id)).returning({ n: sql<number>`${businesses.nextInvoiceNumber} - 1` });
    const row = await insertInvoice(c, j.key, j.contractorId, { ...input, number: `${j.business.invoicePrefix}${String(b.n).padStart(4, "0")}` }, { supplier, businessId: j.business.id, status: "Draft" });
    return { message: "Draft saved", data: row.id };
  }),
  sendInvoice: def(z.tuple([inp.uuid]), async (c, j, id) => {
    await ownDraft(c, j, id);
    const [i] = await c.tx.update(invoices).set({ status: "Submitted", submittedAt: c.now }).where(eq(invoices.id, id)).returning();
    await onCase(c, i, (item) => flow.invoiceReceived(item, step(c), billed(i)));
    await tellTeam(c, { kind: "invoice", title: `Invoice from ${c.by} for ${money(i.total / 100)}`, body: `${i.number}, ${lower(i.description)}`, href: `/app/finance/invoices/${id}`, button: "Check the invoice" });
    await log(c, "invoice.submitted", i.number);
    return `Invoice ${i.number} sent`;
  }),
  deleteInvoice: def(z.tuple([inp.uuid]), async (c, j, id) => {
    await ownDraft(c, j, id);
    await c.tx.delete(invoices).where(eq(invoices.id, id));
    return "Draft deleted";
  }),
};
export type ContractorActions = typeof contractorActions;

export const businessInput = z.object({
  company: inp.line(120, "The business name"), contactName: inp.line(100, "Your name"), email: inp.email, phone: inp.phone, trade: z.enum(TRADES), area: inp.line(160, "The area you cover"), address: inp.maybeProse(300, "The address"), companyNumber: inp.maybeLine(12, "The company number"),
  vatNumber: inp.maybeLine(20).refine((v) => !v || isVatNumber(v), "That VAT number doesn't look right. It should be 9 digits, with or without GB."), paymentDetails: inp.maybeProse(300, "The payment details"),
  invoicePrefix: z.string().trim().regex(/^[A-Za-z0-9/-]{0,10}$/, "Use up to 10 letters, numbers, dashes or slashes."),
});

export async function saveBusiness(actor: Actor, raw: unknown) {
  const input = businessInput.parse(raw);
  const row = { ...input, phone: input.phone ?? "", address: input.address ?? null, companyNumber: input.companyNumber ?? null, vatNumber: input.vatNumber ?? null, paymentDetails: input.paymentDetails ?? null };
  await db.insert(businesses).values({ ...row, ownerId: actor.id }).onConflictDoUpdate({ target: businesses.ownerId, set: row });
}
