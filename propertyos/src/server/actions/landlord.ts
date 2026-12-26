import "server-only";
import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { CERTIFICATES } from "@/lib/certificates";
import { formatShort, isoDate, money } from "@/lib/format";
import { isVatNumber, toPence } from "@/lib/invoice-math";
import {
  CASE_STATUSES, CATEGORIES, CONTRACTOR_STATUSES, DOCUMENT_CATEGORIES, MEMBER_ROLES, PRIORITIES, PROPERTY_TYPES, TENANCY_STATUSES, TRADES, VISIT_WINDOWS, type Contractor, type MaintenanceCase,
} from "@/lib/types";
import * as flow from "@/lib/workflow";
import { byRef, changeCase, createCase } from "../cases";
import { log, tellContractor, tellTenants, type Ctx } from "../context";
import { notFound, UserError } from "../errors";
import * as inp from "../input";
import { createInvite, type Invite } from "../invites";
import { addPayment, approveInvoice, billed, insertInvoice, lockInvoice, onCase, rejectInvoice, removePayment, supplierFromDirectory } from "../invoices";
import { need, type Permission } from "../permissions";
import { needRoomFor } from "../plan";
import { insertSample, removeSample } from "../sample";
import { cases, contractors, documents, files, invitations, invoices, memberships, organisations, properties, propertyDates, reviewedFindings, tenants, user } from "../schema";
import { loadContractors } from "../workspace";

export interface Done {
  message?: string;
  data?: unknown;
  /** Sent after the change is saved. The link is also returned, so it can be passed on another way. */
  invite?: Invite;
}
type Run<A extends unknown[]> = (c: Ctx, ...args: A) => Promise<Done | string | void>;
export interface Def<A extends unknown[] = unknown[]> {
  need: Permission;
  args: z.ZodType<A>;
  run: Run<A>;
  /** Still allowed when the subscription has lapsed. */
  evenIfLocked?: boolean;
}
const def = <T extends z.ZodType<unknown[]>>(need: Permission, args: T, run: Run<z.output<T>>, more?: { evenIfLocked: boolean }) => ({ need, args, run, ...more });

const step = (c: Ctx): flow.Step => ({ at: c.now, by: c.by });
const tenantPage = (id: string) => `/tenant/reports/${id}`;
const jobPage = (item: MaintenanceCase) => `/contractor/jobs/${item.key}`;

async function contractor(c: Ctx, id: string, takingWork = true): Promise<Contractor> {
  const [found] = z.uuid().safeParse(id).success ? await loadContractors(c.tx, c.orgId, [id]) : [];
  if (!found) throw notFound("That contractor");
  if (takingWork && found.archived) throw new UserError(`${found.company} has been removed from your directory.`);
  return found;
}

async function property(c: Ctx, id: string) {
  const [row] = await c.tx.select().from(properties).where(and(eq(properties.orgId, c.orgId), eq(properties.id, id)));
  if (!row) throw notFound("That property");
  return row;
}

/** What to say when a contractor has been asked something but does not use the portal. */
const reached = (told: number, k: Contractor, yes: string) => (told ? yes : `${yes.replace(/\.$/, "")}. ${k.company} is not on PropertyOS, so contact them yourself.`);

const offerJob = (c: Ctx, k: Contractor, item: MaintenanceCase, wantsPrice: boolean) =>
  tellContractor(c, k.id, {
    kind: "case", title: item.priority === "Urgent" ? `Urgent job: ${item.title}` : `New job: ${item.title}`, body: wantsPrice ? "The landlord would like a price from you." : "You have been given this job.", href: jobPage(item),
    lines: [`${item.priority} priority, ${item.category.toLowerCase()}.`, wantsPrice ? "Open the job to accept it and send a price, or say you can't take it." : "Open the job to accept it, or say you can't take it."], button: "Open the job",
  });

const propertyInput = z.object({
  address: inp.line(120, "The address"), city: inp.line(60, "The town or city"), postcode: inp.line(10, "The postcode").transform((p) => p.toUpperCase()), type: z.enum(PROPERTY_TYPES),
  bedrooms: z.int().min(0).max(50), bathrooms: z.int().min(0).max(50), rent: inp.pounds, tenancy: z.enum(TENANCY_STATUSES), occupants: z.int().min(0).max(50).optional(), deposit: inp.pounds.optional(),
  tenancyStart: inp.maybeDate, tenancyEnd: inp.maybeDate, boilerServiceDue: inp.maybeDate,
  /** Shortcut for the main tenant. More people can be added on the property's page. */
  tenant: z.object({ name: inp.name(100, "The tenant's name"), email: inp.maybeEmail, phone: inp.phone }).optional(),
});
const tenantInput = z.object({ name: inp.name(100, "The tenant's name"), email: inp.maybeEmail, phone: inp.phone });

