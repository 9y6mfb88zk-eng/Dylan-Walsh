export const CONSENT_COOKIE = "pos_consent";
const MONTHS = 6;

/** What the visitor chose. Undefined means they have not been asked, or what we use has changed since. */
export type Consent = { analytics: boolean } | undefined;

/** The version changes when analytics is switched on or replaced, so an old answer is never reused for something new. */
export function readConsent(value: string | undefined, version: string): Consent {
  const [v, a] = (value ?? "").split(".");
  return v === version && (a === "1" || a === "0") ? { analytics: a === "1" } : undefined;
}

export const consentCookie = (analytics: boolean, version: string, secure: boolean) => `${CONSENT_COOKIE}=${version}.${analytics ? 1 : 0}; path=/; max-age=${60 * 60 * 24 * 30 * MONTHS}; samesite=lax${secure ? "; secure" : ""}`;
