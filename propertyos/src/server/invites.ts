import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { TRADES, type MemberRole } from "@/lib/types";
import { audit } from "./audit";
import { newCtx, type Ctx } from "./context";
import { db, scoped } from "./db";
import type { Mail } from "./email";
import { env } from "./env";
import { notFound, UserError } from "./errors";
import { businesses, contractors, invitations, memberships, organisations, tenants, user } from "./schema";
import type { Actor } from "./session";
import { limit } from "./throttle";

const DAYS = 14;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export interface Invite {
  link: string;
  to: string;
  mail: Mail;
}

/** Makes a single-use link tied to one email address. Any earlier link for the same person stops working. */
export async function createInvite(c: Ctx, input: { type: "team" | "tenant" | "contractor"; email: string; role?: MemberRole; tenantId?: string; contractorId?: string; name?: string }): Promise<Invite> {
  if (/\.(example|test|invalid)$/i.test(input.email)) throw new UserError("That is a made-up sample address, so nobody would get the invitation. Add a real one first.");
  await limit(`invite:${c.orgId}`, 150, 86_400, "You have sent a lot of invitations today. Please carry on tomorrow.");
  const token = randomBytes(32).toString("base64url");
  const same = input.type === "team" ? eq(invitations.email, input.email) : input.type === "tenant" ? eq(invitations.tenantId, input.tenantId!) : eq(invitations.contractorId, input.contractorId!);
  await c.tx.update(invitations).set({ revokedAt: c.now }).where(and(eq(invitations.orgId, c.orgId), eq(invitations.type, input.type), same, isNull(invitations.acceptedAt), isNull(invitations.revokedAt)));
  await c.tx.insert(invitations).values({ orgId: c.orgId, type: input.type, email: input.email, role: input.role, tenantId: input.tenantId, contractorId: input.contractorId, tokenHash: hash(token), invitedBy: c.user.id, expiresAt: new Date(Date.now() + DAYS * 86_400_000).toISOString() });
  const [org] = await c.tx.select({ name: organisations.name }).from(organisations).where(eq(organisations.id, c.orgId));
  const href = `/invite/${token}`;
  const what = {
    team: [`${c.user.name} has invited you to help manage ${org.name}'s properties in PropertyOS.`],
    tenant: [`${org.name} uses PropertyOS for repairs. You can report a problem, add photos and see when someone is coming, all from your phone.`, "It is free for tenants."],
    contractor: [`${org.name} would like to send you jobs through PropertyOS. You can see the details, send a price, agree a time and send your invoice in one place.`, "It is free for contractors."],
  }[input.type];
  return {
    link: env().APP_URL + href, to: input.email,
    mail: { template: `invite-${input.type}`, subject: `${org.name} has invited you to PropertyOS`, heading: input.name ? `Hello ${input.name}` : "You have an invitation", lines: what, button: { label: "Accept the invitation", href }, note: `This link is only for ${input.email}. It works once and expires in ${DAYS} days. If you were not expecting it, you can ignore this email.` },
  };
}

export async function findInvite(token: string) {
  if (!/^[\w-]{43}$/.test(token)) return undefined;
  const [row] = await db.select({ invite: invitations, org: organisations.name }).from(invitations).innerJoin(organisations, eq(organisations.id, invitations.orgId))
    .where(and(eq(invitations.tokenHash, hash(token)), isNull(invitations.acceptedAt), isNull(invitations.revokedAt), sql`${invitations.expiresAt} > now()`));
  return row;
}

/** Links the signed-in person to the account that invited them. The email addresses must match. */
export async function acceptInvite(actor: Actor, token: string): Promise<string> {
  const found = await findInvite(token);
  if (!found) throw notFound("That invitation has been used, has expired or");
  const { invite } = found;
  if (invite.email !== actor.email.toLowerCase()) throw new UserError(`This invitation is for ${invite.email}. Sign in with that address to accept it.`);

  let businessId = actor.business?.id;
  if (invite.type === "contractor" && !businessId) {
    const [card] = await db.select().from(contractors).where(eq(contractors.id, invite.contractorId!));
    if (!card) throw notFound("That contractor record");
    // Starts from what the landlord recorded. The contractor can correct it in their settings.
    const [made] = await db.insert(businesses).values({ ownerId: actor.id, company: card.company, contactName: actor.name, email: actor.email, phone: card.phone, trade: TRADES.includes(card.trade) ? card.trade : "General maintenance", area: card.area }).returning({ id: businesses.id });
    businessId = made.id;
  }
  await scoped(invite.orgId, async (tx) => {
    const c = newCtx(tx, invite.orgId, actor);
    const [mine] = await tx.update(invitations).set({ acceptedAt: c.now }).where(and(eq(invitations.id, invite.id), isNull(invitations.acceptedAt))).returning({ id: invitations.id });
    if (!mine) throw new UserError("This invitation has already been used.");
    if (invite.type === "team") await tx.insert(memberships).values({ orgId: invite.orgId, userId: actor.id, role: invite.role! }).onConflictDoNothing();
    if (invite.type === "tenant") {
      const [row] = await tx.update(tenants).set({ userId: actor.id }).where(and(eq(tenants.id, invite.tenantId!), isNull(tenants.movedOutAt))).returning({ id: tenants.id });
      if (!row) throw new UserError("Your landlord has ended this tenancy, so the invitation no longer works.");
    }
    if (invite.type === "contractor") {
      const [already] = await tx.select({ id: contractors.id }).from(contractors).where(and(eq(contractors.orgId, invite.orgId), eq(contractors.businessId, businessId!)));
      if (already && already.id !== invite.contractorId) throw new UserError("Your business is already linked to this landlord.");
      await tx.update(contractors).set({ businessId }).where(eq(contractors.id, invite.contractorId!));
    }
    await audit(tx, { orgId: invite.orgId, userId: actor.id, actor: actor.name, action: `invite.accepted.${invite.type}` });
  });
  if (invite.type === "team") await db.update(user).set({ activeOrgId: invite.orgId }).where(eq(user.id, actor.id));
  return { team: "/app", tenant: "/tenant", contractor: "/contractor" }[invite.type];
}
