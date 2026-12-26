import "server-only";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { toPounds } from "@/lib/invoice-math";
import type { Contractor, Invoice, MaintenanceCase, Notification, Property, PropertyDocument, Workspace } from "@/lib/types";
import { day, fileUrl, iso, loadCases } from "./cases";
import type { Ctx } from "./context";
import { db, scoped, type Tx } from "./db";
import { emailReady } from "./env";
import { loadInvoices } from "./invoices";
import { lockReason, subscriptionOf } from "./plan";
import { businesses, cases, contractors, documents, files, invitations, notifications, properties, propertyDates, reviewedFindings, tenants } from "./schema";
import { activeMembership, areasOf, type Actor } from "./session";

const among = (col: Parameters<typeof inArray>[0], ids?: string[]) => (ids ? inArray(col, ids) : undefined);

async function pendingInvites(tx: Tx, orgId: string) {
  const rows = await tx.select({ tenantId: invitations.tenantId, contractorId: invitations.contractorId }).from(invitations).where(and(eq(invitations.orgId, orgId), isNull(invitations.acceptedAt), isNull(invitations.revokedAt), sql`${invitations.expiresAt} > now()`));
  return new Set(rows.flatMap((r) => [r.tenantId, r.contractorId]));
}

export async function loadProperties(tx: Tx, orgId: string, ids?: string[]): Promise<Property[]> {
  const rows = await tx.select().from(properties).where(and(eq(properties.orgId, orgId), among(properties.id, ids))).orderBy(asc(properties.createdAt), asc(properties.address));
  if (!rows.length) return [];
  const dates = await tx.select().from(propertyDates).where(and(eq(propertyDates.orgId, orgId), among(propertyDates.propertyId, ids))).orderBy(asc(propertyDates.date));
  const people = await tx.select().from(tenants).where(and(eq(tenants.orgId, orgId), isNull(tenants.movedOutAt), among(tenants.propertyId, ids))).orderBy(asc(tenants.createdAt));
  const photos = await tx.select({ id: files.id, name: files.name, propertyId: files.propertyId }).from(files).where(and(eq(files.orgId, orgId), eq(files.kind, "property_photo"), among(files.propertyId, ids))).orderBy(asc(files.createdAt));
  const invited = await pendingInvites(tx, orgId);
  return rows.map((p) => {
    const mine = people.filter((t) => t.propertyId === p.id).map((t) => ({ id: t.id, name: t.name, email: t.email ?? undefined, phone: t.phone ?? undefined, access: t.userId ? ("active" as const) : invited.has(t.id) ? ("invited" as const) : ("none" as const) }));
    return {
      id: p.id, address: p.address, city: p.city, postcode: p.postcode, type: p.type, bedrooms: p.bedrooms, bathrooms: p.bathrooms, rent: toPounds(p.rent), tenancy: p.tenancy,
      tenants: mine, tenantName: mine[0]?.name, tenantEmail: mine[0]?.email, tenantPhone: mine[0]?.phone, occupants: p.occupants ?? undefined, deposit: p.deposit === null ? undefined : toPounds(p.deposit),
      tenancyStart: day(p.tenancyStart), tenancyEnd: day(p.tenancyEnd), boilerServiceDue: day(p.boilerServiceDue), managedSince: iso(p.managedSince), notNeeded: p.notNeeded, sample: p.sample || undefined,
      photos: photos.filter((f) => f.propertyId === p.id).map((f) => ({ id: f.id, name: f.name, url: fileUrl(f.id) })),
      dates: dates.filter((d) => d.propertyId === p.id).map((d) => ({ id: d.id, label: d.label, date: day(d.date)! })),
    };
  });
}

export async function loadContractors(tx: Tx, orgId: string, ids?: string[]): Promise<Contractor[]> {
  const rows = await tx.select({ c: contractors, vat: businesses.vatNumber }).from(contractors).leftJoin(businesses, eq(businesses.id, contractors.businessId)).where(and(eq(contractors.orgId, orgId), among(contractors.id, ids))).orderBy(asc(contractors.company));
  const invited = await pendingInvites(tx, orgId);
  return rows.map(({ c, vat }) => ({
    id: c.id, name: c.name, company: c.company, trade: c.trade, phone: c.phone, email: c.email, area: c.area, status: c.archivedAt ? "Not taking work" : c.status, archived: Boolean(c.archivedAt) || undefined,
    access: c.businessId ? "active" : invited.has(c.id) ? "invited" : "none", vatNumber: vat ?? undefined, sample: c.sample || undefined,
  }));
}