async function moveOut(c: Ctx, propertyId: string, only?: string) {
  const gone = await c.tx.update(tenants).set({ movedOutAt: c.now }).where(and(eq(tenants.orgId, c.orgId), eq(tenants.propertyId, propertyId), isNull(tenants.movedOutAt), only ? eq(tenants.id, only) : undefined)).returning({ id: tenants.id });
  if (gone.length) await c.tx.update(invitations).set({ revokedAt: c.now }).where(and(eq(invitations.orgId, c.orgId), inArray(invitations.tenantId, gone.map((g) => g.id)), isNull(invitations.acceptedAt)));
  return gone.length;
}

const LAST_OWNER = "An account needs at least one owner. Make someone else an owner first.";
const otherOwners = async (c: Ctx, userId: string) => (await c.tx.select({ id: memberships.userId }).from(memberships).where(and(eq(memberships.orgId, c.orgId), eq(memberships.role, "owner"), ne(memberships.userId, userId))).for("update")).length;

export const landlordActions = {
  /* ── Properties ── */
  saveProperty: def("manage", z.tuple([propertyInput, inp.uuid.optional()]), async (c, input, id) => {
    const { tenant, ...p } = input;
    const row = { ...p, rent: toPence(p.rent), deposit: p.deposit === undefined ? null : toPence(p.deposit), occupants: p.occupants ?? null, tenancyStart: p.tenancyStart ?? null, tenancyEnd: p.tenancyEnd ?? null, boilerServiceDue: p.boilerServiceDue ?? null };
    let saved = id;
    if (id) {
      await property(c, id);
      await c.tx.update(properties).set(row).where(and(eq(properties.orgId, c.orgId), eq(properties.id, id)));
    } else {
      await needRoomFor(c.tx, c.orgId, "properties");
      [{ id: saved }] = await c.tx.insert(properties).values({ orgId: c.orgId, ...row }).returning({ id: properties.id });
    }
    if (p.tenancy === "Vacant") await moveOut(c, saved!);
    else if (tenant) {
      const [first] = await c.tx.select().from(tenants).where(and(eq(tenants.orgId, c.orgId), eq(tenants.propertyId, saved!), isNull(tenants.movedOutAt))).orderBy(asc(tenants.createdAt)).limit(1);
      const values = { name: tenant.name, email: tenant.email ?? null, phone: tenant.phone ?? null };
      if (first) await c.tx.update(tenants).set(values).where(eq(tenants.id, first.id));
      else await c.tx.insert(tenants).values({ orgId: c.orgId, propertyId: saved!, ...values });
    }
    c.touched.properties.add(saved!);
    await log(c, id ? "property.updated" : "property.added", p.address);
    return { message: id ? "Property updated" : `${p.address} added`, data: saved };
  }),
  deleteProperty: def("manage", z.tuple([inp.uuid, z.string()]), async (c, id, typed) => {
    const p = await property(c, id);
    if (typed.trim().toLowerCase() !== p.address.toLowerCase()) throw new UserError("Type the address exactly as shown to confirm.");
    const stored = await c.tx.select({ key: files.storageKey }).from(files).where(and(eq(files.orgId, c.orgId), sql`(${files.propertyId} = ${id} or ${files.caseId} in (select id from cases where property_id = ${id}))`));
    c.orphans.push(...stored.map((f) => f.key));
    const refs = await c.tx.select({ ref: cases.ref }).from(cases).where(and(eq(cases.orgId, c.orgId), eq(cases.propertyId, id)));
    await c.tx.delete(documents).where(and(eq(documents.orgId, c.orgId), eq(documents.propertyId, id)));
    await c.tx.delete(properties).where(and(eq(properties.orgId, c.orgId), eq(properties.id, id)));
    c.removed.properties.push(id);
    c.removed.cases.push(...refs.map((r) => `PM-${r.ref}`));
    await log(c, "property.deleted", p.address, `${refs.length} cases deleted with it`);
    return `${p.address} deleted`;
  }),
  addPropertyDate: def("work", z.tuple([inp.uuid, inp.line(80, "The label"), inp.date]), async (c, id, label, date) => {
    await property(c, id);
    await c.tx.insert(propertyDates).values({ orgId: c.orgId, propertyId: id, label, date });
    c.touched.properties.add(id);
    return "Date added";
  }),
  removePropertyDate: def("work", z.tuple([inp.uuid, inp.uuid]), async (c, id, dateId) => {
    await c.tx.delete(propertyDates).where(and(eq(propertyDates.orgId, c.orgId), eq(propertyDates.propertyId, id), eq(propertyDates.id, dateId)));
    c.touched.properties.add(id);
    return "Date removed";
  }),
  toggleCertificate: def("work", z.tuple([inp.uuid, z.enum(DOCUMENT_CATEGORIES)]), async (c, id, kind) => {
    const p = await property(c, id);
    const off = p.notNeeded.includes(kind);
    await c.tx.update(properties).set({ notNeeded: off ? p.notNeeded.filter((k) => k !== kind) : [...p.notNeeded, kind] }).where(eq(properties.id, id));
    c.touched.properties.add(id);
    await log(c, off ? "certificate.needed" : "certificate.not_needed", p.address, kind);
    return off ? "Marked as needed" : "Marked as not needed";
  }),
  toggleFinding: def("work", z.tuple([z.string().min(1).max(200)]), async (c, id) => {
    const gone = await c.tx.delete(reviewedFindings).where(and(eq(reviewedFindings.orgId, c.orgId), eq(reviewedFindings.findingId, id))).returning();
    if (!gone.length) await c.tx.insert(reviewedFindings).values({ orgId: c.orgId, findingId: id });
    c.touched.findings = true;
    return gone.length ? "Moved back to review" : "Marked as reviewed";
  }),

  /* ── Tenants ── */
  saveTenant: def("manage", z.tuple([inp.uuid, tenantInput, inp.uuid.optional()]), async (c, propertyId, input, id) => {
    const p = await property(c, propertyId);
    if (p.tenancy === "Vacant") throw new UserError("Mark the property as let before adding a tenant.");
    const values = { name: input.name, email: input.email ?? null, phone: input.phone ?? null };
    if (id) {
      const [row] = await c.tx.update(tenants).set(values).where(and(eq(tenants.orgId, c.orgId), eq(tenants.id, id), eq(tenants.propertyId, propertyId))).returning();
      if (!row) throw notFound("That tenant");
    } else await c.tx.insert(tenants).values({ orgId: c.orgId, propertyId, ...values });
    c.touched.properties.add(propertyId);
    return id ? "Tenant updated" : `${input.name} added`;
  }),
  moveOutTenant: def("manage", z.tuple([inp.uuid]), async (c, id) => {
    const [t] = await c.tx.select().from(tenants).where(and(eq(tenants.orgId, c.orgId), eq(tenants.id, id)));
    if (!t) throw notFound("That tenant");
    await moveOut(c, t.propertyId, id);
    c.touched.properties.add(t.propertyId);
    await log(c, "tenant.moved_out", t.name);
    return `${t.name} removed. They can no longer see this property.`;
  }),
  inviteTenant: def("manage", z.tuple([inp.uuid]), async (c, id) => {
    const [t] = await c.tx.select().from(tenants).where(and(eq(tenants.orgId, c.orgId), eq(tenants.id, id), isNull(tenants.movedOutAt)));
    if (!t) throw notFound("That tenant");
    if (t.userId) throw new UserError(`${t.name} already uses the tenant portal.`);
    if (!t.email) throw new UserError("Add an email address for this tenant first.");
    c.touched.properties.add(t.propertyId);
    await log(c, "invite.sent.tenant", t.name);
    return { invite: await createInvite(c, { type: "tenant", email: t.email, tenantId: id, name: t.name }) };
  }),

  /* ── Contractors ── */
  saveContractor: def("manage", z.tuple([z.object({ company: inp.name(120, "The company name"), name: inp.name(100, "The contact name"), trade: z.enum(TRADES), phone: inp.phone, email: inp.maybeEmail, area: inp.line(160, "The area"), status: z.enum(CONTRACTOR_STATUSES) }), inp.uuid.optional()]), async (c, input, id) => {
    const values = { ...input, phone: input.phone ?? "", email: input.email ?? "" };
    let saved = id;
    if (id) {
      await contractor(c, id);
      await c.tx.update(contractors).set(values).where(and(eq(contractors.orgId, c.orgId), eq(contractors.id, id)));
    } else [{ id: saved }] = await c.tx.insert(contractors).values({ orgId: c.orgId, ...values }).returning({ id: contractors.id });
    c.touched.contractors.add(saved!);
    await log(c, id ? "contractor.updated" : "contractor.added", input.company);
    return { message: id ? "Contractor updated" : `${input.company} added`, data: saved };
  }),
  removeContractor: def("manage", z.tuple([inp.uuid]), async (c, id) => {
    const k = await contractor(c, id, false);
    const mine = and(eq(cases.orgId, c.orgId), eq(cases.contractorId, id));
    const open = await c.tx.select({ id: cases.id }).from(cases).where(and(mine, ne(cases.status, "Completed")));
    if (open.length) throw new UserError(`${k.company} still has ${open.length === 1 ? "an open job" : `${open.length} open jobs`}. Finish or reassign ${open.length === 1 ? "it" : "them"} first.`);
    // Past jobs, prices and invoices keep pointing at the record, so it is hidden rather than deleted. Portal access ends now.
    await c.tx.update(contractors).set({ archivedAt: c.now, businessId: null }).where(and(eq(contractors.orgId, c.orgId), eq(contractors.id, id)));
    c.touched.contractors.add(id);
    await log(c, "contractor.removed", k.company);
    return `${k.company} removed`;
  }),
  inviteContractor: def("manage", z.tuple([inp.uuid]), async (c, id) => {
    const k = await contractor(c, id);
    if (k.access === "active") throw new UserError(`${k.company} already uses the contractor portal.`);
    if (!k.email) throw new UserError("Add an email address for this contractor first.");
    c.touched.contractors.add(id);
    await log(c, "invite.sent.contractor", k.company);
    return { invite: await createInvite(c, { type: "contractor", email: k.email.toLowerCase(), contractorId: id, name: k.name }) };
  }),

  /* ── Cases ── */
  addCase: def("work", z.tuple([inp.report.extend({ propertyId: inp.uuid, estimate: inp.pounds.optional(), fromFinding: z.string().max(200).optional(), renews: z.enum(DOCUMENT_CATEGORIES).optional() })]), async (c, input) => {
    await property(c, input.propertyId);
    const item = await createCase(c, (id, key) => flow.opened({ ...input, reportedBy: "landlord", id, key, photos: [], reportedAt: c.now }, step(c)));
    await log(c, "case.created", item.id);
    return { message: `${item.id} created`, data: item.id };
  }),
  editCase: def("work", z.tuple([inp.caseRef, inp.report.pick({ title: true, description: true, area: true, category: true })]), async (c, id, input) => {
    const { before, changed } = await changeCase(c, byRef(id), (item) => {
      const now = { title: item.title, description: item.description, area: item.area, category: item.category };
      return JSON.stringify(now) === JSON.stringify(input) ? item : flow.amend(item, step(c), input, "Details edited");
    });
    if (changed && before.title !== input.title) for (const i of await c.tx.update(invoices).set({ description: input.title }).where(and(eq(invoices.orgId, c.orgId), eq(invoices.caseId, before.key))).returning({ id: invoices.id })) c.touched.invoices.add(i.id);
    return changed ? "Case updated" : undefined;
  }),
  deleteCase: def("manage", z.tuple([inp.caseRef]), async (c, id) => {
    const [row] = await c.tx.select().from(cases).where(and(eq(cases.orgId, c.orgId), byRef(id)));
    if (!row) throw notFound("That case");
    const [bill] = await c.tx.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.orgId, c.orgId), eq(invoices.caseId, row.id))).limit(1);
    if (bill) throw new UserError("This case has an invoice, so it needs to be kept for your records.");
    c.orphans.push(...(await c.tx.select({ key: files.storageKey }).from(files).where(and(eq(files.orgId, c.orgId), eq(files.caseId, row.id)))).map((f) => f.key));
    await c.tx.delete(cases).where(eq(cases.id, row.id));
    c.removed.cases.push(id);
    await log(c, "case.deleted", id, row.title);
    return `${id} deleted`;
  }),
  setStatus: def("work", z.tuple([inp.caseRef, z.enum(CASE_STATUSES)]), async (c, id, status) => {
    const list = await loadContractors(c.tx, c.orgId);
    const { before, after, changed } = await changeCase(c, byRef(id), (item) => {
      // Moving a case to Approved approves the price waiting on it, which is a spending decision.
      if (status === "Approved" && flow.pendingQuotes(item).length) throw new UserError("Approve or decline the quotation on this case instead.");
      // Going back before that point takes back an approval, so it needs the same permission as giving one.
      if (flow.approvedQuote(item) && CASE_STATUSES.indexOf(status) < CASE_STATUSES.indexOf("Approved")) need(c.role ?? "viewer", "spend");
      return flow.changeStatus(item, step(c), status, list);
    });
    if (!changed) return;
    await log(c, "case.status", id, `${before.status} to ${status}`);
    if (status === "Completed") {
      await tellTenants(c, after.propertyId, { kind: "case", title: "Your repair is finished", body: `${after.title}. Let your landlord know if it is fixed.`, href: tenantPage(id), button: "Tell us if it is fixed" });
      return "Repair completed";
    }
    return `${id} moved to ${status}`;
  }),
  setPriority: def("work", z.tuple([inp.caseRef, z.enum(PRIORITIES)]), async (c, id, priority) => {
    const { changed } = await changeCase(c, byRef(id), (item) => (item.priority === priority ? item : flow.amend(item, step(c), { priority }, `Priority changed from ${item.priority} to ${priority}`)));
    return changed ? `Priority set to ${priority}` : undefined;
  }),
  setCategory: def("work", z.tuple([inp.caseRef, z.enum(CATEGORIES)]), async (c, id, category) => {
    const { changed } = await changeCase(c, byRef(id), (item) => (item.category === category ? item : flow.amend(item, step(c), { category }, `Category changed from ${item.category} to ${category}`)));
    return changed ? `Category set to ${category}` : undefined;
  }),
  setEstimate: def("work", z.tuple([inp.caseRef, inp.pounds.optional()]), async (c, id, estimate) => {
    const { changed } = await changeCase(c, byRef(id), (item) => (item.estimate === estimate ? item : flow.amend(item, step(c), { estimate }, estimate === undefined ? "Estimate removed" : `Estimate set to ${money(estimate)}`)));
    return changed ? "Estimate updated" : undefined;
  }),
  assign: def("work", z.tuple([inp.caseRef, inp.uuid.optional()]), async (c, id, contractorId) => {
    const k = contractorId ? await contractor(c, contractorId) : undefined;
    const { before, after, changed } = await changeCase(c, byRef(id), (item) => {
      if (item.contractorId !== contractorId && flow.bookedVisit(item)) throw new UserError("A visit is booked. Move it to the new contractor, or cancel it, before changing who is assigned.");
      return flow.assign(item, step(c), k);
    });
    if (!changed) return;
    await log(c, "case.assigned", id, k?.company ?? "Nobody");
    if (before.contractorId) await tellContractor(c, before.contractorId, { kind: "case", title: `Job no longer needed: ${before.title}`, body: "The landlord has taken you off this job.", href: "/contractor" });
    return k ? reached(await offerJob(c, k, after, false), k, `${k.company} assigned`) : "Contractor removed";
  }),
  /** Assigns a contractor and asks them for a price in one step. */
  requestQuote: def("work", z.tuple([inp.caseRef, inp.uuid]), async (c, id, contractorId) => {
    const k = await contractor(c, contractorId);
    const { after, changed } = await changeCase(c, byRef(id), (item) => flow.askForQuote(flow.assign(item, step(c), k), step(c)));
    if (!changed) return;
    await log(c, "quote.requested", id, k.company);
    return reached(await offerJob(c, k, after, true), k, `${k.company} asked for a price`);
  }),
  renewCertificate: def("work", z.tuple([inp.uuid, z.enum(DOCUMENT_CATEGORIES), inp.uuid]), async (c, propertyId, kind, contractorId) => {
    const type = CERTIFICATES.find((t) => t.kind === kind);
    if (!type?.work) throw new UserError("Arrange this one with the provider, then add the new record.");
    const work = type.work;
    await property(c, propertyId);
    const [open] = await c.tx.select({ ref: cases.ref }).from(cases).where(and(eq(cases.orgId, c.orgId), eq(cases.propertyId, propertyId), eq(cases.renews, kind), ne(cases.status, "Completed")));
    if (open) throw new UserError(`PM-${open.ref} is already open for this renewal.`);
    const k = await contractor(c, contractorId);
    const item = await createCase(c, (id, key) => flow.askForQuote(flow.assign(flow.opened({ id, key, title: `Renew ${type.noun}`, description: `Arrange a new ${type.noun} and add it to Documents when it arrives.`, propertyId, category: work, area: "Whole home", priority: "High", reportedBy: "landlord", reportedAt: c.now, photos: [], renews: kind }, step(c)), step(c), k), step(c)));
    await log(c, "certificate.renewal", item.id, kind);
    return { message: reached(await offerJob(c, k, item, true), k, `${item.id} opened with ${k.company}`), data: item.id };
  }),
  addNote: def("work", z.tuple([inp.caseRef, inp.prose(2000, "The message"), z.enum(["tenant", "contractor", "private"])]), async (c, id, text, to) => {
    const { after } = await changeCase(c, byRef(id), (item) => {
      if (to !== "contractor") return flow.say(item, step(c), text, to === "tenant");
      if (!item.contractorId) throw new UserError("Assign a contractor before sending them a message.");
      return flow.sayToContractor(item, step(c), text, item.contractorId);
    });
    if (to === "private") return "Note added";
    const n = { kind: "case" as const, title: `Message about ${after.title.charAt(0).toLowerCase()}${after.title.slice(1)}`, body: text.slice(0, 140), lines: [text] };
    const told = to === "tenant" ? await tellTenants(c, after.propertyId, { ...n, href: tenantPage(id) }) : await tellContractor(c, after.contractorId, { ...n, href: jobPage(after) });
    return told ? "Message sent" : `Saved on the case. The ${to} does not use PropertyOS yet, so contact them another way.`;
  }),
  addQuote: def("work", z.tuple([inp.caseRef, inp.uuid, inp.price, inp.maybeProse(1000, "The note")]), async (c, id, contractorId, amount, notes) => {
    const k = await contractor(c, contractorId);
    await changeCase(c, byRef(id), (item) => {
      if (item.status === "Completed") throw new UserError("This repair is finished. Reopen it to add a quotation.");
      return flow.receiveQuote(item, step(c), k, amount, notes);
    });
    return "Quotation recorded";
  }),
  decideQuote: def("spend", z.tuple([inp.caseRef, inp.uuid, z.boolean()]), async (c, id, quoteId, approve) => {
    const list = await loadContractors(c.tx, c.orgId);
    let amount = 0;
    let from: string | undefined;
    const { after } = await changeCase(c, byRef(id), (item) => {
      const quote = item.quotes.find((q) => q.id === quoteId);
      if (!quote) throw notFound("That quotation");
      if (quote.status !== "Pending") throw new UserError(`That quotation has already been ${quote.status.toLowerCase()}.`);
      amount = quote.amount;
      from = quote.contractorId;
      return approve ? flow.approveQuote(item, step(c), quoteId, list.find((k) => k.id === quote.contractorId)) : flow.declineQuote(item, step(c), quoteId);
    });
    await log(c, approve ? "quote.approved" : "quote.declined", id, money(amount));
    const told = await tellContractor(c, from, { kind: "quote", title: `Quotation ${approve ? "approved" : "declined"}: ${after.title}`, body: approve ? `Your price of ${money(amount)} is approved. Suggest times you can come.` : `Your price of ${money(amount)} was not accepted.`, href: jobPage(after), button: "Open the job" });
    return `Quotation ${approve ? "approved" : "declined"}${told ? "" : ". Let the contractor know"}`;
  }),
  scheduleVisit: def("work", z.tuple([inp.caseRef, z.object({ contractorId: inp.uuid, date: inp.midday, window: z.enum(VISIT_WINDOWS) })]), async (c, id, visit) => {
    if (isoDate(visit.date) < isoDate(c.now)) throw new UserError("Choose today or a later date.");
    const k = await contractor(c, visit.contractorId);
    const { after } = await changeCase(c, byRef(id), (item) => {
      if (item.status === "Completed") throw new UserError("This repair is finished. Reopen it to book a visit.");
      return flow.bookVisit(item, step(c), k, visit.date, visit.window);
    });
    const when = `${formatShort(visit.date)}, ${visit.window}`;
    const tenant = await tellTenants(c, after.propertyId, { kind: "visit", title: `Visit booked: ${when}`, body: `${k.company} for ${after.title}. Please confirm you can be home.`, href: tenantPage(id), button: "Confirm the time" });
    const other = await tellContractor(c, k.id, { kind: "visit", title: `Visit booked: ${when}`, body: after.title, href: jobPage(after), button: "Open the job" });
    const left = [tenant ? "" : "the tenant", other ? "" : k.company].filter(Boolean);
    return left.length ? `Visit booked. Tell ${left.join(" and ")} yourself.` : "Visit booked";
  }),
  cancelVisit: def("work", z.tuple([inp.caseRef]), async (c, id) => {
    const { before, after, changed } = await changeCase(c, byRef(id), (item) => flow.cancelVisit(item, step(c)));
    if (!changed) return;
    const when = formatShort(flow.bookedVisit(before)!.date);
    await tellTenants(c, after.propertyId, { kind: "visit", title: `Visit on ${when} cancelled`, body: after.title, href: tenantPage(id) });
    await tellContractor(c, after.contractorId, { kind: "visit", title: `Visit on ${when} cancelled`, body: after.title, href: jobPage(after) });
    return "Visit cancelled";
  }),
  removePhoto: def("work", z.tuple([inp.uuid]), async (c, id) => {
    const [f] = await c.tx.delete(files).where(and(eq(files.orgId, c.orgId), eq(files.id, id), inArray(files.kind, ["case_photo", "property_photo"]))).returning();
    if (!f) throw notFound("That photo");
    c.orphans.push(f.storageKey);
    if (f.caseId) c.touched.cases.add(f.caseId);
    if (f.propertyId) c.touched.properties.add(f.propertyId);
    return "Photo removed";
  }),

  /* ── Invoices ── */
  recordInvoice: def("work", z.tuple([inp.caseRef, inp.invoice.extend({ contractorId: inp.uuid, number: inp.maybeLine(40, "The invoice number"), supplierVatNumber: inp.maybeLine(20) })]), async (c, id, input) => {
    const [item] = await c.tx.select().from(cases).where(and(eq(cases.orgId, c.orgId), byRef(id)));
    if (!item) throw notFound("That case");
    if (input.supplierVatNumber && !isVatNumber(input.supplierVatNumber)) throw new UserError("That VAT number doesn't look right. It should be 9 digits, with or without GB.");
    const supplier = { ...(await supplierFromDirectory(c.tx, c.orgId, input.contractorId)), vatNumber: input.supplierVatNumber };
    const [{ n }] = await c.tx.select({ n: sql<number>`count(*)::int` }).from(invoices).where(and(eq(invoices.orgId, c.orgId), eq(invoices.caseId, item.id)));
    const row = await insertInvoice(c, item.id, input.contractorId, { ...input, number: input.number ?? `${id}-${n + 1}` }, { supplier, status: "Awaiting approval" });
    await onCase(c, row, (x) => flow.invoiceReceived(x, { at: c.now, by: supplier.name }, billed(row)));
    await log(c, "invoice.recorded", row.number);
    return { message: `Invoice ${row.number} recorded, ready to approve`, data: row.id };
  }),
  noCharge: def("spend", z.tuple([inp.caseRef]), async (c, id) => {
    await changeCase(c, byRef(id), (item) => (item.noCharge || item.status !== "Completed" ? item : flow.markNoCharge(item, step(c))));
    return "Closed with no charge";
  }),
  approveInvoice: def("spend", z.tuple([inp.uuid]), async (c, id) => {
    const i = await approveInvoice(c, id);
    await tellContractor(c, i.contractorId, { kind: "invoice", title: `Invoice ${i.number} approved`, body: `${i.description}. It is due by ${formatShort(`${i.dueOn}T12:00:00Z`)}.`, href: `/contractor/invoices/${id}` });
    return `Invoice ${i.number} approved for payment`;
  }),
  rejectInvoice: def("spend", z.tuple([inp.uuid, inp.prose(500, "The reason")]), async (c, id, reason) => {
    const i = await rejectInvoice(c, id, reason);
    const told = await tellContractor(c, i.contractorId, { kind: "invoice", title: `Invoice ${i.number} was not accepted`, body: reason, href: `/contractor/invoices/${id}` });
    return `Invoice ${i.number} rejected${told ? "" : ". Let the supplier know"}`;
  }),
  payInvoice: def("spend", z.tuple([inp.uuid, z.object({ amount: inp.price.optional(), paidOn: inp.maybeDate, reference: inp.maybeLine(60, "The reference") }).optional()]), async (c, id, input) => {
    const { invoice: i, done } = await addPayment(c, id, input ?? {});
    await tellContractor(c, i.contractorId, { kind: "invoice", title: `Invoice ${i.number} ${done ? "marked as paid" : "part paid"}`, body: `${i.description}. The landlord has recorded a payment.`, href: `/contractor/invoices/${id}` });
    return done ? `Invoice ${i.number} marked as paid` : "Payment recorded";
  }),
  removePayment: def("spend", z.tuple([inp.uuid]), async (c, id) => {
    await removePayment(c, id);
    return "Payment removed";
  }),
  /** Contractors' submitted invoices show as "Awaiting approval" once someone has opened them. */
  seenInvoice: def("work", z.tuple([inp.uuid]), async (c, id) => {
    const i = await lockInvoice(c, id);
    if (i.status !== "Submitted") return;
    await c.tx.update(invoices).set({ status: "Awaiting approval" }).where(eq(invoices.id, id));
    c.touched.invoices.add(id);
  }, { evenIfLocked: true }),

  /* ── Documents ── */
  editDocument: def("work", z.tuple([inp.uuid, inp.documentDetails]), async (c, id, input) => {
    const [d] = await c.tx.update(documents).set({ ...input, expiresAt: input.expiresAt ?? null }).where(and(eq(documents.orgId, c.orgId), eq(documents.id, id))).returning();
    if (!d) throw notFound("That document");
    c.touched.documents.add(id);
    await log(c, "document.updated", d.name, `Tenant ${d.sharedWithTenant ? "can" : "can't"} see it, contractors ${d.sharedWithContractors ? "can" : "can't"}`);
    return "Document updated";
  }),
  removeDocument: def("work", z.tuple([inp.uuid]), async (c, id) => {
    const [d] = await c.tx.delete(documents).where(and(eq(documents.orgId, c.orgId), eq(documents.id, id))).returning();
    if (!d) throw notFound("That document");
    if (d.fileId) {
      const [f] = await c.tx.delete(files).where(and(eq(files.orgId, c.orgId), eq(files.id, d.fileId))).returning({ key: files.storageKey });
      if (f) c.orphans.push(f.key);
    }
    c.removed.documents.push(id);
    await log(c, "document.removed", d.name);
    return "Document removed";
  }),

  /* ── Account ── */
  addSampleData: def("own", z.tuple([]), async (c) => {
    await insertSample(c);
    await log(c, "sample.added");
    return "Sample data added";
  }),
  removeSampleData: def("own", z.tuple([]), async (c) => {
    await removeSample(c);
    await log(c, "sample.removed");
    return "Sample data removed";
  }),
  saveAccount: def("own", z.tuple([z.object({ name: inp.name(100, "The account name"), billingName: inp.maybeLine(120), address: inp.maybeProse(300, "The address"), email: inp.maybeEmail, phone: inp.phone, vatNumber: inp.maybeLine(20) })]), async (c, input) => {
    if (input.vatNumber && !isVatNumber(input.vatNumber)) throw new UserError("That VAT number doesn't look right. It should be 9 digits, with or without GB.");
    await c.tx.update(organisations).set({ name: input.name, billingName: input.billingName ?? null, address: input.address ?? null, email: input.email ?? null, phone: input.phone ?? null, vatNumber: input.vatNumber ?? null }).where(eq(organisations.id, c.orgId));
    await log(c, "account.updated");
    return "Account details saved";
  }),
  saveRetention: def("own", z.tuple([z.object({ keepFormerTenants: z.union([z.literal(6), z.literal(12), z.literal(24), z.literal(72), z.null()]), keepCasePhotos: z.union([z.literal(12), z.literal(24), z.literal(72), z.null()]) })]), async (c, input) => {
    await c.tx.update(organisations).set(input).where(eq(organisations.id, c.orgId));
    await log(c, "retention.updated", undefined, `Former tenants ${input.keepFormerTenants ?? "no limit"}, photos ${input.keepCasePhotos ?? "no limit"} (months)`);
    return "Retention settings saved";
  }),
  inviteMember: def("own", z.tuple([inp.email, z.enum(MEMBER_ROLES)]), async (c, email, role) => {
    const [already] = await c.tx.select({ id: user.id }).from(memberships).innerJoin(user, eq(user.id, memberships.userId)).where(and(eq(memberships.orgId, c.orgId), eq(user.email, email)));
    if (already) throw new UserError("That person is already on your team.");
    await c.tx.update(invitations).set({ revokedAt: c.now }).where(and(eq(invitations.orgId, c.orgId), eq(invitations.type, "team"), eq(invitations.email, email), isNull(invitations.acceptedAt)));
    await needRoomFor(c.tx, c.orgId, "members");
    await log(c, "invite.sent.team", undefined, role);
    return { invite: await createInvite(c, { type: "team", email, role }) };
  }),
  revokeInvite: def("own", z.tuple([inp.uuid]), async (c, id) => {
    await c.tx.update(invitations).set({ revokedAt: c.now }).where(and(eq(invitations.orgId, c.orgId), eq(invitations.id, id), isNull(invitations.acceptedAt)));
    return "Invitation cancelled";
  }),
  setMemberRole: def("own", z.tuple([z.string().min(1).max(64), z.enum(MEMBER_ROLES)]), async (c, userId, role) => {
    if (role !== "owner" && !(await otherOwners(c, userId))) throw new UserError(LAST_OWNER);
    const [row] = await c.tx.update(memberships).set({ role }).where(and(eq(memberships.orgId, c.orgId), eq(memberships.userId, userId))).returning();
    if (!row) throw notFound("That person");
    await log(c, "member.role", undefined, role);
    return "Role changed";
  }),
  removeMember: def("own", z.tuple([z.string().min(1).max(64)]), async (c, userId) => {
    if (!(await otherOwners(c, userId))) throw new UserError(LAST_OWNER);
    const gone = await c.tx.delete(memberships).where(and(eq(memberships.orgId, c.orgId), eq(memberships.userId, userId))).returning({ id: memberships.userId });
    if (!gone.length) throw notFound("That person");
    await log(c, "member.removed");
    return "Removed from your team";
  }),
};

export type LandlordActions = typeof landlordActions;
