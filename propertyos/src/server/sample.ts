import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { isoDate } from "@/lib/format";
import { toPence } from "@/lib/invoice-math";
import { buildSeed, LANDLORD } from "@/lib/seed";
import { refNumber } from "./cases";
import type { Ctx } from "./context";
import { UserError } from "./errors";
import { customerOf } from "./invoices";
import { caseEvents, cases, contractors, documents, files, invoiceLines, invoices, organisations, payments, properties, quotes, tenants, visits } from "./schema";

/** Rows are added in batches, because one statement can carry only so many values. */
async function inBatches<T>(rows: T[], add: (batch: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += 250) await add(rows.slice(i, i + 250));
}

/** Fills an empty account with eight fictional properties and three years of history. */
export async function insertSample(c: Ctx) {
  const { tx, orgId } = c;
  const [used] = await tx.select({ id: properties.id }).from(properties).where(eq(properties.orgId, orgId)).limit(1);
  if (used) throw new UserError("Sample data can only be added before you add your own properties.");
  const s = buildSeed(c.now);
  const ids = new Map<string, string>();
  const real = (id: string) => ids.get(id) ?? ids.set(id, crypto.randomUUID()).get(id)!;
  const day = (iso?: string) => (iso ? isoDate(iso) : null);

  await tx.insert(properties).values(s.properties.map((p) => ({
    id: real(p.id), orgId, address: p.address, city: p.city, postcode: p.postcode, type: p.type, bedrooms: p.bedrooms, bathrooms: p.bathrooms, rent: toPence(p.rent), tenancy: p.tenancy, occupants: p.occupants,
    deposit: p.deposit === undefined ? null : toPence(p.deposit), tenancyStart: day(p.tenancyStart), tenancyEnd: day(p.tenancyEnd), boilerServiceDue: day(p.boilerServiceDue), notNeeded: p.notNeeded ?? [], managedSince: p.managedSince, sample: true,
  })));
  await tx.insert(tenants).values(s.properties.flatMap((p) => p.tenants.map((t) => ({ id: real(t.id), orgId, propertyId: real(p.id), name: t.name, email: t.email, phone: t.phone, createdAt: p.managedSince }))));
  await tx.insert(contractors).values(s.contractors.map((k) => ({ id: real(k.id), orgId, name: k.name, company: k.company, trade: k.trade, phone: k.phone, email: k.email, area: k.area, status: k.status, sample: true })));
  await inBatches(s.cases, (rows) => tx.insert(cases).values(rows.map((k) => ({
    id: real(k.key), orgId, ref: refNumber(k.id), title: k.title, description: k.description, propertyId: real(k.propertyId), category: k.category, area: k.area, priority: k.priority, status: k.status, reportedAt: k.reportedAt, reportedBy: k.reportedBy,
    tenantId: k.reportedBy === "tenant" ? real(`t-${k.propertyId}`) : null, completedAt: k.completedAt, contractorId: k.contractorId ? real(k.contractorId) : null, estimate: k.estimate === undefined ? null : toPence(k.estimate), availability: k.availability,
  }))));
  const key = (k: { key: string }) => ({ orgId, caseId: real(k.key) });
  await inBatches(s.cases.flatMap((k) => k.quotes.map((q, position) => ({ id: q.id, ...key(k), contractorId: real(q.contractorId), amount: toPence(q.amount), status: q.status, receivedAt: q.receivedAt, notes: q.notes, position }))), (rows) => tx.insert(quotes).values(rows));
  await inBatches(s.cases.flatMap((k) => k.visits.map((v, position) => ({ id: v.id, ...key(k), contractorId: real(v.contractorId), date: v.date, window: v.window, state: v.state, position }))), (rows) => tx.insert(visits).values(rows));
  await inBatches(s.cases.flatMap((k) => k.events.map((e, position) => ({
    id: e.id, ...key(k), position, at: e.at, kind: e.kind, author: e.author === LANDLORD.name ? c.user.name : e.author, text: e.text, changeFrom: e.change?.from, changeTo: e.change?.to, tenantVisible: e.tenantVisible, contractorId: e.contractorId ? real(e.contractorId) : null,
  }))), (rows) => tx.insert(caseEvents).values(rows));

  const customer = await customerOf(tx, orgId);
  const caseKey = new Map(s.cases.map((k) => [k.id, k.key]));
  const firm = new Map(s.contractors.map((k) => [k.id, k]));
  await inBatches(s.invoices, (rows) => tx.insert(invoices).values(rows.map((i) => {
    const k = firm.get(i.contractorId!)!;
    const total = toPence(i.amount);
    return {
      id: real(i.id), orgId, caseId: real(caseKey.get(i.caseId)!), propertyId: real(i.propertyId), contractorId: real(k.id), number: i.number, status: i.status, category: i.category, description: i.description,
      supplier: { name: k.company, contact: k.name, email: k.email, phone: k.phone }, customer, issuedOn: isoDate(i.receivedAt), dueOn: isoDate(i.dueAt), net: total, vat: 0, total, paid: i.paidAt ? total : 0, submittedAt: i.receivedAt, approvedAt: i.approvedAt, paidAt: i.paidAt,
    };
  })));
  await inBatches(s.invoices, (rows) => tx.insert(invoiceLines).values(rows.map((i) => ({ orgId, invoiceId: real(i.id), position: 0, description: i.description, quantity: 1000, unitPrice: toPence(i.amount), vatRate: null, net: toPence(i.amount) }))));
  await inBatches(s.invoices.filter((i) => i.paidAt), (rows) => tx.insert(payments).values(rows.map((i) => ({ orgId, invoiceId: real(i.id), amount: toPence(i.amount), paidOn: isoDate(i.paidAt!), recordedBy: c.user.name }))));
  await tx.insert(documents).values(s.documents.map((d) => ({ orgId, propertyId: real(d.propertyId), name: d.name, category: d.category, uploadedAt: d.uploadedAt, expiresAt: day(d.expiresAt) })));
  await tx.update(organisations).set({ nextCaseNumber: sql`greatest(${organisations.nextCaseNumber}, ${Math.max(...s.cases.map((k) => refNumber(k.id))) + 1})` }).where(eq(organisations.id, orgId));
}

/** Removes the sample properties and everything recorded against them. Your own records are left alone. */
export async function removeSample(c: Ctx) {
  const { tx, orgId } = c;
  const homes = (await tx.select({ id: properties.id }).from(properties).where(and(eq(properties.orgId, orgId), eq(properties.sample, true)))).map((p) => p.id);
  if (homes.length) {
    const stored = await tx.select({ key: files.storageKey }).from(files).leftJoin(cases, eq(cases.id, files.caseId)).where(and(eq(files.orgId, orgId), sql`(${inArray(files.propertyId, homes)} or ${inArray(cases.propertyId, homes)})`));
    c.orphans.push(...stored.map((f) => f.key));
    await tx.delete(documents).where(and(eq(documents.orgId, orgId), inArray(documents.propertyId, homes)));
    await tx.delete(properties).where(and(eq(properties.orgId, orgId), inArray(properties.id, homes)));
  }
  // A sample contractor given a real job stays, so that job keeps its history.
  await tx.delete(contractors).where(and(eq(contractors.orgId, orgId), eq(contractors.sample, true), sql`not exists (select 1 from cases k where k.contractor_id = ${contractors.id}) and not exists (select 1 from quotes q where q.contractor_id = ${contractors.id}) and not exists (select 1 from visits v where v.contractor_id = ${contractors.id}) and not exists (select 1 from invoices i where i.contractor_id = ${contractors.id})`));
}
