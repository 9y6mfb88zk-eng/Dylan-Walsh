import { mkdirSync, rmdirSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays, isoDate } from "@/lib/format";
import { invoicePdf } from "@/server/invoice-pdf";
import { readInvoice } from "@/server/invoice-access";
import { db } from "@/server/db";
import { discardFiles, newStorageKey } from "@/server/files";
import { runDaily } from "@/server/jobs";
import { businesses, caseEvents, documents, emailOutbox, fileDeletions, invoices, organisations, subscriptions, tenants } from "@/server/schema";
import { loadActor } from "@/server/session";
import { loadWorkspace } from "@/server/workspace";
import { acceptedJob, account, as, bill, document, good, refused, report, wipe, type World } from "./world";

let w: World;
beforeEach(async () => {
  await wipe();
  w = await account("Echo");
});
const ws = async () => (await loadWorkspace((await loadActor(w.ownerId))!))!;
const today = new Date().toISOString();

async function submitted(over: object = {}) {
  const job = await acceptedJob(w);
  good(await as.contractor(w.tradeUser, job.key, "sendQuote", 60));
  good(await as.landlord(w.ownerId, w.orgId, "decideQuote", job.id, (await ws()).cases.find((c) => c.key === job.key)!.quotes[0].id, true));
  const id = good(await as.contractor(w.tradeUser, job.key, "saveInvoice", bill(over))).data as string;
  return { job, id };
}

describe("a contractor's invoice", () => {
  it("goes from draft to paid, with part payments", async () => {
    const { job, id } = await submitted();
    good(await as.contractor(w.tradeUser, job.key, "saveInvoice", bill({ lines: [{ description: "Labour", quantity: 2, unitPrice: 30, vatRate: null }] }), id));
    good(await as.contractor(w.tradeUser, job.key, "sendInvoice", id));
    refused(await as.contractor(w.tradeUser, job.key, "saveInvoice", bill(), id), /already been sent/);
    refused(await as.contractor(w.tradeUser, job.key, "deleteInvoice", id), /already been sent/);
    refused(await as.landlord(w.ownerId, w.orgId, "payInvoice", id, { amount: 10 }), /./);
    good(await as.landlord(w.ownerId, w.orgId, "approveInvoice", id));
    good(await as.landlord(w.ownerId, w.orgId, "payInvoice", id, { amount: 20.5, reference: "BACS 1" }));
    let i = (await ws()).invoices[0];
    expect(i).toMatchObject({ amount: 60, paidAmount: 20.5, status: "Partially paid" });
    refused(await as.landlord(w.ownerId, w.orgId, "payInvoice", id, { amount: 39.51 }));
    good(await as.landlord(w.ownerId, w.orgId, "payInvoice", id, {}));
    i = (await ws()).invoices[0];
    expect(i).toMatchObject({ paidAmount: 60, status: "Paid" });
    refused(await as.landlord(w.ownerId, w.orgId, "payInvoice", id, { amount: 1 }));
  });
  it("can be rejected with a reason, and a corrected one sent", async () => {
    const { job, id } = await submitted();
    good(await as.contractor(w.tradeUser, job.key, "sendInvoice", id));
    refused(await as.landlord(w.ownerId, w.orgId, "rejectInvoice", id, " "));
    good(await as.landlord(w.ownerId, w.orgId, "rejectInvoice", id, "Wrong hours"));
    refused(await as.landlord(w.ownerId, w.orgId, "approveInvoice", id));
    const second = good(await as.contractor(w.tradeUser, job.key, "saveInvoice", bill())).data as string;
    const rows = await db.select().from(invoices);
    expect(new Set(rows.map((r) => r.number)).size).toBe(2);
    expect(rows.find((r) => r.id === id)!.status).toBe("Rejected");
    expect(second).not.toBe(id);
  });
  it("gives every invoice its own number, even when several are saved at once", async () => {
    const { job } = await submitted();
    const made = await Promise.all(Array.from({ length: 6 }, () => as.contractor(w.tradeUser, job.key, "saveInvoice", bill())));
    made.forEach(good);
    const numbers = (await db.select().from(invoices)).map((r) => r.number);
    expect(new Set(numbers).size).toBe(7);
  });
  it("refuses VAT from a supplier with no VAT number, and works it out when there is one", async () => {
    const { job } = await submitted();
    const vat = bill({ lines: [{ description: "Boiler part", quantity: 1, unitPrice: 99.99, vatRate: 20 }] });
    refused(await as.contractor(w.tradeUser, job.key, "saveInvoice", vat), /VAT/);
    await db.update(businesses).set({ vatNumber: "GB123456789" }).where(eq(businesses.id, w.businessId));
    const id = good(await as.contractor(w.tradeUser, job.key, "saveInvoice", vat)).data as string;
    const [row] = await db.select().from(invoices).where(eq(invoices.id, id));
    expect(row).toMatchObject({ net: 9999, vat: 2000, total: 11999 });
    const seen = await readInvoice((await loadActor(w.tradeUser))!, id);
    const pdf = await invoicePdf(seen!.detail);
    expect(Buffer.from(pdf).subarray(0, 5).toString()).toBe("%PDF-");
  });
  it("keeps the supplier's details as they were when it was sent", async () => {
    const { job, id } = await submitted();
    good(await as.contractor(w.tradeUser, job.key, "sendInvoice", id));
    await db.update(businesses).set({ company: "Renamed Ltd" }).where(eq(businesses.id, w.businessId));
    const seen = await readInvoice((await loadActor(w.ownerId))!, id);
    expect(seen!.detail.supplier.name).toBe("Echo Trades");
  });
});

