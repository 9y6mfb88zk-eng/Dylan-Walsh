import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { CONSENT_COOKIE, readConsent } from "@/lib/consent";
import { env } from "./env";

/** The analytics script, if one has been set up. It only loads after someone agrees. */
export function analytics() {
  const { ANALYTICS_SCRIPT_URL: src, ANALYTICS_SITE_ID: site } = env();
  return src && site ? { src, site } : undefined;
}

export async function consentState() {
  const a = analytics();
  const version = a ? createHash("sha256").update(a.src).digest("hex").slice(0, 8) : "none";
  return { version, inUse: Boolean(a), choice: readConsent((await cookies()).get(CONSENT_COOKIE)?.value, version) };
}
