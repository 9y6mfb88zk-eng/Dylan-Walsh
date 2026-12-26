"use server";

import { and, eq, isNull } from "drizzle-orm";
import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { NOTIFICATION_KINDS } from "@/lib/types";
import { deleteOrganisation, deletePerson } from "./account";
import { saveBusiness } from "./actions/contractor";
import { audit } from "./audit";
import { auth } from "./auth";
import { checkoutUrl, portalUrl } from "./billing";
import { db, scoped } from "./db";
import { sendPrivate } from "./email";
import { env } from "./env";
import { explain, forbidden, UserError } from "./errors";
import * as inp from "./input";
import { acceptInvite } from "./invites";
import { startTrial } from "./plan";
import { contactMessages, contractors, memberships, notifications, organisations, tenants, user } from "./schema";
import { getActor, type Actor } from "./session";
import { limit } from "./throttle";
import { HOME_COOKIE } from "./cookies";

/** Changes a person makes to their own sign-in, and the steps before they have an account to work in. */

export type Outcome = { ok: true; message?: string; to?: string } | { ok: false; message: string };

async function act(where: string, work: (actor: Actor) => Promise<Omit<Extract<Outcome, { ok: true }>, "ok"> | void>): Promise<Outcome> {
  try {
    const actor = await getActor();
    if (!actor) throw new UserError("You have been signed out. Sign in again to carry on.", 401);
    await limit(`change:${actor.id}`, 240, 60);
    return { ok: true, ...(await work(actor)) };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, message: inp.firstProblem(e) };
    return { ok: false, message: explain(e, where).message };
  }
}

export const markNotifications = async (id?: string) =>
  act("notifications", async (actor) => {
    const one = id === undefined ? undefined : z.uuid().parse(id);
    await db.update(notifications).set({ readAt: new Date().toISOString() }).where(and(eq(notifications.userId, actor.id), isNull(notifications.readAt), one ? eq(notifications.id, one) : undefined));
  });

export const saveProfile = async (input: { name: string; phone?: string }) =>
  act("profile", async (actor) => {
    const p = z.object({ name: inp.line(100, "Your name"), phone: inp.phone }).parse(input);
    await db.update(user).set({ name: p.name, phone: p.phone ?? null, updatedAt: new Date() }).where(eq(user.id, actor.id));
    refresh();
    return { message: "Profile saved" };
  });

export const saveEmailChoices = async (muted: string[]) =>
  act("emails", async (actor) => {
    await db.update(user).set({ mutedEmails: z.array(z.enum(NOTIFICATION_KINDS)).parse(muted) }).where(eq(user.id, actor.id));
    refresh();
    return { message: "Email choices saved" };
  });

export const switchAccount = async (orgId: string) =>
  act("switch", async (actor) => {
    if (!actor.memberships.some((m) => m.orgId === orgId && !m.suspended)) throw forbidden();
    await db.update(user).set({ activeOrgId: orgId }).where(eq(user.id, actor.id));
    return { to: "/app" };
  });

/** The first step after registering as a landlord. */
export const openAccount = async (input: { name: string }) =>
  act("onboarding", async (actor) => {
    const { name } = z.object({ name: inp.line(100, "The account name") }).parse(input);
    if (actor.memberships.some((m) => m.role === "owner")) throw new UserError("You already have an account.");
    const orgId = await db.transaction(async (tx) => {
      const [org] = await tx.insert(organisations).values({ name, billingName: name, email: actor.email }).returning({ id: organisations.id });
      await tx.insert(memberships).values({ orgId: org.id, userId: actor.id, role: "owner" });
      await startTrial(tx, org.id);
      await tx.update(user).set({ activeOrgId: org.id }).where(eq(user.id, actor.id));
      await audit(tx, { orgId: org.id, userId: actor.id, actor: actor.name, action: "account.opened" });
      return org.id;
    });
    return { to: orgId ? "/app" : "/welcome" };
  });

export const saveBusinessDetails = async (input: unknown) =>
  act("business", async (actor) => {
    await saveBusiness(actor, input);
    refresh();
    return { message: "Business details saved", to: "/contractor" };
  });

export const acceptInvitation = async (token: string) => act("invite", async (actor) => ({ to: await acceptInvite(actor, token) }));