describe("two people at once", () => {
  it("can't pay the same invoice twice", async () => {
    const { job, id } = await submitted();
    good(await as.contractor(w.tradeUser, job.key, "sendInvoice", id));
    good(await as.landlord(w.ownerId, w.orgId, "approveInvoice", id));
    const both = await Promise.all([as.landlord(w.ownerId, w.orgId, "payInvoice", id, { amount: 60 }), as.landlord(w.ownerId, w.orgId, "payInvoice", id, { amount: 60 })]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect((await ws()).invoices[0].paidAmount).toBe(60);
  });
  it("don't lose each other's changes to a case", async () => {
    const made = good(await as.tenant(w.tenantUser, w.homeId, "report", report)).data as { id: string };
    await Promise.all(Array.from({ length: 8 }, (_, i) => as.landlord(w.ownerId, w.orgId, "addNote", made.id, `note ${i}`, "private")));
    expect((await db.select().from(caseEvents)).filter((e) => e.text?.startsWith("note"))).toHaveLength(8);
  });
});

describe("the daily job", () => {
  it("sends each reminder once", async () => {
    const soon = await document(w, { expiresAt: isoDate(addDays(today, 20)) });
    await document(w, { expiresAt: isoDate(addDays(today, 200)), category: "Insurance" });
    const { job, id } = await submitted({ issuedOn: isoDate(addDays(today, -40)), dueOn: isoDate(addDays(today, -10)) });
    good(await as.contractor(w.tradeUser, job.key, "sendInvoice", id));
    const first = await runDaily();
    expect(first).toMatchObject({ accounts: 1, reminders: 2, problems: 0 });
    expect((await ws()).notifications.map((n) => n.title)).toEqual(expect.arrayContaining(["Gas record runs out in 20 days", expect.stringMatching(/is 10 days overdue/)]));
    expect((await runDaily()).reminders).toBe(0);
    // A renewed certificate stops the reminders for the old one.
    await document(w, { expiresAt: isoDate(addDays(today, 400)) });
    await db.update(documents).set({ expiresAt: isoDate(addDays(today, 5)) }).where(eq(documents.id, soon.id));
    expect((await runDaily()).reminders).toBe(0);
  });
  it("says an email failed when there is nothing to send it with", async () => {
    await document(w, { expiresAt: isoDate(addDays(today, 5)) });
    const r = await runDaily();
    expect(r.emailsSent).toBe(0);
    expect((await db.select().from(emailOutbox)).every((e) => e.sentAt === null)).toBe(true);
  });
  it("removes former tenants' details when the landlord has asked for that, and not before", async () => {
    good(await as.tenant(w.tenantUser, w.homeId, "report", report));
    good(await as.landlord(w.ownerId, w.orgId, "moveOutTenant", w.homeId));
    await db.update(organisations).set({ keepFormerTenants: 12 });
    await db.update(tenants).set({ movedOutAt: addDays(today, -300) });
    expect((await runDaily()).removed).toBe(0);
    await db.update(tenants).set({ movedOutAt: addDays(today, -400) });
    expect((await runDaily()).removed).toBe(1);
    const [t] = await db.select().from(tenants);
    expect(t).toMatchObject({ name: "Former tenant", email: null, phone: null });
    expect((await db.select().from(caseEvents)).some((e) => e.author === "Echo tenant")).toBe(false);
  });
});

describe("deleting files", () => {
  it("remembers a file that storage would not delete, and tries again", async () => {
    const key = newStorageKey(w.orgId);
    // A folder where the file should be makes the delete fail.
    const stuck = path.join(process.env.STORAGE_DIR!, key);
    mkdirSync(stuck, { recursive: true });
    expect(await discardFiles([key])).toBe(1);
    await runDaily();
    expect(await db.select().from(fileDeletions)).toHaveLength(1);
    rmdirSync(stuck);
    await runDaily();
    expect(await db.select().from(fileDeletions)).toHaveLength(0);
  });
});

describe("a subscription that has ended", () => {
  it("makes the account read-only, while tenants can still report problems", async () => {
    await db.update(subscriptions).set({ status: "canceled", trialEndsAt: addDays(today, -1) });
    const made = good(await as.tenant(w.tenantUser, w.homeId, "report", report)).data as { id: string };
    const blocked = await as.landlord(w.ownerId, w.orgId, "saveProperty", { address: "2 New Street", city: "Leeds", postcode: "LS1 1AA", type: "Flat", bedrooms: 1, bathrooms: 1, rent: 500, tenancy: "Vacant" });
    refused(blocked);
    expect(made.id).toMatch(/^PM-/);
    expect((await ws()).cases).toHaveLength(1);
  });
});
