import { z } from "zod";

/**
 * All configuration comes from environment variables. Nothing here is ever sent to the browser.
 * See docs/CONFIGURATION.md for what each one does.
 */
const text = z.string().trim().min(1);
const optional = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), text.optional());
const flag = z.preprocess((v) => v === "true" || v === "1", z.boolean());

const Env = z.object({
  DATABASE_URL: text,
  DATABASE_POOL: z.coerce.number().int().positive().default(10),
  BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters. Create one with: openssl rand -base64 32"),
  APP_URL: z.url().default("http://localhost:3000").transform((u) => u.replace(/\/$/, "")),
  /** Header that holds the visitor's address behind your proxy. Used for rate limits only. */
  CLIENT_IP_HEADER: z.string().default("x-forwarded-for"),

  SMTP_URL: optional,
  EMAIL_FROM: optional,
  SUPPORT_EMAIL: optional,

  STORAGE_DRIVER: z.enum(["disk", "s3", "database"]).default("disk"),
  STORAGE_DIR: z.string().default("./storage"),
  S3_ENDPOINT: optional,
  S3_BUCKET: optional,
  S3_REGION: z.string().default("auto"),
  S3_ACCESS_KEY_ID: optional,
  S3_SECRET_ACCESS_KEY: optional,
  CLAMAV_HOST: optional,
  CLAMAV_PORT: z.coerce.number().default(3310),

  STRIPE_SECRET_KEY: optional,
  STRIPE_WEBHOOK_SECRET: optional,
  /** Live keys are refused unless this is set on purpose. */
  STRIPE_ALLOW_LIVE: flag,
  /** Lets Stripe Tax work out VAT at checkout. Needs a VAT registration set up in Stripe. */
  STRIPE_AUTOMATIC_TAX: flag,
  /** For automated tests only. */
  STRIPE_API_HOST: optional,

  CRON_SECRET: optional,
  AUDIT_RETENTION_MONTHS: z.coerce.number().int().positive().default(24),

  COMPANY_NAME: optional,
  COMPANY_NUMBER: optional,
  COMPANY_ADDRESS: optional,
  ICO_NUMBER: optional,
  LEGAL_REVIEWED: flag,
  /** Lets search engines list the public pages. Leave off until launch. */
  SEARCH_INDEXING: flag,

  ANALYTICS_SCRIPT_URL: optional,
  ANALYTICS_SITE_ID: optional,
});

export type Env = z.output<typeof Env>;
let cached: Env | undefined;

/** Read on first use, so a build does not need production secrets. */
export function env(): Env {
  if (cached) return cached;
  const parsed = Env.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`PropertyOS is not configured correctly:\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  if (parsed.data.STORAGE_DRIVER === "s3" && !(parsed.data.S3_ENDPOINT && parsed.data.S3_BUCKET && parsed.data.S3_ACCESS_KEY_ID && parsed.data.S3_SECRET_ACCESS_KEY)) {
    throw new Error("STORAGE_DRIVER is s3, so S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY are all needed.");
  }
  if (parsed.data.STRIPE_SECRET_KEY?.includes("_live_") && !parsed.data.STRIPE_ALLOW_LIVE) {
    throw new Error("A live Stripe key is set. Set STRIPE_ALLOW_LIVE=true only when you are ready to take real payments.");
  }
  return (cached = parsed.data);
}

export const isProduction = process.env.NODE_ENV === "production";
export const emailReady = () => Boolean(env().SMTP_URL && env().EMAIL_FROM);
export const billingReady = () => Boolean(env().STRIPE_SECRET_KEY && env().STRIPE_WEBHOOK_SECRET);