/** Stops using the tenant or contractor portal for one landlord. The landlord keeps their own record. */
export const leave = async (kind: "tenant" | "contractor" | "team", id: string) =>
  act("leave", async (actor) => {
    if (kind === "team") {
      const m = actor.memberships.find((x) => x.orgId === id);
      if (!m) throw forbidden();
      if (m.role === "owner") throw new UserError("Owners can't leave. Make someone else an owner and ask them to remove you, or close the account.");
      await db.delete(memberships).where(and(eq(memberships.orgId, id), eq(memberships.userId, actor.id)));
      await audit(db, { orgId: id, userId: actor.id, actor: actor.name, action: "member.left" });
      return { to: "/" };
    }
    if (kind === "tenant") {
      const home = actor.tenancies.find((t) => t.id === id);
      if (!home) throw forbidden();
      await scoped(home.orgId, (tx) => tx.update(tenants).set({ userId: null }).where(eq(tenants.id, id)));
      return { to: "/" };
    }
    if (!actor.business) throw forbidden();
    const business = actor.business;
    await scoped(z.uuid().parse(id), (tx) => tx.update(contractors).set({ businessId: null }).where(eq(contractors.businessId, business.id)));
    refresh();
    return { message: "Removed" };
  });

async function checkPassword(password: string, actor: Actor) {
  await limit(`password:${actor.id}`, 6, 900, "Too many attempts. Wait 15 minutes and try again.");
  try {
    await auth().api.verifyPassword({ body: { password: z.string().min(1).max(128).parse(password) }, headers: await headers() });
  } catch {
    throw new UserError("That password isn't right.");
  }
}

export const closeAccount = async (orgId: string, typedName: string, password: string) =>
  act("close", async (actor) => {
    const m = actor.memberships.find((x) => x.orgId === orgId && x.role === "owner");
    if (!m) throw forbidden("Only the account owner can do that.");
    if (typedName.trim() !== m.name) throw new UserError("Type the account name exactly as shown.");
    await checkPassword(password, actor);
    await deleteOrganisation(orgId, actor);
    return { to: "/welcome" };
  });

export const deleteMe = async (password: string) =>
  act("delete-person", async (actor) => {
    await checkPassword(password, actor);
    await deletePerson(actor);
    return { to: "/goodbye" };
  });

/** The public contact form. Anyone can use it, so it is limited by address and holds a hidden field that only bots fill in. */
export async function sendMessage(input: { name: string; email: string; topic: string; message: string; website?: string }): Promise<Outcome> {
  try {
    const from = (await headers()).get(env().CLIENT_IP_HEADER)?.split(",")[0].trim() ?? "unknown";
    await limit(`contact:${from}`, 5, 3600, "You have sent several messages. Please try again in an hour.");
    const m = z.object({ name: inp.line(100, "Your name"), email: inp.email, topic: z.enum(["sales", "support", "privacy", "security"]), message: inp.prose(4000, "Your message") }).parse(input);
    if (input.website) return { ok: true };
    const [row] = await db.insert(contactMessages).values(m).returning({ id: contactMessages.id });
    // Kept in the admin area whether or not email works, so nothing is lost.
    if (env().SUPPORT_EMAIL) void sendPrivate(env().SUPPORT_EMAIL!, { template: "contact", subject: `New ${m.topic} message`, heading: `New ${m.topic} message`, lines: [`From ${m.name}, ${m.email}.`, m.message], button: { label: "Open in admin", href: "/admin" } }).catch((e) => explain(e, "contact"));
    return { ok: true, message: row.id };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, message: inp.firstProblem(e) };
    return { ok: false, message: explain(e, "contact").message };
  }
}

/** For someone renting more than one home. */
export const chooseHome = async (id: string) =>
  act("home", async (actor) => {
    if (!actor.tenancies.some((t) => t.id === id)) throw forbidden();
    (await cookies()).set(HOME_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: env().APP_URL.startsWith("https://"), path: "/tenant", maxAge: 60 * 60 * 24 * 180 });
  });

/** Sends an owner to Stripe's own pages to pay, change plan or cancel. */
export const openBilling = async (orgId: string, choice?: { plan: string; interval: "month" | "year" }) =>
  act("billing", async (actor) => {
    if (!actor.memberships.some((m) => m.orgId === orgId && m.role === "owner" && !m.suspended)) throw forbidden("Only the account owner can change the plan.");
    await limit(`billing:${orgId}`, 20, 3600);
    const picked = choice && z.object({ plan: z.string().max(40), interval: z.enum(["month", "year"]) }).parse(choice);
    return { to: picked ? await checkoutUrl(orgId, actor, picked.plan, picked.interval) : await portalUrl(orgId, actor) };
  });
