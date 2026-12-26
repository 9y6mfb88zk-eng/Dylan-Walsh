import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { loadTenantWorkspace } from "@/server/actions/tenant";
import { findJob } from "@/server/actions/contractor";
import { db, scoped } from "@/server/db";
import { exportAccount } from "@/server/export";
import { readInvoice } from "@/server/invoice-access";
import { businesses, invoices, properties, tenants } from "@/server/schema";
import { loadActor } from "@/server/session";
import { findFile, receive } from "@/server/uploads";
import { loadWorkspace } from "@/server/workspace";
import { acceptedJob, account, as, bill, document, good, member, refused, report, wipe, type World } from "./world";

let a: World, b: World, job: { id: string; key: string }, billId: string;
const actor = async (id: string) => (await loadActor(id))!;

beforeAll(async () => {
  await wipe();
  a = await account("Alpha");
  b = await account("Bravo");
  job = await acceptedJob(a);
  good(await as.contractor(a.tradeUser, job.key, "sendQuote", 180, "Parts included"));
  const quote = (await loadWorkspace(await actor(a.ownerId)))!.cases[0].quotes[0];
  good(await as.landlord(a.ownerId, a.orgId, "decideQuote", job.id, quote.id, true));
  billId = good(await as.contractor(a.tradeUser, job.key, "saveInvoice", bill())).data as string;
});

describe("the database itself keeps accounts apart", () => {
  const tables = async () => (await db.execute<{ t: string }>(sql`select table_name t from information_schema.columns where table_schema = 'public' and column_name = 'org_id'`)).rows.map((r) => r.t);

  it("hides every other account's rows, even from a query with no filter", async () => {
    expect((await tables()).length).toBeGreaterThan(12);
    for (const t of await tables()) {
      const rows = await scoped(a.orgId, async (tx) => (await tx.execute<{ org_id: string }>(sql.raw(`select org_id from "${t}"`))).rows).catch((e: Error & { cause?: Error }) => {
        // Tables the app role has no business reading are refused outright.
        expect(String(e.cause ?? e)).toMatch(/permission denied/);
        return [];
      });
      expect(rows.every((r) => r.org_id === a.orgId), t).toBe(true);
    }
  });
  it("refuses to write into another account", async () => {
    await expect(scoped(a.orgId, (tx) => tx.insert(tenants).values({ orgId: b.orgId, propertyId: b.propertyId, name: "Planted" }))).rejects.toThrow();
    await scoped(a.orgId, (tx) => tx.update(properties).set({ address: "Changed" }).where(eq(properties.id, b.propertyId)));
    const [p] = await db.select().from(properties).where(eq(properties.id, b.propertyId));
    expect(p.address).toBe("1 Bravo Street");
  });
  it("refuses a link between records of two accounts", async () => {
    await expect(db.insert(tenants).values({ orgId: a.orgId, propertyId: b.propertyId, name: "Crossed" })).rejects.toThrow();
  });
  it("has row-level security on every account table", async () => {
    const { rows } = await db.execute<{ relname: string; on: boolean }>(sql`select relname, relrowsecurity "on" from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace`);
    const on = new Map(rows.map((r) => [r.relname, r.on]));
    const open = (await tables()).filter((t) => !on.get(t));
    for (const t of open) await expect(scoped(a.orgId, (tx) => tx.execute(sql.raw(`select 1 from "${t}"`))), `${t} has no row-level security, so the app role must not read it`).rejects.toThrow();
  });
  it("does not leave a scope behind on a shared connection", async () => {
    await scoped(a.orgId, (tx) => tx.execute(sql`select 1`));
    const { rows } = await db.execute<{ s: string | null; u: string }>(sql`select current_setting('app.org_ids', true) s, current_user u`);
    expect(rows[0].s || "").toBe("");
    expect(rows[0].u).not.toBe("propertyos_app");
  });
});

