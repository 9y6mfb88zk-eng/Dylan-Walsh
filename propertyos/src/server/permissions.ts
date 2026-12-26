import { forbidden } from "./errors";
import type { MemberRole } from "@/lib/types";

export const PERMISSIONS = {
  /** Handle cases, visits, messages and documents. */
  work: ["owner", "manager", "coordinator"],
  /** Approve quotations and invoices, record payments. */
  spend: ["owner", "manager"],
  /** Add, change and remove properties, tenants and contractors. */
  manage: ["owner", "manager"],
  /** Team, billing, account details, export and closing the account. */
  own: ["owner"],
  /** Anyone who can see the account. */
  view: ["owner", "manager", "coordinator", "viewer"],
} as const satisfies Record<string, readonly MemberRole[]>;

export type Permission = keyof typeof PERMISSIONS;
export const can = (role: MemberRole, permission: Permission) => (PERMISSIONS[permission] as readonly MemberRole[]).includes(role);
export function need(role: MemberRole, permission: Permission) {
  if (!can(role, permission)) throw forbidden(permission === "own" ? "Only the account owner can do that." : "Your role does not allow that. Ask the account owner if you need it.");
}
