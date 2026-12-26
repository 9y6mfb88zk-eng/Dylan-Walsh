import "server-only";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { fromDateInput, isoDate } from "@/lib/format";
import { isVatNumber, lineNet, toPence, toPounds, totals } from "@/lib/invoice-math";
import type { Invoice, InvoiceDetail, InvoiceLine, InvoiceStatus, Party } from "@/lib/types";
import * as flow from "@/lib/workflow";
import { byKey, changeCase, iso, maybeIso, refOf } from "./cases";
import { log, type Ctx } from "./context";
import type { Tx } from "./db";
import { notFound, UserError } from "./errors";
import { cases, contractors, invoiceLines, invoices, organisations, payments, properties } from "./schema";

type Row = typeof invoices.$inferSelect;

export const toInvoice = (i: Row, ref: number): Invoice => ({
  id: i.id, number: i.number, caseId: refOf(ref), propertyId: i.propertyId, contractorId: i.contractorId, category: i.category, description: i.description, status: i.status,
  amount: toPounds(i.total), vat: toPounds(i.vat), paidAmount: toPounds(i.paid), receivedAt: iso(i.submittedAt ?? i.createdAt), dueAt: fromDateInput(i.dueOn), approvedAt: maybeIso(i.approvedAt), rejectedAt: maybeIso(i.rejectedAt), paidAt: maybeIso(i.paidAt),
});

/** Invoices the landlord can see. A contractor's drafts are never included. */
export async function loadInvoices(tx: Tx, orgId: string, ids?: string[]): Promise<Invoice[]> {
  const rows = await tx
    .select({ invoice: invoices, ref: cases.ref })
    .from(invoices)
    .innerJoin(cases, eq(cases.id, invoices.caseId))
    .where(and(eq(invoices.orgId, orgId), ne(invoices.status, "Draft"), ids ? inArray(invoices.id, ids) : undefined))
    .orderBy(asc(invoices.submittedAt));
  return rows.map((r) => toInvoice(r.invoice, r.ref));
}

/** One invoice in full. Callers must check the reader may see it: `allow` gets the raw row. */
export async function invoiceDetail(tx: Tx, orgId: string, id: string, allow: (row: Row) => boolean): Promise<InvoiceDetail> {
  const [row] = await tx.select({ invoice: invoices, ref: cases.ref, address: properties.address, city: properties.city }).from(invoices).innerJoin(cases, eq(cases.id, invoices.caseId)).innerJoin(properties, eq(properties.id, invoices.propertyId)).where(and(eq(invoices.orgId, orgId), eq(invoices.id, id)));
  if (!row || !allow(row.invoice)) throw notFound("That invoice");
  const i = row.invoice;
  const lines = await tx.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, id)).orderBy(asc(invoiceLines.position));
  const paid = await tx.select().from(payments).where(eq(payments.invoiceId, id)).orderBy(asc(payments.paidOn), asc(payments.createdAt));
  return {
    ...toInvoice(i, row.ref), issuedOn: i.issuedOn, supplier: i.supplier, customer: i.customer, net: toPounds(i.net), notes: i.notes ?? undefined, rejectionReason: i.rejectionReason ?? undefined, place: `${row.address}, ${row.city}`,
    lines: lines.map((l) => ({ description: l.description, quantity: l.quantity / 1000, unitPrice: toPounds(l.unitPrice), vatRate: l.vatRate, net: toPounds(l.net) })),
    payments: paid.map((p) => ({ id: p.id, amount: toPounds(p.amount), paidOn: p.paidOn, reference: p.reference ?? undefined, recordedBy: p.recordedBy })),
  };
}

export async function customerOf(tx: Tx, orgId: string): Promise<Party> {
  const [o] = await tx.select().from(organisations).where(eq(organisations.id, orgId));
  return { name: o.billingName ?? o.name, address: o.address ?? undefined, email: o.email ?? undefined, phone: o.phone ?? undefined, vatNumber: o.vatNumber ?? undefined };
}

export interface InvoiceInput {
  number: string;
  issuedOn: string;
  dueOn: string;
  lines: InvoiceLine[];
  notes?: string;
}

