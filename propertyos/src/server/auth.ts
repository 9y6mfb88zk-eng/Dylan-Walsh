import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { audit } from "./audit";
import { db } from "./db";
import { sendPrivate } from "./email";
import { personName } from "./input";
import { emailReady, env, isProduction } from "./env";
import * as schema from "./schema";
import { clear, count, current } from "./throttle";

const LOCK_AFTER = 8;
const LOCK_SECONDS = 15 * 60;
const lockKey = (email: unknown) => `signin:${String(email).trim().toLowerCase()}`;

const NEEDS_EMAIL = ["/sign-up/email", "/change-email", "/request-password-reset", "/send-verification-email"];

function create() {
  const e = env();
  const https = e.APP_URL.startsWith("https://");
  if (isProduction && !https && !/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(e.APP_URL)) throw new Error("APP_URL must start with https:// in production.");
  return betterAuth({
    appName: "PropertyOS",
    baseURL: e.APP_URL,
    secret: e.BETTER_AUTH_SECRET,
    trustedOrigins: [e.APP_URL],
    telemetry: { enabled: false },
    // Parts of the library PropertyOS does not use. Profiles are changed through our own checked action.
    disabledPaths: ["/update-user", "/update-session", "/delete-user", "/delete-user/callback", "/sign-in/social", "/link-social", "/unlink-account", "/list-accounts", "/account-info", "/refresh-token", "/get-access-token", "/two-factor/send-otp", "/two-factor/verify-otp", "/set-password"],
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        void sendPrivate(user.email, {
          template: "password-reset", subject: "Reset your PropertyOS password", heading: "Reset your password",
          lines: [`Hello ${user.name},`, "Use the button below to choose a new password. The link works once and expires in an hour."],
          button: { label: "Choose a new password", href: `/reset-password?token=${encodeURIComponent(token)}` },
          note: "If you did not ask for this, you can ignore this email. Your password has not changed.",
        });
      },
      onPasswordReset: async ({ user }) => {
        await clear(lockKey(user.email));
        await audit(db, { userId: user.id, actor: user.name, action: "password.reset" });
      },
      onExistingUserSignUp: async ({ user }) => {
        void sendPrivate(user.email, {
          template: "already-registered", subject: "You already have a PropertyOS account", heading: "You already have an account",
          lines: ["Someone, perhaps you, tried to register with this email address. You already have an account, so there is nothing to set up."],
          button: { label: "Sign in", href: "/sign-in" }, note: "Forgotten your password? Choose “Forgotten password” on the sign-in page.",
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user, url }) => {
        void sendPrivate(user.email, {
          template: "verify-email", subject: "Confirm your email address", heading: "Confirm your email address",
          // No name here: anyone can type any name and any address into the form, and this must not carry their words.
          lines: ["Confirm that this is your email address to use it with PropertyOS. The link expires in 24 hours."],
          button: { label: "Confirm email address", href: url }, note: "If you were not expecting this, you can ignore this email.",
        });
      },
    },
    user: {
      additionalFields: {
        kind: { type: [...schema.USER_KINDS], required: false, defaultValue: "landlord", input: true },
        phone: { type: "string", required: false, input: false },
        platformAdmin: { type: "boolean", required: false, defaultValue: false, input: false },
        suspendedAt: { type: "string", required: false, input: false },
        activeOrgId: { type: "string", required: false, input: false },
        mutedEmails: { type: "string[]", required: false, input: false },
        termsAcceptedAt: { type: "string", required: false, input: false },
      },
      changeEmail: {
        enabled: true,
        // The current address has to agree first, so a stolen session cannot take the account over.
        sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
          void sendPrivate(user.email, {
            template: "change-email", subject: "Confirm your new email address", heading: "Change your sign-in email?",
            lines: [`Hello ${user.name},`, `You asked to change your PropertyOS sign-in from ${user.email} to ${newEmail}. Confirm here, then use the link we send to the new address.`],
            button: { label: "Yes, change it", href: url }, note: "If you did not ask for this, ignore this email and change your password.",
          });
        },
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24, freshAge: 60 * 30 },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-up/email": { window: 3600, max: 10 },
        "/request-password-reset": { window: 3600, max: 6 },
        "/reset-password": { window: 600, max: 10 },
        "/send-verification-email": { window: 3600, max: 6 },
        "/two-factor/*": { window: 60, max: 8 },
        "/get-session": false,
      },
    },
    advanced: {
      cookiePrefix: "propertyos",
      useSecureCookies: https,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: https, path: "/" },
      ipAddress: { ipAddressHeaders: [e.CLIENT_IP_HEADER] },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const name = personName.safeParse(user.name);
            if (!name.success) throw new APIError("BAD_REQUEST", { message: "Enter your name, without a web address." });
            return { data: { ...user, name: name.data, termsAcceptedAt: new Date().toISOString() } };
          },
          after: async (user) => audit(db, { userId: user.id, actor: user.name, action: "account.registered" }),
        },
      },
      session: {
        create: {
          before: async (session) => {
            const [who] = await db.select({ suspendedAt: schema.user.suspendedAt }).from(schema.user).where(eq(schema.user.id, session.userId));
            if (who?.suspendedAt) throw new APIError("FORBIDDEN", { message: "This account has been suspended. Contact support." });
            // Browser details are not needed to run the service.
            return { data: { ...session, userAgent: null, ipAddress: null } };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (NEEDS_EMAIL.includes(ctx.path) && isProduction && !emailReady()) {
          throw new APIError("SERVICE_UNAVAILABLE", { message: "Email is not set up on this server yet, so we can't send you a link. Please try again later." });
        }
        if (ctx.path === "/sign-in/email" && (await current(lockKey(ctx.body?.email))) >= LOCK_AFTER) {
          throw new APIError("TOO_MANY_REQUESTS", { message: "Too many attempts. Wait 15 minutes, or reset your password." });
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") return;
        const failed = ctx.context.returned instanceof APIError;
        if (!failed) await clear(lockKey(ctx.body?.email));
        else if ((ctx.context.returned as APIError).status === "UNAUTHORIZED") {
          if ((await count(lockKey(ctx.body?.email), LOCK_SECONDS)) === LOCK_AFTER) {
            await audit(db, { actor: "Sign-in", action: "signin.locked", detail: "Too many wrong passwords for one address" });
          }
        }
      }),
    },
    plugins: [twoFactor({ issuer: "PropertyOS", skipVerificationOnEnable: false }), nextCookies()],
  });
}

let instance: ReturnType<typeof create> | undefined;
/** Created on first use, so building the app does not need secrets. */
export const auth = () => (instance ??= create());
