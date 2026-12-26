import { defineConfig } from "@playwright/test";
import { PORT, testEnv } from "./tests/e2e/env";

// Needs `npm run build` first, and an empty Postgres database that the tests may wipe.
export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "*.spec.ts",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 3,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/setup.ts",
  use: { actionTimeout: 8_000, navigationTimeout: 20_000, baseURL: `http://localhost:${PORT}`, locale: "en-GB", timezoneId: "Europe/London", viewport: { width: 1280, height: 850 }, screenshot: "only-on-failure" },
  webServer: [
    { command: "tsx tests/e2e/services.ts", url: "http://127.0.0.1:12112/ready", reuseExistingServer: false },
    { command: "node scripts/migrate.mjs && node scripts/start.mjs", url: `http://localhost:${PORT}/api/health`, env: testEnv, reuseExistingServer: false, stdout: "ignore", stderr: "pipe" },
  ],
});
