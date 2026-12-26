import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { expect } from "vitest";
import type { MemberRole, PropertyDocument } from "@/lib/types";
import type { ContractorActions } from "@/server/actions/contractor";
import type { LandlordActions } from "@/server/actions/landlord";
import type { TenantActions } from "@/server/actions/tenant";
import { db } from "@/server/db";
import * as mutate from "@/server/mutate";
import { startTrial } from "@/server/plan";
import { businesses, contractors, documents, files, memberships, organisations, properties, tenants, user } from "@/server/schema";

/** Shared with the stand-in for the signed-in person in setup.ts. */
const current = globalThis as { signedInAs?: string };
let n = 0;

export async function wipe() {
  const { rows } = await db.execute<{ tablename: string }>(sql`select tablename from pg_tables where schemaname = 'public'`);
  await db.execute(sql.raw(`truncate ${rows.map((r) => `"${r.tablename}"`).join(", ")} cascade`));
}

export async function person(name: string, kind: "landlord" | "tenant" | "contractor" = "landlord") {
  const id = randomUUID();
  await db.insert(user).values({ id, name, email: `${name.toLowerCase().replace(/\W/g, "")}${++n}@people.example.org`, emailVerified: true, kind });
  return id;
}

export async function account(name: string) {
  const ownerId = await person(`${name} owner`);
  const [org] = await db.insert(organisations).values({ name, billingName: name }).returning({ id: organisations.id });
  await db.insert(memberships).values({ orgId: org.id, userId: ownerId, role: "owner" });
  await startTrial(db, org.id);
  const [property] = await db.insert(properties).values({ orgId: org.id, address: `1 ${name} Street`, city: "Leeds", postcode: "LS1 1AA", type: "Flat", bedrooms: 2, bathrooms: 1, rent: 90000, tenancy: "Let" }).returning({ id: properties.id });
  const tenantUser = await person(`${name} tenant`, "tenant");
  const [tenant] = await db.insert(tenants).values({ orgId: org.id, propertyId: property.id, name: `${name} tenant`, email: "t@people.example.org", phone: "07700 900111", userId: tenantUser }).returning({ id: tenants.id });
  const tradeUser = await person(`${name} trade`, "contractor");
  const [business] = await db.insert(businesses).values({ ownerId: tradeUser, company: `${name} Trades`, contactName: `${name} trade`, email: "b@people.example.org", trade: "Plumber", area: "Leeds" }).returning({ id: businesses.id });
  const [contractor] = await db.insert(contractors).values({ orgId: org.id, company: `${name} Trades`, name: `${name} trade`, trade: "Plumber", area: "Leeds", businessId: business.id }).returning({ id: contractors.id });
  return { orgId: org.id, ownerId, propertyId: property.id, tenantUser, homeId: tenant.id, tradeUser, businessId: business.id, contractorId: contractor.id };
}
export type World = Awaited<ReturnType<typeof account>>;

export async function member(orgId: string, role: MemberRole) {
  const id = await person(`${role} person`);
  await db.insert(memberships).values({ orgId, userId: id, role });
  return id;
}

export const as = {
  landlord: async <K extends keyof LandlordActions>(who: string, orgId: string, name: K, ...args: unknown[]) => ((current.signedInAs = who), mutate.landlord(orgId, name, args)),
  tenant: async <K extends keyof TenantActions>(who: string, homeId: string, name: K, ...args: unknown[]) => ((current.signedInAs = who), mutate.tenant(homeId, name, args)),
  contractor: async <K extends keyof ContractorActions>(who: string, key: string, name: K, ...args: unknown[]) => ((current.signedInAs = who), mutate.contractor(key, name, args)),
};

export function good<T extends mutate.Result>(r: T) {
  expect(r.ok, "message" in r ? r.message : undefined).toBe(true);
  return r as Extract<T, { ok: true }>;
}
export const refused = (r: mutate.Result, why: RegExp = /./) => {
  expect(r.ok).toBe(false);
  expect((r as { message: string }).message).toMatch(why);
};

export const report = { title: "Leaking tap", description: "The kitchen tap has been leaking since Monday.", category: "Plumbing", area: "Kitchen", priority: "Medium" };

/** A repair the tenant reported and the contractor has accepted. */
export async function acceptedJob(w: World) {
  const made = good(await as.tenant(w.tenantUser, w.homeId, "report", report)).data as { id: string; key: string };
  good(await as.landlord(w.ownerId, w.orgId, "assign", made.id, w.contractorId));
  good(await as.contractor(w.tradeUser, made.key, "accept"));
  return made;
}

export async function document(w: World, over: Partial<{ expiresAt: string; category: PropertyDocument["category"]; sharedWithTenant: boolean; sharedWithContractors: boolean }> = {}) {
  const [file] = await db.insert(files).values({ orgId: w.orgId, kind: "document", propertyId: w.propertyId, name: "gas.pdf", mime: "application/pdf", size: 10, sha256: "x", storageKey: randomUUID() }).returning({ id: files.id });
  const [doc] = await db.insert(documents).values({ orgId: w.orgId, propertyId: w.propertyId, fileId: file.id, name: "Gas record", category: over.category ?? "Gas safety", expiresAt: over.expiresAt, sharedWithTenant: over.sharedWithTenant ?? false, sharedWithContractors: over.sharedWithContractors ?? false }).returning({ id: documents.id });
  return { fileId: file.id, id: doc.id };
}
export const bill = (over: object = {}) => ({ issuedOn: "2026-12-01", dueOn: "2026-12-15", lines: [{ description: "Labour", quantity: 1.5, unitPrice: 40, vatRate: null }], ...over });
