/** Settings for the copy of the app the browser tests run against. None of these are real. */
export const PORT = 3100;
export const testEnv = {
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgres://propertyos:dev@127.0.0.1:5544/propertyos_e2e",
  BETTER_AUTH_SECRET: "browser-tests-only-not-a-real-secret-0123456789",
  APP_URL: `http://localhost:${PORT}`,
  PORT: String(PORT),
  HOSTNAME: "127.0.0.1",
  SMTP_URL: "smtp://127.0.0.1:2526",
  EMAIL_FROM: "PropertyOS <no-reply@propertyos.test>",
  SUPPORT_EMAIL: "support@propertyos.test",
  STORAGE_DIR: "./.e2e/storage",
  // Set STORAGE_DRIVER=database to run the same tests with files kept in the database.
  STORAGE_DRIVER: process.env.STORAGE_DRIVER ?? "disk",
  CRON_SECRET: "browser-tests-cron",
  STRIPE_SECRET_KEY: "sk_test_browser_tests",
  STRIPE_WEBHOOK_SECRET: "whsec_browser_tests",
  STRIPE_API_HOST: "http://127.0.0.1:12112",
  STRIPE_PRICE_STARTER_MONTH: "price_starter_month",
  STRIPE_PRICE_STARTER_YEAR: "price_starter_year",
  STRIPE_PRICE_PORTFOLIO_MONTH: "price_portfolio_month",
  STRIPE_PRICE_PORTFOLIO_YEAR: "price_portfolio_year",
  STRIPE_PRICE_PROFESSIONAL_MONTH: "price_professional_month",
  STRIPE_PRICE_PROFESSIONAL_YEAR: "price_professional_year",
};