/** Checks the dates, amounts and VAT, and works out the totals. */
export function price(input: InvoiceInput, supplier: Party) {
  if (input.dueOn < input.issuedOn) throw new UserError("The due date is before the invoice date.");
  const sums = totals(input.lines);
  if (sums.total <= 0) throw new UserError("The invoice total needs to be more than zero.");
  if (sums.total > 100_000_000) throw new UserError("That total is too large.");
  if (input.lines.some((l) => l.vatRate !== null) && !(supplier.vatNumber && isVatNumber(supplier.vatNumber))) throw new UserError("Only a VAT-registered business can charge VAT. Add the supplier's VAT number, or choose “No VAT”.");
  return { net: sums.net, vat: sums.vat, total: sums.total };
}

const lineRows = (orgId: string, invoiceId: string, lines: InvoiceLine[]) => lines.map((l, position) => ({ orgId, invoiceId, position, description: l.description, quantity: Math.round(l.quantity * 1000), unitPrice: toPence(l.unitPrice), vatRate: l.vatRate, net: lineNet(l) }));

export async function insertInvoice(c: Ctx, caseKey: string, contractorId: string, input: InvoiceInput, more: { supplier: Party; businessId?: string; status: InvoiceStatus }) {
  const [item] = await c.tx.select().from(cases).where(and(eq(cases.orgId, c.orgId), eq(cases.id, caseKey)));
  if (!item) throw notFound("That case");
  const [clash] = await c.tx.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.orgId, c.orgId), eq(invoices.contractorId, contractorId), eq(invoices.number, input.number)));
  if (clash) throw new UserError(`Invoice ${input.number} from this supplier has already been added.`);
  const sums = price(input, more.supplier);
  const [row] = await c.tx.insert(invoices).values({
    orgId: c.orgId, caseId: caseKey, propertyId: item.propertyId, contractorId, businessId: more.businessId, number: input.number, status: more.status, category: item.category, description: item.title,
    supplier: more.supplier, customer: await customerOf(c.tx, c.orgId), issuedOn: input.issuedOn, dueOn: input.dueOn, ...sums, notes: input.notes, submittedAt: more.status === "Draft" ? null : c.now,
  }).returning();
  await c.tx.insert(invoiceLines).values(lineRows(c.orgId, row.id, input.lines));
  c.touched.invoices.add(row.id);
  return row;
}

export async function replaceLines(c: Ctx, id: string, input: InvoiceInput, supplier: Party) {
  const sums = price(input, supplier);
  await c.tx.delete(invoiceLines).where(eq(invoiceLines.invoiceId, id));
  await c.tx.insert(invoiceLines).values(lineRows(c.orgId, id, input.lines));
  const [row] = await c.tx.update(invoices).set({ issuedOn: input.issuedOn, dueOn: input.dueOn, notes: input.notes ?? null, supplier, customer: await customerOf(c.tx, c.orgId), ...sums }).where(eq(invoices.id, id)).returning();
  return row;
}

/** Locks an invoice so its status cannot change underneath. */
export async function lockInvoice(c: Ctx, id: string): Promise<Row> {
  const [row] = await c.tx.select().from(invoices).where(and(eq(invoices.orgId, c.orgId), eq(invoices.id, id))).for("update");
  if (!row) throw notFound("That invoice");
  return row;
}

export const billed = (i: Row) => ({ number: i.number, amount: toPounds(i.total), contractorId: i.contractorId });
export const onCase = (c: Ctx, i: Row, step: (item: Parameters<typeof flow.invoicePaid>[0]) => ReturnType<typeof flow.invoicePaid>) => changeCase(c, byKey(i.caseId), step);

export async function approveInvoice(c: Ctx, id: string) {
  const i = await lockInvoice(c, id);
  if (i.status !== "Submitted" && i.status !== "Awaiting approval") throw new UserError(`This invoice is already ${i.status.toLowerCase()}.`);
  await c.tx.update(invoices).set({ status: "Approved", approvedAt: c.now }).where(eq(invoices.id, id));
  await onCase(c, i, (item) => flow.invoiceApproved(item, { at: c.now, by: c.by }, billed(i)));
  c.touched.invoices.add(id);
  await log(c, "invoice.approved", i.number, `Total ${toPounds(i.total).toFixed(2)}`);
  return i;
}