describe("landlords", () => {
  it("cannot open another account by changing its id", async () => {
    refused(await as.landlord(b.ownerId, a.orgId, "setStatus", job.id, "Completed"));
    refused(await as.landlord(a.tenantUser, a.orgId, "setStatus", job.id, "Completed"));
    refused(await as.landlord(a.tradeUser, a.orgId, "setStatus", job.id, "Completed"));
  });
  it("cannot reach another account's records from their own", async () => {
    refused(await as.landlord(b.ownerId, b.orgId, "saveProperty", { address: "x", city: "x", postcode: "LS1 1AA", type: "Flat", bedrooms: 1, bathrooms: 1, rent: 1, tenancy: "Vacant" }, a.propertyId));
    refused(await as.landlord(b.ownerId, b.orgId, "approveInvoice", billId));
    refused(await as.landlord(b.ownerId, b.orgId, "addCase", { ...report, propertyId: a.propertyId }));
    const own = good(await as.landlord(b.ownerId, b.orgId, "addCase", { ...report, propertyId: b.propertyId })).data as { id: string } | string;
    refused(await as.landlord(b.ownerId, b.orgId, "assign", typeof own === "string" ? own : own.id, a.contractorId));
    refused(await as.landlord(b.ownerId, b.orgId, "removeMember", a.ownerId));
    await expect(exportAccount(a.orgId, await actor(b.ownerId))).rejects.toThrow();
  });
  it("can't see a contractor's draft invoice", async () => {
    expect((await loadWorkspace(await actor(a.ownerId)))!.invoices).toEqual([]);
    expect(await readInvoice(await actor(a.ownerId), billId, "landlord")).toBeUndefined();
  });
});

describe("roles in a team", () => {
  it("limits each role on the server", async () => {
    const viewer = await member(a.orgId, "viewer"), coordinator = await member(a.orgId, "coordinator"), manager = await member(a.orgId, "manager");
    refused(await as.landlord(viewer, a.orgId, "addNote", job.id, "hello", "private"), /role/);
    good(await as.landlord(coordinator, a.orgId, "addNote", job.id, "hello", "private"));
    refused(await as.landlord(coordinator, a.orgId, "approveInvoice", billId), /role/);
    refused(await as.landlord(manager, a.orgId, "inviteMember", "x@people.example.org", "owner"), /owner/);
    refused(await as.landlord(manager, a.orgId, "setMemberRole", manager, "owner"), /owner/);
    await expect(exportAccount(a.orgId, await actor(manager))).rejects.toThrow(/owner/);
    refused(await as.landlord(a.ownerId, a.orgId, "setMemberRole", a.ownerId, "viewer"));
  });
});

describe("tenants", () => {
  it("never receive money, notes, contractor messages or other people's reports", async () => {
    good(await as.landlord(a.ownerId, a.orgId, "addNote", job.id, "SECRET private note", "private"));
    good(await as.landlord(a.ownerId, a.orgId, "addNote", job.id, "SECRET to contractor", "contractor"));
    const other = good(await as.landlord(a.ownerId, a.orgId, "addCase", { ...report, title: "SECRET landlord case", propertyId: a.propertyId })).data;
    expect(other).toBeTruthy();
    const me = await actor(a.tenantUser);
    const seen = JSON.stringify(await loadTenantWorkspace(me, me.tenancies[0]));
    expect(seen).toContain(job.id);
    for (const hidden of ["SECRET", "180", "Parts included", "90000", "\"rent\":900", b.orgId]) expect(seen).not.toContain(hidden);
  });
  it("can only act on their own home", async () => {
    refused(await as.tenant(b.tenantUser, a.homeId, "message", job.id, "hello"));
    refused(await as.tenant(b.tenantUser, b.homeId, "message", job.id, "hello"));
    expect(await readInvoice(await actor(a.tenantUser), billId)).toBeUndefined();
  });
  it("lose access when they move out, and the next tenant sees none of their reports", async () => {
    const w = await account("Charlie");
    good(await as.tenant(w.tenantUser, w.homeId, "report", report));
    const next = await account("Delta");
    good(await as.landlord(w.ownerId, w.orgId, "moveOutTenant", w.homeId));
    refused(await as.tenant(w.tenantUser, w.homeId, "report", report));
    const [home] = await db.insert(tenants).values({ orgId: w.orgId, propertyId: w.propertyId, name: "New tenant", userId: next.tenantUser }).returning();
    const me = await actor(next.tenantUser);
    const ws = await loadTenantWorkspace(me, me.tenancies.find((h) => h.id === home.id)!);
    expect(ws.cases).toEqual([]);
  });
});

