import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { Zip, ZipDeflate, ZipPassThrough, strToU8 } from "fflate";
import { toCsv } from "@/lib/csv";
import { isoDate } from "@/lib/format";
import { fullAddress, invoiceState, owed } from "@/lib/selectors";
import { audit } from "./audit";
import { loadCases } from "./cases";
import { db, scoped } from "./db";
import { explain, forbidden } from "./errors";
import { getFile } from "./files";
import { invoiceDetail, loadInvoices } from "./invoices";
import { businesses, cases, caseEvents, contactMessages, files, notifications, organisations, session, tenants, user } from "./schema";
import type { Actor } from "./session";
import { loadBusinessInvoices } from "./actions/contractor";
import { loadContractors, loadDocuments, loadProperties } from "./workspace";

const day = (iso?: string) => (iso ? isoDate(iso) : "");

/** Every record in a landlord account, as spreadsheets and as complete data, with the stored files. Sent as it is made, so a large account does not fill the server's memory. */
export async function exportAccount(orgId: string, actor: Actor): Promise<ReadableStream<Uint8Array>> {
  if (!actor.memberships.some((m) => m.orgId === orgId && m.role === "owner" && !m.suspended)) throw forbidden("Only the account owner can download the account's data.");
  const data = await scoped(orgId, async (tx) => {
    const [org] = await tx.select().from(organisations).where(eq(organisations.id, orgId));
    const list = await loadInvoices(tx, orgId);
    const details = [];
    for (const i of list) details.push(await invoiceDetail(tx, orgId, i.id, () => true));
    return {
      org,
      properties: await loadProperties(tx, orgId), contractors: await loadContractors(tx, orgId), documents: await loadDocuments(tx, orgId), cases: await loadCases(tx, eq(cases.orgId, orgId)), invoices: details,
      formerTenants: await tx.select({ name: tenants.name, email: tenants.email, phone: tenants.phone, propertyId: tenants.propertyId, movedOutAt: tenants.movedOutAt }).from(tenants).where(sql`${tenants.orgId} = ${orgId} and ${tenants.movedOutAt} is not null`),
      files: await tx.select().from(files).where(eq(files.orgId, orgId)).orderBy(asc(files.createdAt)),
    };
  });
  await audit(db, { orgId, userId: actor.id, actor: actor.name, action: "export.account" });

  const now = new Date().toISOString();
  const where = new Map(data.properties.map((p) => [p.id, fullAddress(p)]));
  const firm = new Map(data.contractors.map((k) => [k.id, k.company]));
  const { org } = data;
  const texts: [string, string][] = [
    ["Read me first.txt", `Everything held for ${org.name} in PropertyOS on ${isoDate(now)}.\r\n\r\nThe spreadsheets open in Excel, Numbers or Google Sheets.\r\nrecords.json holds the complete records, including messages and history, for moving to another system.\r\nFiles holds your documents and photos.\r\n\r\nThis contains personal details about your tenants. Keep it somewhere safe and delete it when you no longer need it.\r\n`],
    ["Properties.csv", toCsv([["Address", "City", "Postcode", "Type", "Bedrooms", "Bathrooms", "Rent (GBP a month)", "Tenancy", "Tenants", "Tenancy started", "Managed since"], ...data.properties.map((p) => [p.address, p.city, p.postcode, p.type, p.bedrooms, p.bathrooms, p.rent.toFixed(2), p.tenancy, p.tenants.map((t) => t.name).join(", "), day(p.tenancyStart), day(p.managedSince)])])],
    ["Repairs.csv", toCsv([["Reference", "Property", "Title", "Description", "Category", "Priority", "Status", "Reported", "Completed", "Contractor"], ...data.cases.map((c) => [c.id, where.get(c.propertyId), c.title, c.description, c.category, c.priority, c.status, day(c.reportedAt), day(c.completedAt), firm.get(c.contractorId ?? "")])])],
    ["Invoices.csv", toCsv([["Invoice", "Status", "Supplier", "Property", "Repair", "Invoice date", "Due", "Paid on", "Net (GBP)", "VAT (GBP)", "Total (GBP)", "Paid (GBP)", "Left to pay (GBP)"], ...data.invoices.map((i) => [i.number, invoiceState(i, now), i.supplier.name, i.place, i.caseId, i.issuedOn, day(i.dueAt), day(i.paidAt), i.net.toFixed(2), i.vat.toFixed(2), i.amount.toFixed(2), i.paidAmount.toFixed(2), i.status === "Rejected" ? "0.00" : owed(i).toFixed(2)])])],
    ["Contractors.csv", toCsv([["Company", "Contact", "Trade", "Phone", "Email", "Area"], ...data.contractors.map((k) => [k.company, k.name, k.trade, k.phone, k.email, k.area])])],
    ["records.json", JSON.stringify({ exportedAt: now, account: { name: org.name, billingName: org.billingName, address: org.address, email: org.email, phone: org.phone, vatNumber: org.vatNumber }, properties: data.properties, formerTenants: data.formerTenants, contractors: data.contractors, repairs: data.cases, invoices: data.invoices, documents: data.documents }, null, 2)],
  ];

  let next = 0;
  let zip: Zip;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      zip = new Zip((error, chunk, final) => {
        if (error) return controller.error(error);
        controller.enqueue(chunk);
        if (final) controller.close();
      });
      for (const [name, text] of texts) {
        const entry = new ZipDeflate(name, { level: 6 });
        zip.add(entry);
        entry.push(strToU8(text), true);
      }
    },
    async pull() {
      const f = data.files[next++];
      if (!f) return void (next === data.files.length + 1 && zip.end());
      const folder = f.kind === "document" ? "Documents" : f.kind === "property_photo" ? "Property photos" : "Repair photos";
      const safe = f.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-");
      try {
        const body = await getFile(f.storageKey);
        // Photos and PDFs are already compressed.
        const entry = new ZipPassThrough(`Files/${folder}/${isoDate(new Date(f.createdAt).toISOString())} ${f.id.slice(0, 8)} ${safe}`);
        zip.add(entry);
        entry.push(new Uint8Array(body), true);
      } catch (e) {
        explain(e, "export.file");
        const entry = new ZipPassThrough(`Files/${folder}/MISSING ${f.id.slice(0, 8)} ${safe}.txt`);
        zip.add(entry);
        entry.push(strToU8("This file could not be read when the export was made. Please try again, or contact support."), true);
      }
    },
  });
}