export async function rejectInvoice(c: Ctx, id: string, reason: string) {
  const i = await lockInvoice(c, id);
  if (!["Submitted", "Awaiting approval", "Approved"].includes(i.status) || i.paid > 0) throw new UserError(i.paid ? "Some of this invoice has been paid, so it can't be rejected." : `This invoice is ${i.status.toLowerCase()}.`);
  await c.tx.update(invoices).set({ status: "Rejected", rejectedAt: c.now, rejectionReason: reason, approvedAt: null }).where(eq(invoices.id, id));
  await onCase(c, i, (item) => flow.invoiceRejected(item, { at: c.now, by: c.by }, billed(i)));
  c.touched.invoices.add(id);
  await log(c, "invoice.rejected", i.number);
  return i;
}

/** Records money the landlord has paid from their own bank. PropertyOS never moves money. */
export async function addPayment(c: Ctx, id: string, input: { amount?: number; paidOn?: string; reference?: string }) {
  const i = await lockInvoice(c, id);
  if (i.status !== "Approved" && i.status !== "Partially paid") throw new UserError(i.status === "Paid" ? "This invoice is already paid." : "Approve the invoice before recording a payment.");
  const left = i.total - i.paid;
  const amount = input.amount === undefined ? left : toPence(input.amount);
  if (amount <= 0) throw new UserError("Enter an amount more than zero.");
  if (amount > left) throw new UserError(`Only £${toPounds(left).toFixed(2)} is left to pay on this invoice.`);
  const paidOn = input.paidOn ?? isoDate(c.now);
  if (paidOn > isoDate(c.now)) throw new UserError("The payment date is in the future.");
  await c.tx.insert(payments).values({ orgId: c.orgId, invoiceId: id, amount, paidOn, reference: input.reference, recordedBy: c.user.name });
  const done = amount === left;
  await c.tx.update(invoices).set({ paid: i.paid + amount, status: done ? "Paid" : "Partially paid", paidAt: done ? fromDateInput(paidOn) : null }).where(eq(invoices.id, id));
  await onCase(c, i, (item) => (done ? flow.invoicePaid(item, { at: c.now, by: c.by }, billed(i)) : flow.invoicePartPaid(item, { at: c.now, by: c.by }, billed(i), toPounds(amount))));
  c.touched.invoices.add(id);
  await log(c, "payment.recorded", i.number, `Amount ${toPounds(amount).toFixed(2)}`);
  return { invoice: i, done };
}

/** Takes back a payment that was recorded by mistake. */
export async function removePayment(c: Ctx, paymentId: string) {
  const [p] = await c.tx.select().from(payments).where(and(eq(payments.orgId, c.orgId), eq(payments.id, paymentId)));
  if (!p) throw notFound("That payment");
  const i = await lockInvoice(c, p.invoiceId);
  await c.tx.delete(payments).where(eq(payments.id, paymentId));
  const [{ paid }] = await c.tx.select({ paid: sql<number>`coalesce(sum(${payments.amount}), 0)::int` }).from(payments).where(eq(payments.invoiceId, i.id));
  await c.tx.update(invoices).set({ paid, paidAt: null, status: paid ? "Partially paid" : "Approved" }).where(eq(invoices.id, i.id));
  await onCase(c, i, (item) => flow.amend(item, { at: c.now, by: c.by }, {}, `Payment on invoice ${i.number} removed`));
  c.touched.invoices.add(i.id);
  await log(c, "payment.removed", i.number, `Amount ${toPounds(p.amount).toFixed(2)}`);
}

export async function supplierFromDirectory(tx: Tx, orgId: string, contractorId: string): Promise<Party> {
  const [k] = await tx.select().from(contractors).where(and(eq(contractors.orgId, orgId), eq(contractors.id, contractorId)));
  if (!k) throw notFound("That contractor");
  return { name: k.company, contact: k.name, email: k.email || undefined, phone: k.phone || undefined };
}