export async function loadDocuments(tx: Tx, orgId: string, ids?: string[]): Promise<PropertyDocument[]> {
  const rows = await tx.select({ d: documents, size: files.size, mime: files.mime }).from(documents).leftJoin(files, eq(files.id, documents.fileId)).where(and(eq(documents.orgId, orgId), among(documents.id, ids))).orderBy(desc(documents.uploadedAt));
  return rows.map(({ d, size, mime }) => ({
    id: d.id, name: d.name, propertyId: d.propertyId, category: d.category, uploadedAt: iso(d.uploadedAt), expiresAt: day(d.expiresAt), sizeKb: size ? size / 1024 : 0, url: d.fileId ? fileUrl(d.fileId) : undefined, mime: mime ?? undefined,
    sharedWithTenant: d.sharedWithTenant, sharedWithContractors: d.sharedWithContractors,
  }));
}

/** A person's own notifications for one part of the app: the landlord side, a home or a contractor business. */
export async function loadNotifications(userId: string, area: "/app" | "/tenant" | "/contractor", orgId?: string): Promise<Notification[]> {
  const rows = await db.select().from(notifications).where(and(eq(notifications.userId, userId), orgId ? eq(notifications.orgId, orgId) : undefined, sql`${notifications.href} like ${`${area}%`}`)).orderBy(desc(notifications.at)).limit(50);
  return rows.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, at: iso(n.at), read: Boolean(n.readAt), href: n.href }));
}

const split = (list: Invoice[]) => ({ invoices: list.filter((i) => i.status !== "Rejected"), rejectedInvoices: list.filter((i) => i.status === "Rejected") });

export async function loadWorkspace(actor: Actor): Promise<Workspace | undefined> {
  const m = activeMembership(actor);
  if (!m) return undefined;
  const { orgId } = m;
  // Taken before reading, so the browser can tell whether this copy is older than a change it has just made.
  const now = new Date().toISOString();
  const [notes, rest] = await Promise.all([
    loadNotifications(actor.id, "/app", orgId),
    scoped(orgId, async (tx) => ({
      properties: await loadProperties(tx, orgId),
      contractors: await loadContractors(tx, orgId),
      cases: await loadCases(tx, eq(cases.orgId, orgId), true),
      ...split(await loadInvoices(tx, orgId)),
      documents: await loadDocuments(tx, orgId),
      reviewedFindings: (await tx.select().from(reviewedFindings).where(eq(reviewedFindings.orgId, orgId))).map((f) => f.findingId),
      locked: lockReason(await subscriptionOf(tx, orgId)),
    })),
  ]);
  const { locked, ...records } = rest;
  return {
    now,
    me: { id: actor.id, name: actor.name, email: actor.email, role: m.role, areas: areasOf(actor).filter((a) => a.href !== "/app") },
    account: { id: orgId, name: m.name, others: actor.memberships.filter((x) => x.orgId !== orgId && !x.suspended).map((x) => ({ id: x.orgId, name: x.name })), locked, emailReady: emailReady() },
    notifications: notes,
    ...records,
  };
}

/** The records one change touched, sent back so the page can update without reloading everything. */
export interface Patch {
  now: string;
  properties?: Property[];
  contractors?: Contractor[];
  cases?: MaintenanceCase[];
  invoices?: Invoice[];
  documents?: PropertyDocument[];
  reviewedFindings?: string[];
  removed: Ctx["removed"];
}

export async function patchFor(c: Ctx): Promise<Patch> {
  const { touched: t, tx, orgId } = c;
  return {
    now: new Date().toISOString(),
    properties: t.properties.size ? await loadProperties(tx, orgId, [...t.properties]) : undefined,
    contractors: t.contractors.size ? await loadContractors(tx, orgId, [...t.contractors]) : undefined,
    cases: t.cases.size ? await loadCases(tx, and(eq(cases.orgId, orgId), inArray(cases.id, [...t.cases]))) : undefined,
    invoices: t.invoices.size ? await loadInvoices(tx, orgId, [...t.invoices]) : undefined,
    documents: t.documents.size ? await loadDocuments(tx, orgId, [...t.documents]) : undefined,
    reviewedFindings: t.findings ? (await tx.select().from(reviewedFindings).where(eq(reviewedFindings.orgId, orgId))).map((f) => f.findingId) : undefined,
    removed: c.removed,
  };
}
