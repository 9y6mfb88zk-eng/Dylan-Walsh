"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { contractorActions, linksOf, type ContractorActions, type JobCtx } from "./actions/contractor";
import { landlordActions, type Def, type Done, type LandlordActions } from "./actions/landlord";
import { homeOf, tenantActions, type TenantActions } from "./actions/tenant";
import { newCtx, type Ctx } from "./context";
import { scoped } from "./db";
import { flushEmails, sendPrivate } from "./email";
import { explain, forbidden, UserError } from "./errors";
import { deleteFile } from "./files";
import { firstProblem } from "./input";
import { need } from "./permissions";
import { lockReason, subscriptionOf } from "./plan";
import { cases } from "./schema";
import { getActor } from "./session";
import { limit } from "./throttle";
import { patchFor, type Patch } from "./workspace";

/**
 * The only way the browser changes a customer's records. Each action in the registries states what
 * input it accepts and who may run it, and nothing runs until both have been checked here.
 * Next.js also refuses requests to these functions that come from another website.
 */

export type Result = { ok: true; message?: string; data?: unknown; link?: string; patch?: Patch } | { ok: false; message: string };

const has = <T extends object>(table: T, name: PropertyKey): name is keyof T => Object.hasOwn(table, name);

function parse<A extends unknown[]>(schema: z.ZodType<A>, args: unknown[]): A {
  const parsed = schema.safeParse(args);
  if (!parsed.success) throw new UserError(firstProblem(parsed.error));
  return parsed.data;
}

/** Things that must wait until the change is safely saved. */
async function afterSaving(c: Ctx, done: Done | string | void): Promise<{ message?: string; data?: unknown; link?: string }> {
  const { message, data, invite }: Done = typeof done === "string" ? { message: done } : (done ?? {});
  // A file that cannot be deleted now is picked up by the daily job.
  await Promise.allSettled(c.orphans.map(deleteFile));
  if (c.emails.length) void flushEmails(c.emails).catch((e) => explain(e, "email"));
  if (!invite) return { message, data };
  const sent = await sendPrivate(invite.to, invite.mail, c.orgId);
  return { message: sent ? `Invitation sent to ${invite.to}` : "The invitation is ready, but it was not emailed. Copy the link and send it yourself.", link: invite.link, data: { sent } };
}

async function signedIn() {
  const actor = await getActor();
  if (!actor) throw new UserError("You have been signed out. Sign in again to carry on.", 401);
  await limit(`change:${actor.id}`, 240, 60, "That is a lot of changes at once. Wait a minute and try again.");
  return actor;
}

export async function landlord<K extends keyof LandlordActions>(orgId: string, name: K, args: unknown[]): Promise<Result> {
  try {
    const actor = await signedIn();
    // The account the page was showing, so a second tab cannot change the wrong one.
    const m = actor.memberships.find((x) => x.orgId === orgId && !x.suspended);
    if (!m || !has(landlordActions, name)) throw forbidden();
    const action = landlordActions[name] as unknown as Def;
    need(m.role, action.need);
    const input = parse(action.args, args);
    const { done, c, patch } = await scoped(m.orgId, async (tx) => {
      const locked = action.evenIfLocked ? undefined : lockReason(await subscriptionOf(tx, m.orgId));
      if (locked) throw forbidden(locked);
      const c = newCtx(tx, m.orgId, actor);
      c.role = m.role;
      const done = await action.run(c, ...input);
      return { done, c, patch: await patchFor(c) };
    });
    patch.now = new Date().toISOString();
    return { ok: true, ...(await afterSaving(c, done)), patch };
  } catch (e) {
    return { ok: false, message: explain(e, `landlord.${String(name)}`).message };
  }
}

export async function tenant<K extends keyof TenantActions>(homeId: string, name: K, args: unknown[]): Promise<Result> {
  try {
    const actor = await signedIn();
    const home = homeOf(actor, homeId);
    if (!home || home.id !== homeId || !has(tenantActions, name)) throw forbidden();
    const action = tenantActions[name] as unknown as { args: z.ZodType<unknown[]>; run: (c: Ctx, h: typeof home, ...a: unknown[]) => Promise<Done | string | void> };
    const input = parse(action.args, args);
    const { done, c } = await scoped(home.orgId, async (tx) => {
      const c = newCtx(tx, home.orgId, actor);
      return { done: await action.run(c, home, ...input), c };
    });
    const out = await afterSaving(c, done);
    refresh();
    return { ok: true, ...out };
  } catch (e) {
    return { ok: false, message: explain(e, `tenant.${String(name)}`).message };
  }
}

export async function contractor<K extends keyof ContractorActions>(jobKey: string, name: K, args: unknown[]): Promise<Result> {
  try {
    const actor = await signedIn();
    if (!actor.business || !has(contractorActions, name) || !z.uuid().safeParse(jobKey).success) throw forbidden();
    const action = contractorActions[name] as unknown as { args: z.ZodType<unknown[]>; run: (c: Ctx, j: JobCtx, ...a: unknown[]) => Promise<Done | string | void> };
    const input = parse(action.args, args);
    const business = actor.business;
    for (const link of await linksOf(business.id)) {
      const found = await scoped(link.orgId, async (tx) => {
        const [mine] = await tx.select({ id: cases.id }).from(cases).where(and(eq(cases.orgId, link.orgId), eq(cases.id, jobKey), eq(cases.contractorId, link.contractorId))).limit(1);
        if (!mine) return undefined;
        const c = newCtx(tx, link.orgId, actor, business.company);
        return { done: await action.run(c, { key: jobKey, contractorId: link.contractorId, business }, ...input), c };
      });
      if (!found) continue;
      const out = await afterSaving(found.c, found.done);
      refresh();
      return { ok: true, ...out };
    }
    throw forbidden("This job is no longer assigned to you.");
  } catch (e) {
    return { ok: false, message: explain(e, `contractor.${String(name)}`).message };
  }
}
