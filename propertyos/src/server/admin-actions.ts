"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import type { Outcome } from "./account-actions";
import { audit } from "./audit";
import { db } from "./db";
import { flushEmails } from "./email";
import { emailReady } from "./env";
import { explain, forbidden, UserError } from "./errors";
import * as inp from "./input";
import { contactMessages, organisations, session, user } from "./schema";
import { getActor, type Actor } from "./session";

async function admin(where: string, work: (actor: Actor) => Promise<string>): Promise<Outcome> {
  try {
    const actor = await getActor();
    // Two-step sign-in is required here because these actions reach across customers.
    if (!actor?.admin || !actor.twoFactor) throw forbidden();
    const message = await work(actor);
    refresh();
    return { ok: true, message };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, message: inp.firstProblem(e) };
    return { ok: false, message: explain(e, where).message };
  }
}

export const setSuspended = async (orgId: string, suspended: boolean) =>
  admin("admin.suspend", async (actor) => {
    const [org] = await db.update(organisations).set({ suspendedAt: suspended ? new Date().toISOString() : null }).where(eq(organisations.id, z.uuid().parse(orgId))).returning({ name: organisations.name });
    if (!org) throw new UserError("That account no longer exists.");
    await audit(db, { orgId, userId: actor.id, actor: "PropertyOS support", action: suspended ? "account.suspended" : "account.restored" });
    await audit(db, { userId: actor.id, actor: actor.name, action: suspended ? "admin.suspend" : "admin.restore", detail: org.name });
    return suspended ? `${org.name} suspended` : `${org.name} restored`;
  });

/** Stops one person signing in, and signs them out everywhere. */
export const setPersonSuspended = async (address: string, suspended: boolean) =>
  admin("admin.person", async (actor) => {
    const email = inp.email.parse(address);
    if (email === actor.email.toLowerCase()) throw new UserError("You can't suspend yourself.");
    const [row] = await db.update(user).set({ suspendedAt: suspended ? new Date().toISOString() : null }).where(eq(user.email, email)).returning({ id: user.id });
    if (!row) throw new UserError("Nobody has registered with that address.");
    if (suspended) await db.delete(session).where(eq(session.userId, row.id));
    await audit(db, { userId: actor.id, actor: actor.name, action: suspended ? "admin.person.suspend" : "admin.person.restore", detail: row.id });
    return suspended ? "That person can no longer sign in" : "That person can sign in again";
  });

export const resolveMessage = async (id: string) =>
  admin("admin.message", async () => {
    await db.update(contactMessages).set({ resolvedAt: new Date().toISOString() }).where(eq(contactMessages.id, z.uuid().parse(id)));
    return "Marked as dealt with";
  });

export const retryEmails = async () =>
  admin("admin.emails", async () => {
    if (!emailReady()) throw new UserError("Email is not set up, so nothing can be sent.");
    const { sent, failed } = await flushEmails();
    return `${sent} sent, ${failed} failed`;
  });