/** What PropertyOS holds about one person, for a request to see their own data. */
export async function exportPerson(actor: Actor) {
  const [me] = await db.select({ name: user.name, email: user.email, phone: user.phone, kind: user.kind, registeredAt: user.createdAt, termsAcceptedAt: user.termsAcceptedAt, twoStepSignIn: user.twoFactorEnabled, mutedEmails: user.mutedEmails }).from(user).where(eq(user.id, actor.id));
  const homes = [];
  for (const t of actor.tenancies) {
    homes.push(
      await scoped(t.orgId, async (tx) => {
        const [record] = await tx.select({ name: tenants.name, email: tenants.email, phone: tenants.phone, since: tenants.createdAt }).from(tenants).where(eq(tenants.id, t.id));
        const [org] = await tx.select({ name: organisations.name }).from(organisations).where(eq(organisations.id, t.orgId));
        const reports = await tx.select({ id: cases.id, reference: sql<string>`'PM-' || ${cases.ref}`, title: cases.title, description: cases.description, status: cases.status, reportedAt: cases.reportedAt, availability: cases.availability }).from(cases).where(eq(cases.tenantId, t.id));
        const messages = await tx.select({ repair: sql<string>`'PM-' || ${cases.ref}`, at: caseEvents.at, author: caseEvents.author, text: caseEvents.text }).from(caseEvents).innerJoin(cases, eq(cases.id, caseEvents.caseId)).where(sql`${cases.tenantId} = ${t.id} and ${caseEvents.tenantVisible}`).orderBy(asc(caseEvents.at));
        return { landlord: org?.name, record, reports, messages };
      }),
    );
  }
  return {
    exportedAt: new Date().toISOString(),
    person: me,
    signedInSessions: await db.select({ startedAt: session.createdAt, expiresAt: session.expiresAt }).from(session).where(eq(session.userId, actor.id)),
    teams: actor.memberships.map((m) => ({ account: m.name, role: m.role })),
    homes,
    business: actor.business ? { details: (await db.select().from(businesses).where(eq(businesses.id, actor.business.id)))[0], invoices: await loadBusinessInvoices(actor.business.id) } : undefined,
    notifications: await db.select({ title: notifications.title, body: notifications.body, at: notifications.at, readAt: notifications.readAt }).from(notifications).where(eq(notifications.userId, actor.id)).orderBy(asc(notifications.at)),
    contactFormMessages: await db.select({ topic: contactMessages.topic, message: contactMessages.message, sentAt: contactMessages.createdAt }).from(contactMessages).where(eq(contactMessages.email, actor.email)),
  };
}

