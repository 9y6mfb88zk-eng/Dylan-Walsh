import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { vi } from "vitest";

const url = process.env.TEST_DATABASE_URL ?? "postgres://propertyos:dev@127.0.0.1:5544/propertyos_test";
if (!/_test(\?|$)/.test(url)) throw new Error("These tests wipe their database, so its name must end in _test.");
Object.assign(process.env, {
  DATABASE_URL: url,
  BETTER_AUTH_SECRET: "integration-tests-only-not-a-real-secret-0123",
  APP_URL: "http://localhost:3000",
  STORAGE_DIR: mkdtempSync(path.join(tmpdir(), "propertyos-test-")),
  STRIPE_SECRET_KEY: "sk_test_integration",
  STRIPE_WEBHOOK_SECRET: "whsec_integration",
  STRIPE_PRICE_STARTER_MONTH: "price_starter_month",
});

vi.mock("next/cache", () => ({ refresh: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => undefined }) }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`); }, notFound: () => { throw new Error("not found page"); } }));

/** Who is signed in is decided by the test. Everything after that is the real code. */
vi.mock("@/server/session", async (original) => {
  const real = await original<typeof import("@/server/session")>();
  return { ...real, getActor: async () => {
    const id = (globalThis as { signedInAs?: string }).signedInAs;
    return id ? real.loadActor(id) : undefined;
  } };
});