describe("contractors", () => {
  const business = async (w: World) => (await db.select().from(businesses).where(eq(businesses.id, w.businessId)))[0];
  it("only see jobs they were given, and not the address or tenant until they accept", async () => {
    expect(await findJob(await business(b), job.key)).toBeUndefined();
    refused(await as.contractor(b.tradeUser, job.key, "accept"));
    refused(await as.contractor(b.tradeUser, job.key, "sendInvoice", billId));
    const made = good(await as.tenant(b.tenantUser, b.homeId, "report", report)).data as { id: string; key: string };
    expect(await findJob(await business(b), made.key)).toBeUndefined();
    good(await as.landlord(b.ownerId, b.orgId, "assign", made.id, b.contractorId));
    const before = JSON.stringify((await findJob(await business(b), made.key))!.job);
    for (const hidden of ["1 Bravo Street", "1AA", "07700 900111", "Bravo tenant"]) expect(before).not.toContain(hidden);
    good(await as.contractor(b.tradeUser, made.key, "accept"));
    expect((await findJob(await business(b), made.key))!.job.place).toContain("1 Bravo Street");
    good(await as.landlord(b.ownerId, b.orgId, "assign", made.id));
    expect(await findJob(await business(b), made.key)).toBeUndefined();
  });
  it("cannot see private notes or another contractor's price", async () => {
    const other = await db.insert((await import("@/server/schema")).contractors).values({ orgId: a.orgId, company: "Rival", name: "R", trade: "Plumber", area: "Leeds" }).returning();
    await as.landlord(a.ownerId, a.orgId, "addQuote", job.id, other[0].id, 777, "SECRET rival");
    const seen = JSON.stringify((await findJob(await business(a), job.key))!.job);
    expect(seen).not.toContain("SECRET rival");
    expect(seen).not.toContain("SECRET private note");
    expect(seen).not.toContain("777");
  });
});

describe("files", () => {
  it("open only for the people they are shared with", async () => {
    const hidden = await document(a), forTenant = await document(a, { sharedWithTenant: true }), forTrade = await document(a, { sharedWithContractors: true });
    const sees = async (who: string, f: { fileId: string }) => Boolean(await findFile(await actor(who), f.fileId));
    expect([await sees(a.ownerId, hidden), await sees(a.tenantUser, hidden), await sees(a.tradeUser, hidden), await sees(b.ownerId, hidden)]).toEqual([true, false, false, false]);
    expect([await sees(a.tenantUser, forTenant), await sees(a.tradeUser, forTenant), await sees(b.tenantUser, forTenant)]).toEqual([true, false, false]);
    expect([await sees(a.tenantUser, forTrade), await sees(a.tradeUser, forTrade), await sees(b.tradeUser, forTrade)]).toEqual([false, true, false]);
    expect(await findFile(await actor(a.ownerId), randomUUID())).toBeUndefined();
    expect(await findFile(await actor(a.ownerId), "' or 1=1")).toBeUndefined();
  });
  it("are refused when they are not what they claim to be, or go somewhere they shouldn't", async () => {
    const send = async (who: string, body: string, name: string, fields: Record<string, string>) => {
      const form = new FormData();
      for (const [k, v] of Object.entries(fields)) form.set(k, v);
      form.set("file", new File([body], name, { type: "image/png" }));
      return receive(await actor(who), form);
    };
    const mine = { purpose: "tenant_photo", home: a.homeId, case: job.key };
    await expect(send(a.tenantUser, "<script>alert(1)</script>", "photo.png", mine)).rejects.toThrow();
    await expect(send(a.tenantUser, "MZ\u0090\u0000 program", "photo.png", mine)).rejects.toThrow();
    await expect(send(b.tenantUser, "x", "photo.png", mine)).rejects.toThrow();
  });
});

describe("invoices", () => {
  it("open for the landlord once sent, and for nobody else", async () => {
    good(await as.contractor(a.tradeUser, job.key, "sendInvoice", billId));
    const opens = async (who: string) => Boolean(await readInvoice(await actor(who), billId));
    expect([await opens(a.ownerId), await opens(a.tradeUser), await opens(b.ownerId), await opens(b.tradeUser), await opens(a.tenantUser)]).toEqual([true, true, false, false, false]);
    expect((await db.select().from(invoices)).length).toBe(1);
  });
});
