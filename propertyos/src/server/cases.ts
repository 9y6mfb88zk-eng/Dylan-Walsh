import "server-only";
import { and, asc, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { fromDateInput } from "@/lib/format";
import { toPence, toPounds } from "@/lib/invoice-math";
import type { MaintenanceCase, Photo } from "@/lib/types";
import type { Ctx } from "./context";
import type { Tx } from "./db";
import { notFound } from "./errors";
import { caseEvents, cases, files, organisations, quotes, visits } from "./schema";

/** Postgres returns `2026-01-02 03:04:05+00`. The app compares timestamps as text, so they must all look the same. */
export const iso = (t: string) => new Date(t).toISOString();
export const maybeIso = (t: string | null) => (t ? iso(t) : undefined);
export const day = (d: string | null) => (d ? fromDateInput(d) : undefined);
export const fileUrl = (id: string) => `/api/files/${id}`;
export const refOf = (ref: number) => `PM-${ref}`;
export const refNumber = (id: string) => (/^PM-\d{1,9}$/.test(id) ? Number(id.slice(3)) : -1);

const groupBy = <T extends { caseId: string | null }>(rows: T[]) => {
  const out = new Map<string, T[]>();
  for (const r of rows) if (r.caseId) out.set(r.caseId, [...(out.get(r.caseId) ?? []), r]);
  return (id: string) => out.get(id) ?? [];
};

/**
 * Loads cases with their quotations, visits, photos and history.
 * `slim` leaves the history off cases finished more than 60 days ago, which keeps large portfolios quick.
 */
export async function loadCases(tx: Tx, where: SQL | undefined, slim = false): Promise<MaintenanceCase[]> {
  const rows = await tx.select().from(cases).where(where).orderBy(asc(cases.reportedAt), asc(cases.ref));
  if (!rows.length) return [];
  const recent = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const isSlim = (r: (typeof rows)[number]) => slim && r.status === "Completed" && Boolean(r.completedAt) && iso(r.completedAt!) < recent;
  const ids = rows.map((r) => r.id);
  const full = rows.filter((r) => !isSlim(r)).map((r) => r.id);
  const any = (col: Parameters<typeof inArray>[0], list: string[]) => sql`${col} = any(${sql.param(list)}::uuid[])`;
  const q = groupBy(await tx.select().from(quotes).where(any(quotes.caseId, ids)).orderBy(asc(quotes.position)));
  const v = groupBy(await tx.select().from(visits).where(any(visits.caseId, ids)).orderBy(asc(visits.position)));
  const e = groupBy(full.length ? await tx.select().from(caseEvents).where(any(caseEvents.caseId, full)).orderBy(asc(caseEvents.position)) : []);
  const f = groupBy(await tx.select({ id: files.id, name: files.name, kind: files.kind, caseId: files.caseId }).from(files).where(any(files.caseId, ids)).orderBy(asc(files.createdAt)));
  const photos = (id: string, kind: string): Photo[] => f(id).filter((x) => x.kind === kind).map((x) => ({ id: x.id, name: x.name, url: fileUrl(x.id) }));
  return rows.map((r) => ({
    id: refOf(r.ref), key: r.id, title: r.title, description: r.description, propertyId: r.propertyId, category: r.category, area: r.area, priority: r.priority, status: r.status,
    reportedAt: iso(r.reportedAt), reportedBy: r.reportedBy, completedAt: maybeIso(r.completedAt), contractorId: r.contractorId ?? undefined, assignment: r.assignment ?? undefined,
    proposedTimes: r.proposedTimes ?? undefined, estimate: r.estimate === null ? undefined : toPounds(r.estimate), noCharge: r.noCharge || undefined, fromFinding: r.fromFinding ?? undefined, renews: r.renews ?? undefined,
    availability: r.availability ?? undefined, tenantFeedback: r.tenantFeedback ?? undefined,
    quotes: q(r.id).map((x) => ({ id: x.id, contractorId: x.contractorId, amount: toPounds(x.amount), status: x.status, receivedAt: iso(x.receivedAt), notes: x.notes ?? undefined })),
    visits: v(r.id).map((x) => ({ id: x.id, date: iso(x.date), window: x.window, contractorId: x.contractorId, state: x.state, tenantConfirmed: x.tenantConfirmed, needsNewTime: x.needsNewTime })),
    photos: photos(r.id, "case_photo"), completionPhotos: photos(r.id, "completion_photo"),
    events: e(r.id).map((x) => ({ id: x.id, at: iso(x.at), kind: x.kind, author: x.author, text: x.text, change: x.changeFrom && x.changeTo ? { from: x.changeFrom, to: x.changeTo } : undefined, tenantVisible: x.tenantVisible, contractorId: x.contractorId ?? undefined })),
    slim: isSlim(r) || undefined,
  }));
}

const columns = (c: MaintenanceCase) => ({
  title: c.title, description: c.description, propertyId: c.propertyId, category: c.category, area: c.area, priority: c.priority, status: c.status, reportedAt: c.reportedAt, reportedBy: c.reportedBy,
  completedAt: c.completedAt ?? null, contractorId: c.contractorId ?? null, assignment: c.assignment ?? null, proposedTimes: c.proposedTimes ?? null, estimate: c.estimate === undefined ? null : toPence(c.estimate),
  noCharge: Boolean(c.noCharge), fromFinding: c.fromFinding ?? null, renews: c.renews ?? null, availability: c.availability ?? null, tenantFeedback: c.tenantFeedback ?? null,
});

/** Writes what changed between two versions of a case. History is only ever added to. */
async function save(c: Ctx, before: MaintenanceCase | undefined, next: MaintenanceCase) {
  const key = { orgId: c.orgId, caseId: next.key };
  const old = new Map([...(before?.quotes ?? []), ...(before?.visits ?? [])].map((x) => [x.id, x]));
  for (const [position, x] of next.quotes.entries()) {
    if (old.get(x.id) === x) continue;
    const row = { ...key, contractorId: x.contractorId, amount: toPence(x.amount), status: x.status, receivedAt: x.receivedAt, notes: x.notes ?? null, position };
    await c.tx.insert(quotes).values({ id: x.id, ...row }).onConflictDoUpdate({ target: quotes.id, set: row });
  }
  for (const [position, x] of next.visits.entries()) {
    if (old.get(x.id) === x) continue;
    const row = { ...key, contractorId: x.contractorId, date: x.date, window: x.window, state: x.state, tenantConfirmed: Boolean(x.tenantConfirmed), needsNewTime: Boolean(x.needsNewTime), position };
    await c.tx.insert(visits).values({ id: x.id, ...row }).onConflictDoUpdate({ target: visits.id, set: row });
  }
  const added = next.events.slice(before?.events.length ?? 0);
  if (added.length) {
    const start = before?.events.length ?? 0;
    await c.tx.insert(caseEvents).values(added.map((e, i) => ({ id: e.id, ...key, position: start + i, at: e.at, kind: e.kind, author: e.author, text: e.text, changeFrom: e.change?.from, changeTo: e.change?.to, tenantVisible: e.tenantVisible, contractorId: e.contractorId })));
  }
  c.touched.cases.add(next.key);
}

/**
 * Applies a workflow step to a case. The row is locked first, so two people acting at once are
 * handled one after the other and the second sees what the first did.
 */
export async function changeCase(c: Ctx, where: SQL, step: (item: MaintenanceCase) => MaintenanceCase): Promise<{ before: MaintenanceCase; after: MaintenanceCase; changed: boolean }> {
  const [row] = await c.tx.select({ id: cases.id }).from(cases).where(and(eq(cases.orgId, c.orgId), where)).for("update");
  if (!row) throw notFound("That case");
  const [before] = await loadCases(c.tx, eq(cases.id, row.id));
  const after = step(before);
  if (after === before) return { before, after, changed: false };
  await c.tx.update(cases).set({ ...columns(after), updatedAt: c.now }).where(eq(cases.id, row.id));
  await save(c, before, after);
  return { before, after, changed: true };
}

/** Saves a new case and gives it the account's next reference. */
export async function createCase(c: Ctx, build: (id: string, key: string) => MaintenanceCase, tenantId?: string) {
  const [{ ref }] = await c.tx.update(organisations).set({ nextCaseNumber: sql`${organisations.nextCaseNumber} + 1` }).where(eq(organisations.id, c.orgId)).returning({ ref: sql<number>`${organisations.nextCaseNumber} - 1` });
  const item = build(refOf(ref), crypto.randomUUID());
  await c.tx.insert(cases).values({ id: item.key, orgId: c.orgId, ref, ...columns(item), tenantId, updatedAt: c.now });
  await save(c, undefined, item);
  return item;
}

export const byRef = (id: string) => eq(cases.ref, refNumber(id));
export const byKey = (key: string) => eq(cases.id, key);
export { or };
