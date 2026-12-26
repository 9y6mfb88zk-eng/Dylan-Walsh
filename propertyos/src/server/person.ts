import "server-only";
import type { Person } from "@/features/account/me-type";
import { emailReady } from "./env";
import type { Actor } from "./session";

export const personOf = (a: Actor): Person => ({ name: a.name, email: a.email, phone: a.phone, twoFactor: a.twoFactor, mutedEmails: a.mutedEmails, emailReady: emailReady() });
