import { expect, test } from "@playwright/test";
import { addProperty, landlord, mail, noTrouble, PASSWORD, PHOTO, unique, visitor } from "./helpers";

/** One repair from the first report to a paid invoice, with each person in their own browser. */
test("a repair from report to paid invoice", async ({ browser }) => {
  const owner = await visitor(browser);
  await landlord(owner, "Rosa Field", "Field Homes");
  const tenantEmail = unique("tenant");
  const tradeEmail = unique("plumber");

  // The landlord adds a home and its tenant, and a contractor.
  await addProperty(owner, { address: "14 Test Lane", tenant: { name: "Tina Tenant", email: tenantEmail } });
  await owner.getByRole("link", { name: /14 Test Lane/ }).first().click();
  await owner.getByRole("button", { name: /Invite/ }).click();
  await expect(owner.getByText(`Invitation sent to ${tenantEmail}`)).toBeVisible();

  await owner.goto("/app/contractors");
  await owner.getByRole("button", { name: "Add contractor" }).first().click();
  const form = owner.getByRole("dialog");
  await form.getByLabel("Contact name").fill("Pete Pipe");
  await form.getByLabel("Company").fill("Pipe & Co");
  await form.getByLabel("Trade").selectOption("Plumber");
  await form.getByLabel(/^Email/).fill(tradeEmail);
  await form.getByLabel("Service area").fill("Leeds");
  await form.getByRole("button", { name: "Add contractor" }).click();
  await expect(form).toBeHidden();
  await owner.getByRole("button", { name: /Pipe & Co|Pete Pipe/ }).first().click();
  await owner.getByRole("button", { name: /Invite/ }).click();
  await expect(owner.getByText(`Invitation sent to ${tradeEmail}`)).toBeVisible();

  // The contractor joins.
  const trade = await visitor(browser, { viewport: { width: 390, height: 780 }, hasTouch: true });
  await trade.goto((await mail(tradeEmail, /invited you/)).link);
  await trade.getByLabel("Your name").fill("Pete Pipe");
  await trade.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await trade.getByRole("button", { name: "Create account" }).click();
  await expect(trade.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await trade.goto((await mail(tradeEmail, /Confirm your email/)).link);
  await trade.getByRole("button", { name: "Accept the invitation" }).click();
  await trade.waitForURL("**/contractor");

  // The tenant joins from the email and reports a leak with a photo.
  const tenant = await visitor(browser, { viewport: { width: 390, height: 780 }, hasTouch: true });
  await tenant.goto((await mail(tenantEmail, /invited you/)).link);
  await tenant.getByLabel("Your name").fill("Tina Tenant");
  await tenant.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await tenant.getByRole("button", { name: "Create account" }).click();
  await expect(tenant.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await tenant.goto((await mail(tenantEmail, /Confirm your email/)).link);
  await tenant.getByRole("button", { name: "Accept the invitation" }).click();
  await tenant.waitForURL("**/tenant");
  await expect(tenant.getByText("14 Test Lane").first()).toBeVisible();
  await tenant.goto("/tenant/report");
  await tenant.getByText("Water or drains").click();
  await tenant.getByLabel("What has happened?").fill("Water is dripping from under the kitchen sink and the cupboard is soaked.");
  await tenant.getByRole("button", { name: "Continue" }).click();
  await tenant.getByText("Kitchen", { exact: true }).click();
  await tenant.locator('input[type="file"]').setInputFiles({ name: "leak.png", mimeType: "image/png", buffer: PHOTO });
  await tenant.getByRole("button", { name: "Continue" }).click();
  await tenant.getByRole("button", { name: "Any weekday is fine" }).click();
  await tenant.getByRole("button", { name: "Continue" }).click();
  await tenant.getByRole("button", { name: "Send report" }).click();
  await tenant.getByRole("link", { name: "Track this report" }).click();
  await tenant.waitForURL(/reports\/PM-/);
  const report = tenant.url();
  await expect(tenant.getByText("£")).toHaveCount(0);

  // The landlord is told, and asks the contractor.
  await mail(await owner.evaluate(() => fetch("/api/export/me").then((r) => r.json()).then((d) => d.person.email)), /report|problem|sink/i);
  await owner.goto("/app/maintenance");
  await owner.getByRole("link", { name: /sink|dripping|leak/i }).first().click();
  await expect(owner.getByRole("img", { name: /leak/ }).first()).toBeVisible();
  const casePage = owner.url();
  await owner.getByRole("button", { name: "Assign a contractor" }).last().click();
  await owner.getByRole("option", { name: /Pipe & Co/ }).or(owner.getByRole("menuitemradio", { name: /Pipe & Co/ })).first().click();
  await expect(owner.getByText("Not accepted yet")).toBeVisible();

  // The contractor accepts and sends a price.
  await trade.reload();
  await trade.getByRole("link", { name: /sink|dripping|leak/i }).first().click();
  await expect(trade.getByText("14 Test Lane")).toHaveCount(0);
  await expect(trade.getByText("LS6").first()).toBeVisible();
  await trade.getByRole("button", { name: "Accept the job" }).click();
  await expect(trade.getByText("14 Test Lane").first()).toBeVisible();
  await expect(trade.getByText("Tina Tenant").first()).toBeVisible();
  await trade.getByRole("button", { name: "Send a price" }).click();
  await trade.getByLabel("Price in pounds").fill("180");
  await trade.getByRole("dialog").getByRole("button", { name: "Send price" }).click();
  await expect(trade.getByText("You quoted £180")).toBeVisible();

  // The landlord approves it.
  await owner.goto(casePage);
  await owner.getByRole("button", { name: "Approve quotation" }).click();
  await owner.getByRole("dialog").getByRole("button", { name: "Approve quotation" }).click();
  await expect(owner.getByText("The cost is agreed", { exact: false })).toBeVisible();

  // The contractor suggests a time, the landlord books it and the tenant agrees.
  await trade.reload();
  await trade.getByRole("button", { name: "Suggest times" }).click();
  await trade.getByRole("dialog").getByRole("button", { name: "Send times" }).click();
  await expect(trade.getByText("will choose one")).toBeVisible();
  await owner.reload();
  await owner.getByRole("button", { name: "Choose a time" }).click();
  await owner.getByRole("dialog").getByRole("button", { name: /, 08:00/ }).first().click();
  await owner.getByRole("dialog").getByRole("button", { name: "Book visit" }).click();
  await expect(owner.getByRole("dialog")).toBeHidden();
  await tenant.goto(report);
  await tenant.getByRole("button", { name: "This time works" }).click();
  await expect(tenant.getByRole("button", { name: "This time works" })).toBeHidden();

  // The work is done, with a photo.
  await trade.reload();
  await expect(trade.getByText("Confirmed by the tenant")).toBeVisible();
  await trade.getByRole("button", { name: "Start work" }).click();
  await expect(trade.getByText("Work is under way")).toBeVisible();
  await trade.getByRole("button", { name: "Finish the job" }).click();
  await trade.getByLabel("What you did").fill("Replaced the trap and tested for leaks.");
  await trade.getByRole("dialog").locator('input[type="file"]').setInputFiles({ name: "done.png", mimeType: "image/png", buffer: PHOTO });
  await trade.getByRole("dialog").getByRole("button", { name: "Mark as finished" }).click();
  await expect(trade.getByText("This job is finished")).toBeVisible();
  await expect(trade.getByRole("img", { name: /done/ })).toBeVisible();

  // The contractor invoices for it.
  await trade.getByRole("link", { name: "New invoice" }).click();
  await expect(trade.getByLabel(/^VAT for/)).toHaveCount(0);
  await trade.getByRole("button", { name: /Send to Field Homes/ }).click();
  await expect(trade.getByText("They have not opened it yet")).toBeVisible();
  const invoice = trade.url().split("/").pop()!;
  const pdf = await trade.request.get(`/api/invoices/${invoice}/pdf`);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  // The landlord checks, approves and records two part payments.
  await owner.goto(`/app/finance/invoices/${invoice}`);
  await expect(owner.getByText("This matches the quotation you approved for £180.")).toBeVisible();
  await owner.getByRole("button", { name: "Approve" }).click();
  await owner.getByRole("dialog").getByRole("button", { name: "Approve invoice" }).click();
  await owner.getByRole("button", { name: "Record a payment" }).click();
  await owner.getByLabel("Amount paid (£)").fill("100");
  await owner.getByLabel("Payment reference").fill("BACS 001");
  await owner.getByRole("button", { name: "Save payment" }).click();
  await expect(owner.getByText("£80 is left to pay")).toBeVisible();
  await owner.getByRole("button", { name: "Record a payment" }).click();
  await owner.getByRole("button", { name: "Save payment" }).click();
  await expect(owner.getByText("Paid in full", { exact: false })).toBeVisible();
  await trade.reload();
  await expect(trade.getByText("has recorded this as paid")).toBeVisible();

  // The tenant says it is fixed, and never saw a price.
  await tenant.goto(report);
  await tenant.getByRole("button", { name: /Yes, it.s fixed/ }).click();
  await expect(tenant.getByRole("button", { name: /Yes, it.s fixed/ })).toBeHidden();
  await expect(tenant.getByText("£")).toHaveCount(0);

  // Neither the tenant nor the contractor can open anything belonging to the landlord.
  for (const page of [tenant, trade]) {
    await page.goto(casePage);
    expect(new URL(page.url()).pathname).not.toMatch(/^\/app/);
  }
  expect((await tenant.request.get(`/api/invoices/${invoice}/pdf`)).status()).toBe(404);
  expect((await tenant.request.get("/api/export")).status()).toBe(403);

  // Spending shows up in Finance.
  await owner.goto("/app/finance");
  await expect(owner.getByText("£180").first()).toBeVisible();
  for (const page of [owner, tenant, trade]) noTrouble(page);
});
