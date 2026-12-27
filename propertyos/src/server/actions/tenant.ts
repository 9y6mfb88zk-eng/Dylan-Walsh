import "server-only";
import { and, eq, isNull, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { describeAvailability } from "@/lib/selectors";
import type { MaintenanceCase, Property, Workspace } from "@/lib/types";
import * as flow from "@/lib/workflow";
import { byRef, changeCase, createCase, day, fileUrl, iso, loadCases } from "../cases";
import { log, tellContractor, tellTeam, type Ctx } from "../context";
import { db, scoped, type Tx } from "../db";
import { emailReady } from "../env";
import { UserError } from "../errors";
import * as inp from "../input";
import { cases, contractors, documents, files, organisations, properties, tenants } from "../schema";
import { areasOf, type Actor } from "../session";
import { limit } from "../throttle";
import { loadNotifications } from "../workspace";
import type { Done } from "./landlord";

export interface Home {
  id: string;
  orgId: string;
  propertyId: string;
}

/**
 * Cases a tenant may see: reports made by their own household, and visits the landlord arranged
 * while they have lived there. A previous tenant's reports are never included.
 */
export const visibleToTenant = (h: Home): SQL =>
  and(
    eq(cases.orgId, h.orgId),
    eq(cases.propertyId, h.propertyId),
    or(
      sql`${cases.tenantId} in (select t.id from tenants t where t.property_id = ${h.propertyId} and t.moved_out_at is null)`,
      sql`${cases.tenantId} is null and ${cases.reportedAt} >= (select t.created_at from tenants t where t.id = ${h.id}) and (exists (select 1 from visits v where v.case_id = ${cases.id}) or exists (select 1 from case_events e where e.case_id = ${cases.id} and e.kind = 'message' and e.tenant_visible))`,
    ),
  )!;

/** Removes everything about money, private notes and other people before a case leaves the server. */
export const forTenant = (c: MaintenanceCase): MaintenanceCase => ({
  id: c.id, key: c.key, title: c.title, description: c.description, propertyId: c.propertyId, category: c.category, area: c.area, priority: c.priority, status: c.status, reportedAt: c.reportedAt, reportedBy: c.reportedBy,
  completedAt: c.completedAt, contractorId: c.contractorId, availability: c.availability, tenantFeedback: c.tenantFeedback, visits: c.visits, photos: c.photos, completionPhotos: c.completionPhotos,
  quotes: [], events: c.events.filter((e) => e.tenantVisible).map((e) => ({ ...e, contractorId: undefined })),
});

export async function loadHome(tx: Tx, h: Home): Promise<{ landlord: string; contact: { email?: string; phone?: string }; property: Property }> {
  const [p] = await tx.select().from(properties).where(and(eq(properties.orgId, h.orgId), eq(properties.id, h.propertyId)));
  const [me] = await tx.select().from(tenants).where(eq(tenants.id, h.id));
  const [org] = await tx.select({ name: organisations.name, email: organisations.email, phone: organisations.phone }).from(organisations).where(eq(organisations.id, h.orgId));
  return {
    landlord: org.name,
    contact: { email: org.email ?? undefined, phone: org.phone ?? undefined },
    // Rent, deposit and other tenants are the landlord's records, so they are left out.
    property: {
      id: p.id, address: p.address, city: p.city, postcode: p.postcode, type: p.type, bedrooms: p.bedrooms, bathrooms: p.bathrooms, rent: 0, tenancy: p.tenancy, tenants: [], tenantName: me.name, tenantEmail: me.email ?? undefined, photos: [],
      tenancyStart: day(p.tenancyStart), tenancyEnd: day(p.tenancyEnd), managedSince: iso(me.createdAt), dates: [],
    },
  };
}

export type TenantWorkspace = Workspace & Awaited<ReturnType<typeof loadHome>>;

/** The same shape as the landlord's workspace, holding only what this tenant may see. */
export async function loadTenantWorkspace(actor: Actor, h: Home): Promise<TenantWorkspace> {
  const [notes, rest] = await Promise.all([
    loadNotifications(actor.id, "/tenant", h.orgId),
    scoped(h.orgId, async (tx) => {
      const list = (await loadCases(tx, visibleToTenant(h))).map(forTenant);
      const firms = new Set(list.flatMap((c) => [c.contractorId, ...c.visits.map((v) => v.contractorId)]).filter(Boolean));
      const known = firms.size ? await tx.select({ id: contractors.id, name: contractors.name, company: contractors.company, trade: contractors.trade }).from(contractors).where(eq(contractors.orgId, h.orgId)) : [];
      const papers = await tx.select({ d: documents, size: files.size, mime: files.mime }).from(documents).leftJoin(files, eq(files.id, documents.fileId)).where(and(eq(documents.orgId, h.orgId), eq(documents.propertyId, h.propertyId), eq(documents.sharedWithTenant, true)));
      return {
        ...(await loadHome(tx, h)), cases: list,
        contractors: known.filter((k) => firms.has(k.id)).map((k) => ({ ...k, phone: "", email: "", area: "", status: "Available" as const, access: "none" as const })),
        documents: papers.map(({ d, size, mime }) => ({ id: d.id, name: d.name, propertyId: d.propertyId, category: d.category, uploadedAt: iso(d.uploadedAt), expiresAt: day(d.expiresAt), sizeKb: (size ?? 0) / 1024, url: d.fileId ? fileUrl(d.fileId) : undefined, mime: mime ?? undefined, sharedWithTenant: true, sharedWithContractors: false })),
      };
    }),
  ]);
  const { property, landlord, contact, ...records } = rest;
  return {
    now: new Date().toISOString(), landlord, contact, property, me: { id: actor.id, name: actor.name, email: actor.email, role: "viewer", areas: areasOf(actor).filter((a) => a.href !== "/tenant") }, account: { id: h.orgId, name: landlord, others: [], emailReady: emailReady() },
    properties: [property], invoices: [], rejectedInvoices: [], reviewedFindings: [], notifications: notes, ...records,
  };
}

/* ── What a tenant can do ─────────────────────────────────────────────────────── */

type Run<A extends unknown[]> = (c: Ctx, home: Home, ...args: A) => Promise<Done | string | void>;
const def = <T extends z.ZodType<unknown[]>>(args: T, run: Run<z.output<T>>) => ({ args, run });
const step = (c: Ctx): flow.Step => ({ at: c.now, by: c.by });
const mine = (h: Home, id: string) => and(byRef(id), visibleToTenant(h))!;
const landlordPage = (id: string) => `/app/maintenance/${id}`;

export const tenantActions = {
  report: def(z.tuple([inp.report]), async (c, home, input) => {
    await limit(`report:${home.id}`, 10, 86_400, "You have sent several reports today. Ring your landlord if something is urgent.");
    const item = await createCase(c, (id, key) => flow.opened({ ...input, id, key, propertyId: home.propertyId, photos: [], reportedAt: c.now, reportedBy: "tenant" }, step(c)), home.id);
    const [p] = await c.tx.select({ address: properties.address }).from(properties).where(eq(properties.id, home.propertyId));
    const urgent = item.priority === "Urgent";
    await tellTeam(c, {
      kind: "case", title: `${urgent ? "Urgent report" : "New report"} from ${c.by}`, body: `${item.title}, ${p.address}`, href: landlordPage(item.id), button: "Open the report",
      lines: [`${p.address}: ${item.title}.`, item.description, ...(urgent ? ["The suggested urgency comes from the words in the report. Please read it and decide for yourself."] : [])],
    });
    await log(c, "case.reported", item.id);
    return { data: { id: item.id, key: item.key } };
  }),
  confirmVisit: def(z.tuple([inp.caseRef]), async (c, home, id) => {
    const { after, changed } = await changeCase(c, mine(home, id), (item) => flow.confirmVisit(item, step(c)));
    if (!changed) return;
    await tellTeam(c, { kind: "visit", title: `${c.by} confirmed the visit`, body: after.title, href: landlordPage(id) });
    await tellContractor(c, after.contractorId, { kind: "visit", title: "The tenant confirmed your visit", body: after.title, href: `/contractor/jobs/${after.key}` });
    return "Visit confirmed";
  }),
  offerTimes: def(z.tuple([inp.caseRef, inp.availability]), async (c, home, id, times) => {
    if (!times.anyTime && !times.slots.length && !times.note) throw new UserError("Choose at least one time.");
    const { after } = await changeCase(c, mine(home, id), (item) => flow.askForNewTime(item, step(c), times, `${flow.bookedVisit(item) ? "I can't make that time. " : ""}These times work: ${describeAvailability(times)}.`));
    await tellTeam(c, { kind: "visit", title: `${c.by} asked for another time`, body: after.title, href: landlordPage(id) });
    return "Your landlord can see these times";
  }),
  feedback: def(z.tuple([inp.caseRef, z.boolean(), inp.maybeProse(2000, "The message")]), async (c, home, id, fixed, text) => {
    const { after } = await changeCase(c, mine(home, id), (item) => {
      if (item.status !== "Completed") throw new UserError("This repair has not been marked as finished yet.");
      let next = flow.feedback(item, step(c), fixed ? "fixed" : "problem");
      if (text) next = flow.say(next, step(c), text, true);
      return fixed ? next : flow.changeStatus(next, step(c), "Under review");
    });
    await tellTeam(c, { kind: "case", title: fixed ? `${c.by} confirmed a repair` : `${c.by} says a repair needs another look`, body: after.title, href: landlordPage(id), lines: [after.title, ...(text ? [text] : [])] });
    return fixed ? "Thanks for letting us know" : "Your landlord has been told";
  }),
  message: def(z.tuple([inp.caseRef, inp.prose(2000, "The message")]), async (c, home, id, text) => {
    await limit(`message:${c.user.id}`, 40, 3600);
    const { after } = await changeCase(c, mine(home, id), (item) => flow.say(item, step(c), text, true));
    await tellTeam(c, { kind: "case", title: `Message from ${c.by}`, body: after.title, href: landlordPage(id), lines: [after.title, text] });
    return "Message sent";
  }),
};
export type TenantActions = typeof tenantActions;

/** The home someone is acting for. People renting two homes choose one with ?home=. */
export const homeOf = (a: Actor, id?: string): Home | undefined => a.tenancies.find((t) => t.id === id) ?? a.tenancies[0];
export const homeNames = (a: Actor) =>
  a.tenancies.length < 2 ? Promise.resolve([]) : db.select({ id: tenants.id, address: properties.address }).from(tenants).innerJoin(properties, eq(properties.id, tenants.propertyId)).where(and(eq(tenants.userId, a.id), isNull(tenants.movedOutAt)));
