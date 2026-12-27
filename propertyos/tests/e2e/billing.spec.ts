import { expect, test } from "@playwright/test";
import Stripe from "stripe";
import { testEnv } from "./env";
import { addProperty, database, landlord, mail, noTrouble, visitor } from "./helpers";

const stripe = new Stripe("sk_test_unused");
const now = () => Math.floor(Date.now() / 1000);
let sent = 0;

/** Sends a signed event the way Stripe does. */
async function webhook(type: string, object: unknown, { secret = testEnv.STRIPE_WEBHOOK_SECRET, id = `evt_${Date.now()}_${++sent}`, livemode = false } = {}) {
  const payload = JSON.stringify({ id, object: "event", type, livemode, created: now(), api_version: "2026-01-01", data: { object } });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
  return fetch(`${testEnv.APP_URL}/api/stripe/webhook`, { method: "POST", headers: { "stripe-signature": signature, "content-type": "application/json" }, body: payload });
}
const subscription = async (customer: string, over: Record<string, unknown> = {}, price = "price_starter_month") => {
  const s = { id: `sub_${customer}`, object: "subscription", customer, status: "active", cancel_at_period_end: false, cancel_at: null, items: { data: [{ price: { id: price }, current_period_end: now() + 30 * 86_400 }] }, ...over };
  await fetch("http://127.0.0.1:12112/test/subscription", { method: "POST", body: JSON.stringify(s) });
  return s;
};

test("choosing, changing, failing and ending a plan", async ({ browser }) => {
  const page = await visitor(browser);
  const email = await landlord(page, "Bill Payer", "Payer Homes");
  await page.goto("/app/settings?tab=billing");
  await expect(page.getByText("Free trial").first()).toBeVisible();
  await expect(page.getByText("Test mode").first()).toBeVisible();
  await page.getByRole("button", { name: "Choose Starter" }).click();
  await page.waitForURL(/checkout=done/);
  const customer = new URL(page.url()).searchParams.get("customer")!;
  expect(new URL(page.url()).searchParams.get("price")).toBe("price_starter_month");

  // Coming back from Stripe proves nothing. The plan must not change until Stripe says so.
  await expect(page.getByText("Waiting for Stripe to confirm")).toBeVisible();
  await expect(page.getByText("Free trial").first()).toBeVisible();

  // Forged, wrongly signed and wrong-mode events are refused.
  const s = await subscription(customer);
  expect((await webhook("customer.subscription.created", s, { secret: "whsec_wrong" })).status).toBe(400);
  expect((await webhook("customer.subscription.created", s, { livemode: true })).status).toBe(400);
  await expect(page.getByText("Free trial").first()).toBeVisible();

  expect((await webhook("customer.subscription.created", s, { id: `evt_once_${customer}` })).status).toBe(200);
  expect(await (await webhook("customer.subscription.created", s, { id: `evt_once_${customer}` })).json()).toMatchObject({ result: "repeat" });
  await expect(page.getByText("Renews on")).toBeVisible();
  await expect(page.getByText("Your plan", { exact: true })).toBeVisible();
  await mail(email, /You are on the Starter plan/);

  const invoice = { id: `in_${customer}`, object: "invoice", customer, number: "POS-0001", total: 1200, currency: "gbp", status: "paid", hosted_invoice_url: "https://invoice.stripe.com/test", created: now() };
  await webhook("invoice.paid", invoice);
  await webhook("invoice.payment_failed", { ...invoice, status: "open" }); // Arrives late, and must not undo "paid".
  await page.reload();
  await expect(page.getByText("POS-0001")).toBeVisible();
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();

  // Changing plan goes to Stripe's own page, and follows what Stripe reports.
  await page.getByRole("button", { name: "Change to Portfolio" }).click();
  await page.waitForURL(/portal=1/);
  await webhook("customer.subscription.updated", await subscription(customer, {}, "price_portfolio_year"));
  await page.reload();
  await expect(page.getByRole("heading", { name: /Portfolio Active/ })).toBeVisible();

  await webhook("customer.subscription.updated", await subscription(customer, { status: "past_due" }, "price_portfolio_year"));
  await page.reload();
  await expect(page.getByText("Update your card").first()).toBeVisible();

  await webhook("customer.subscription.updated", await subscription(customer, { cancel_at_period_end: true }, "price_portfolio_year"));
  await page.reload();
  await expect(page.getByText("will not renew")).toBeVisible();

  // After the end the account is read-only, and nothing is lost.
  await webhook("customer.subscription.deleted", await subscription(customer, { status: "canceled" }, "price_portfolio_year"));
  await page.goto("/app/properties");
  await expect(page.getByText("Your subscription is not active").first()).toBeVisible();
  await page.getByRole("button", { name: /Add (a )?property/ }).first().click().catch(() => undefined);
  expect(await database("select p.id from properties p join organisations o on o.id = p.org_id where o.name = 'Payer Homes'")).toEqual([]);
  noTrouble(page);
});

test("plan limits and an ended trial", async ({ browser }) => {
  const page = await visitor(browser);
  await landlord(page, "Trial Person", "Trial Homes");
  await addProperty(page, { address: "1 Trial Road" });
  await database("update subscriptions set plan = 'starter' where org_id = (select id from organisations where name = 'Trial Homes')");
  await database("insert into properties (org_id, address, city, postcode, type, bedrooms, bathrooms, rent, tenancy) select o.id, n || ' Extra Road', 'Leeds', 'LS1 1AA', 'Flat', 1, 1, 1, 'Vacant' from organisations o, generate_series(1,4) n where o.name = 'Trial Homes'");
  await page.goto("/app/properties");
  const refused = expect(page.getByText("Your Starter plan covers 5 properties").first()).toBeVisible({ timeout: 20_000 });
  await expect(addProperty(page, { address: "6 Too Many" })).rejects.toThrow();
  await refused;
  await database("update subscriptions set trial_ends_at = now() - interval '1 day' where org_id = (select id from organisations where name = 'Trial Homes')");
  await page.goto("/app");
  await expect(page.getByText("Your free trial has ended").first()).toBeVisible();
});
