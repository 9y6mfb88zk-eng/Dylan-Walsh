import "server-only";
import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "./db";
import { UserError } from "./errors";
import { deleteFile } from "./files";
import { audit } from "./audit";
import { files, memberships, organisations, subscriptions, user } from "./schema";
import type { Actor } from "./session";

/** Accounts this person owns alone, split by whether anyone else is on the team. */
async function soleOwnerships(userId: string) {
  const mine = (await db.select({ orgId: memberships.orgId }).from(memberships).where(and(eq(memberships.userId, userId), eq(memberships.role, "owner")))).map((m) => m.orgId);
  if (!mine.length) return { shared: [], alone: [] };
  const others = await db.select().from(memberships).where(and(inArray(memberships.orgId, mine), ne(memberships.userId, userId)));
  const sole = mine.filter((id) => !others.some((o) => o.orgId === id && o.role === "owner"));
  return { shared: sole.filter((id) => others.some((o) => o.orgId === id)), alone: sole.filter((id) => !others.some((o) => o.orgId === id)) };
}

async function mustNotBeBilled(orgId: string) {
  const [s] = await db.select().from(subscriptions).where(eq(subscriptions.orgId, orgId));
  if (s?.stripeSubscriptionId && !s.cancelAtPeriodEnd && ["active", "trialing", "past_due", "unpaid"].includes(s.status)) throw new UserError("Cancel your subscription in Settings, Billing first, so you are not charged again.");
}

/** Deletes a landlord account and everything in it, including stored files. */
export async function deleteOrganisation(orgId: string, by: Actor) {
  await mustNotBeBilled(orgId);
  const stored = await db.select({ key: files.storageKey }).from(files).where(eq(files.orgId, orgId));
  await db.delete(organisations).where(eq(organisations.id, orgId));
  await audit(db, { orgId, userId: by.id, actor: by.name, action: "account.closed" });
  const failed = (await Promise.allSettled(stored.map((f) => deleteFile(f.key)))).filter((r) => r.status === "rejected").length;
  if (failed) console.error(JSON.stringify({ level: "error", where: "account.closed", message: `${failed} stored files could not be deleted`, orgId }));
}

/** Deletes a person's sign-in. Landlords keep their own records of repairs and invoices, without the link to this person. */
export async function deletePerson(actor: Actor) {
  const { shared, alone } = await soleOwnerships(actor.id);
  if (shared.length) throw new UserError("Other people use an account that only you own. Make someone else an owner, or remove them, before you delete your sign-in.");
  for (const orgId of alone) await mustNotBeBilled(orgId);
  for (const orgId of alone) await deleteOrganisation(orgId, actor);
  await db.delete(user).where(eq(user.id, actor.id));
  await audit(db, { userId: actor.id, actor: "Deleted person", action: "person.deleted" });
}
