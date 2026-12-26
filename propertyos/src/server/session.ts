import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { MemberRole } from "@/lib/types";
import { auth } from "./auth";
import { db } from "./db";
import { businesses, memberships, organisations, tenants, user } from "./schema";

export interface Membership {
  orgId: string;
  name: string;
  role: MemberRole;
  suspended: boolean;
}

/** The signed-in person and everything they have access to. */
export interface Actor {
  id: string;
  name: string;
  email: string;
  phone?: string;
  kind: "landlord" | "tenant" | "contractor";
  admin: boolean;
  twoFactor: boolean;
  mutedEmails: string[];
  activeOrgId?: string;
  memberships: Membership[];
  tenancies: { id: string; orgId: string; propertyId: string }[];
  business?: typeof businesses.$inferSelect;
}

export async function loadActor(userId: string): Promise<Actor | undefined> {
  const [[u], member, homes, [business]] = await Promise.all([
    db.select().from(user).where(eq(user.id, userId)),
    db.select({ orgId: organisations.id, name: organisations.name, role: memberships.role, suspendedAt: organisations.suspendedAt }).from(memberships).innerJoin(organisations, eq(organisations.id, memberships.orgId)).where(eq(memberships.userId, userId)).orderBy(asc(memberships.createdAt)),
    db.select({ id: tenants.id, orgId: tenants.orgId, propertyId: tenants.propertyId }).from(tenants).innerJoin(organisations, eq(organisations.id, tenants.orgId)).where(and(eq(tenants.userId, userId), isNull(tenants.movedOutAt), isNull(organisations.suspendedAt))).orderBy(asc(tenants.createdAt)),
    db.select().from(businesses).where(eq(businesses.ownerId, userId)),
  ]);
  if (!u || u.suspendedAt || !u.emailVerified) return undefined;
  return {
    id: u.id, name: u.name, email: u.email, phone: u.phone ?? undefined, kind: u.kind, admin: u.platformAdmin, twoFactor: Boolean(u.twoFactorEnabled), mutedEmails: u.mutedEmails, activeOrgId: u.activeOrgId ?? undefined,
    memberships: member.map(({ suspendedAt, ...m }) => ({ ...m, suspended: Boolean(suspendedAt) })),
    tenancies: homes,
    business,
  };
}

/** Undefined when nobody is signed in. Looked up once per request. */
export const getActor = cache(async (): Promise<Actor | undefined> => {
  const session = await auth().api.getSession({ headers: await headers() });
  return session ? loadActor(session.user.id) : undefined;
});

export async function requireActor(next?: string): Promise<Actor> {
  return (await getActor()) ?? redirect(next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in");
}

export const activeMembership = (a: Actor) => {
  const open = a.memberships.filter((m) => !m.suspended);
  return open.find((m) => m.orgId === a.activeOrgId) ?? open[0];
};

/** The parts of PropertyOS this person can open, for moving between them. */
export function areasOf(a: Actor) {
  return [
    activeMembership(a) && { href: "/app", label: "Landlord dashboard" },
    a.tenancies.length && { href: "/tenant", label: "Tenant portal" },
    a.business && { href: "/contractor", label: "Contractor portal" },
    a.admin && { href: "/admin", label: "Platform admin" },
  ].filter((x) => typeof x === "object");
}

/** Where someone belongs after signing in. */
export function homeFor(a: Actor): string {
  if (activeMembership(a)) return "/app";
  if (a.tenancies.length) return "/tenant";
  if (a.business) return "/contractor";
  if (a.admin) return "/admin";
  return "/welcome";
}
