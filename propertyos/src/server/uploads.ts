import "server-only";
import { and, count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { homeOf, visibleToTenant } from "./actions/tenant";
import { linksOf } from "./actions/contractor";
import { log, newCtx, tellTenants, type Ctx } from "./context";
import { db, scoped, type Tx } from "./db";
import { flushEmails } from "./email";
import { explain, forbidden, notFound, UserError } from "./errors";
import { checkUpload, deleteFile, newStorageKey, putFile, type Checked } from "./files";
import { documentDetails, firstProblem } from "./input";
import { need } from "./permissions";
import { lockReason, subscriptionOf } from "./plan";
import { cases, documents, files, properties } from "./schema";
import type { Actor } from "./session";
import { limit } from "./throttle";
import { patchFor, type Patch } from "./workspace";

const MAX_PHOTOS = 12;
const MAX_ORG_BYTES = 10 * 1024 ** 3;
const uuid = (v: unknown) => {
  const parsed = z.uuid().safeParse(v);
  if (!parsed.success) throw new UserError("Refresh the page and try again.");
  return parsed.data;
};

async function save(c: Ctx, kind: typeof files.$inferInsert.kind, to: { caseId?: string; propertyId?: string }, file: Checked, storageKey: string) {
  const [{ used }] = await c.tx.select({ used: sql<string>`coalesce(sum(${files.size}), 0)` }).from(files).where(eq(files.orgId, c.orgId));
  if (Number(used) + file.body.length > MAX_ORG_BYTES) throw new UserError("This account's file storage is full. Delete some files or contact support.", 413);
  const [row] = await c.tx.insert(files).values({ orgId: c.orgId, kind, ...to, name: file.name, mime: file.mime, size: file.body.length, sha256: file.sha256, storageKey, scanned: file.scanned, uploadedBy: c.user.id }).returning({ id: files.id });
  return row.id;
}

async function room(tx: Tx, column: typeof files.caseId | typeof files.propertyId, id: string, kind: "case_photo" | "completion_photo" | "property_photo") {
  const [{ n }] = await tx.select({ n: count() }).from(files).where(and(eq(column, id), eq(files.kind, kind)));
  if (n >= MAX_PHOTOS) throw new UserError(`You can add up to ${MAX_PHOTOS} photos here.`);
}

/**
 * Stores one file. Who may add what is decided from the signed-in person's own access, never from the request.
 * The file is written first and removed again if the record cannot be saved.
 */
export async function receive(actor: Actor, form: FormData): Promise<{ message?: string; patch?: Patch }> {
  await limit(`upload:${actor.id}`, 200, 3600, "That is a lot of files at once. Wait a while and try again.");
  const file = form.get("file");
  if (!(file instanceof File)) throw new UserError("Choose a file.");
  const purpose = form.get("purpose");
  const read = async (allow: "photo" | "document") => checkUpload(Buffer.from(await file.arrayBuffer()), file.name, allow);

  const store = async <T,>(orgId: string, checked: Checked, by: string | undefined, work: (c: Ctx, key: string) => Promise<T>) => {
    const key = newStorageKey(orgId);
    await putFile(key, checked.body);
    try {
      const { out, c } = await scoped(orgId, async (tx) => {
        const c = newCtx(tx, orgId, actor, by);
        return { out: await work(c, key), c };
      });
      if (c.emails.length) void flushEmails(c.emails).catch((e) => explain(e, "email"));
      return out;
    } catch (e) {
      await deleteFile(key).catch(() => undefined);
      throw e;
    }
  };

  if (purpose === "tenant_photo") {
    const home = homeOf(actor, String(form.get("home")));
    if (!home) throw forbidden();
    const caseId = uuid(form.get("case"));
    const checked = await read("photo");
    await store(home.orgId, checked, undefined, async (c, key) => {
      const [item] = await c.tx.select({ id: cases.id }).from(cases).where(and(eq(cases.id, caseId), visibleToTenant(home)));
      if (!item) throw notFound("That report");
      await room(c.tx, files.caseId, caseId, "case_photo");
      await save(c, "case_photo", { caseId }, checked, key);
    });
    return {};
  }

  if (purpose === "completion_photo") {
    if (!actor.business) throw forbidden();
    const caseId = uuid(form.get("case"));
    const checked = await read("photo");
    for (const link of await linksOf(actor.business.id)) {
      const [mine] = await scoped(link.orgId, (tx) => tx.select({ assignment: cases.assignment }).from(cases).where(and(eq(cases.orgId, link.orgId), eq(cases.id, caseId), eq(cases.contractorId, link.contractorId))));
      if (!mine) continue;
      if (mine.assignment === "Asked") throw new UserError("Accept the job first.");
      await store(link.orgId, checked, actor.business.company, async (c, key) => {
        await room(c.tx, files.caseId, caseId, "completion_photo");
        await save(c, "completion_photo", { caseId }, checked, key);
      });
      return {};
    }
    throw notFound("That job");
  }

  // Everything else belongs to a landlord account.
  const orgId = uuid(form.get("org"));
  const m = actor.memberships.find((x) => x.orgId === orgId && !x.suspended);
  if (!m) throw forbidden();
  need(m.role, "work");
  const blocked = await scoped(orgId, async (tx) => lockReason(await subscriptionOf(tx, orgId)));
  if (blocked) throw forbidden(blocked);

  if (purpose === "case_photo") {
    const caseId = uuid(form.get("case"));
    const checked = await read("photo");
    return store(orgId, checked, undefined, async (c, key) => {
      const [item] = await c.tx.select({ id: cases.id }).from(cases).where(and(eq(cases.orgId, orgId), eq(cases.id, caseId)));
      if (!item) throw notFound("That case");
      await room(c.tx, files.caseId, caseId, "case_photo");
      await save(c, "case_photo", { caseId }, checked, key);
      c.touched.cases.add(caseId);
      return { message: "Photo added", patch: await patchFor(c) };
    });
  }

  const propertyId = uuid(form.get("property"));
  const inOrg = async (c: Ctx) => {
    const [p] = await c.tx.select({ address: properties.address }).from(properties).where(and(eq(properties.orgId, orgId), eq(properties.id, propertyId)));
    if (!p) throw notFound("That property");
    return p;
  };
  if (purpose === "property_photo") {
    const checked = await read("photo");
    return store(orgId, checked, undefined, async (c, key) => {
      await inOrg(c);
      await room(c.tx, files.propertyId, propertyId, "property_photo");
      await save(c, "property_photo", { propertyId }, checked, key);
      c.touched.properties.add(propertyId);
      return { message: "Photo added", patch: await patchFor(c) };
    });
  }
  if (purpose === "document") {
    const text = (k: string) => String(form.get(k) ?? "");
    const details = documentDetails.safeParse({ name: text("name"), category: text("category"), expiresAt: text("expiresAt"), sharedWithTenant: text("sharedWithTenant") === "true", sharedWithContractors: text("sharedWithContractors") === "true" });
    if (!details.success) throw new UserError(firstProblem(details.error));
    const checked = await read("document");
    return store(orgId, checked, undefined, async (c, key) => {
      const p = await inOrg(c);
      const fileId = await save(c, "document", { propertyId }, checked, key);
      const [d] = await c.tx.insert(documents).values({ orgId, propertyId, fileId, ...details.data, expiresAt: details.data.expiresAt ?? null }).returning({ id: documents.id });
      c.touched.documents.add(d.id);
      if (details.data.sharedWithTenant) await tellTenants(c, propertyId, { kind: "document", title: `New document: ${details.data.name}`, body: p.address, href: "/tenant" });
      await log(c, "document.added", details.data.name);
      return { message: `${details.data.name} added`, patch: await patchFor(c) };
    });
  }
  throw new UserError("Choose a file.");
}

/** Finds a file only if this person is allowed to see it. Anything else looks as if it does not exist. */
export async function findFile(actor: Actor, id: string) {
  if (!z.uuid().safeParse(id).success) return undefined;
  const [file] = await db.select().from(files).where(eq(files.id, id));
  if (!file) return undefined;
  if (actor.memberships.some((m) => m.orgId === file.orgId && !m.suspended)) return file;

  for (const home of actor.tenancies.filter((t) => t.orgId === file.orgId)) {
    const [ok] = await scoped(file.orgId, async (tx) =>
      file.caseId
        ? tx.select({ id: cases.id }).from(cases).where(and(eq(cases.id, file.caseId), visibleToTenant(home)))
        : tx.select({ id: documents.id }).from(documents).where(and(eq(documents.fileId, id), eq(documents.propertyId, home.propertyId), eq(documents.sharedWithTenant, true))),
    );
    if (ok) return file;
  }

  const link = actor.business && (await linksOf(actor.business.id)).find((l) => l.orgId === file.orgId);
  if (link) {
    const theirs = and(eq(cases.orgId, file.orgId), eq(cases.contractorId, link.contractorId));
    const [ok] = await scoped(file.orgId, async (tx) =>
      file.caseId
        ? tx.select({ id: cases.id }).from(cases).where(and(theirs, eq(cases.id, file.caseId)))
        : tx.select({ id: cases.id }).from(cases).innerJoin(documents, and(eq(documents.orgId, cases.orgId), eq(documents.propertyId, cases.propertyId))).where(and(theirs, eq(documents.fileId, id), eq(documents.sharedWithContractors, true), sql`${cases.assignment} is distinct from 'Asked'`)).limit(1),
    );
    if (ok) return file;
  }
  return undefined;
}
