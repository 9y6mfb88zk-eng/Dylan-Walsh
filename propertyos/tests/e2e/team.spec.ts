import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { testEnv } from "./env";
import { addProperty, database, landlord, mail, noTrouble, register, signIn, unique, visitor } from "./helpers";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");

test("a team member can look but not change, and strangers see nothing", async ({ browser }) => {
  const owner = await visitor(browser);
  const email = await landlord(owner, "Tara Team", "Team Homes");
  await addProperty(owner, { address: "9 Shared Lane" });
  await database("update subscriptions set plan = 'portfolio' where org_id = (select id from organisations where name = 'Team Homes')");
  await owner.goto("/app/settings?tab=team");
  const viewerEmail = unique("viewer");
  await owner.getByLabel("Email address").fill(viewerEmail);
  await owner.getByLabel("Role", { exact: true }).last().selectOption("viewer");
  await owner.getByRole("button", { name: /Send invitation|Invite/ }).click();
  await expect(owner.getByText(`Invitation sent to ${viewerEmail}`)).toBeVisible();
  const { link } = await mail(viewerEmail, /./);

  // The link only works for the address it was sent to.
  const stranger = await visitor(browser);
  await landlord(stranger, "Stranger", "Other Homes");
  await stranger.goto(link);
  await expect(stranger.getByText(viewerEmail)).toBeVisible();
  await expect(stranger.getByRole("button", { name: /Accept|Join/ })).toBeHidden();

  const viewer = await visitor(browser);
  await viewer.goto(link);
  await viewer.getByLabel("Your name").fill("Vic Viewer");
  await viewer.getByLabel("Password", { exact: true }).fill("correct horse battery staple");
  await viewer.getByRole("button", { name: "Create account" }).click();
  await expect(viewer.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await viewer.goto((await mail(viewerEmail, /Confirm your email/)).link);
  await viewer.getByRole("button", { name: /Accept|Join/ }).click();
  await viewer.waitForURL("**/app");
  await viewer.goto("/app/properties");
  await expect(viewer.getByText("9 Shared Lane").first()).toBeVisible();
  await expect(viewer.getByRole("button", { name: /Add (a )?property/ })).toHaveCount(0);
  await viewer.goto("/app/settings?tab=billing");
  await expect(viewer.getByRole("button", { name: /Choose/ })).toHaveCount(0);
  expect((await viewer.request.get("/api/export")).status()).toBe(403);

  // Another landlord, typing the addresses in by hand.
  const [{ id }] = await database<{ id: string }>("select id from properties where address = '9 Shared Lane'");
  await stranger.goto(`/app/properties/${id}`);
  await expect(stranger.getByText("9 Shared Lane")).toHaveCount(0);
  expect((await stranger.goto("/admin"))!.status()).toBe(404);

  // Removing them takes effect at once.
  await owner.reload();
  await owner.getByRole("button", { name: "Remove Vic Viewer" }).click();
  await owner.getByRole("dialog").getByRole("button", { name: /Remove/ }).click({ timeout: 2000 }).catch(() => undefined);
  await expect(owner.getByText("Removed from your team")).toBeVisible();
  await viewer.goto("/app/properties");
  await expect(viewer.getByText("9 Shared Lane")).toHaveCount(0);

  // Changing the sign-in address needs both the old and the new one.
  await owner.goto("/app/settings");
  const next = unique("newaddress");
  await owner.getByLabel("New email address").fill(next);
  await owner.getByRole("button", { name: "Change email address" }).click();
  await expect(owner.getByText("We have sent a link to")).toBeVisible();
  await owner.goto((await mail(email, /new email address/)).link);
  await owner.goto((await mail(next, /./)).link);
  const again = await visitor(browser);
  await signIn(again, next);
  await again.waitForURL("**/app");
  noTrouble(owner);
  noTrouble(viewer);
});

test("documents: add, share, download and delete", async ({ browser }) => {
  const owner = await visitor(browser);
  await landlord(owner, "Doc Owner", "Doc Homes");
  const tenantEmail = unique("doctenant");
  await addProperty(owner, { address: "4 Paper Street", tenant: { name: "Pat Tenant", email: tenantEmail } });
  await owner.goto("/app/documents?tab=files");
  await owner.getByLabel("Choose documents to add").setInputFiles({ name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ not a pdf") });
  const form = owner.getByRole("dialog");
  await form.getByLabel("Document name").fill("Gas record");
  await form.getByLabel("Property", { exact: true }).selectOption({ index: 1 });
  await form.getByLabel("Category").selectOption("Gas safety");
  await form.getByLabel(/Expiry date/).fill("2030-01-01");
  await form.getByRole("button", { name: /Add|Save/ }).last().click();
  await expect(owner.getByText(/can't be used|not a|PDF/).first()).toBeVisible();
  expect(await database("select id from documents where name = 'Gas record'")).toEqual([]);

  await owner.goto("/app/documents?tab=files");
  await owner.getByLabel("Choose documents to add").setInputFiles({ name: "gas.pdf", mimeType: "application/pdf", buffer: PDF });
  await form.getByLabel("Document name").fill("Gas record");
  await form.getByLabel("Property", { exact: true }).selectOption({ index: 1 });
  await form.getByLabel("Category").selectOption("Gas safety");
  await form.getByLabel(/Expiry date/).fill("2030-01-01");
  await form.getByLabel(/tenant/i).check();
  await form.getByRole("button", { name: /Add|Save/ }).last().click();
  await expect(form).toBeHidden();
  await expect(owner.getByRole("button", { name: "Gas record" })).toBeVisible();

  const [{ id }] = await database<{ id: string }>("select file_id id from documents where name = 'Gas record'");
  const file = await owner.request.get(`/api/files/${id}`);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-disposition"]).toContain("attachment");
  const outsider = await visitor(browser);
  expect((await outsider.request.get(`/api/files/${id}`)).status()).toBe(404);
  await landlord(outsider, "Nosy", "Nosy Homes");
  expect((await outsider.request.get(`/api/files/${id}`)).status()).toBe(404);

  await owner.getByRole("button", { name: "Gas record" }).click();
  await owner.getByRole("button", { name: "Delete document" }).click();
  await owner.getByRole("button", { name: "Delete document" }).last().click();
  await expect(owner.getByText("No documents yet")).toBeVisible();
  expect((await owner.request.get(`/api/files/${id}`)).status()).toBe(404);
  noTrouble(owner);
});

test("the daily job address and the admin area are closed to everyone else", async ({ browser, request }) => {
  expect((await request.post("/api/cron/daily")).status()).toBe(404);
  expect((await request.post("/api/cron/daily", { headers: { authorization: "Bearer wrong" } })).status()).toBe(404);
  const run = await request.post("/api/cron/daily", { headers: { authorization: `Bearer ${testEnv.CRON_SECRET}` } });
  expect(run.status()).toBe(200);
  expect(await run.json()).toMatchObject({ problems: 0 });

  const admin = await visitor(browser);
  const email = unique("admin");
  await register(admin, { name: "Ada Admin", email });
  await admin.waitForURL("**/welcome");
  execFileSync("node", ["scripts/admin.mjs", "grant", email], { env: { ...process.env, DATABASE_URL: testEnv.DATABASE_URL } });
  await admin.goto("/admin");
  await expect(admin.getByText("Two-step sign-in", { exact: false }).first()).toBeVisible();
  await expect(admin.getByText("Emails that haven't gone")).toHaveCount(0);
  await database('update "user" set two_factor_enabled = true where email = $1', [email]);
  await admin.goto("/admin");
  await expect(admin.getByRole("heading", { name: "Platform admin" })).toBeVisible();
  await expect(admin.getByText("Test mode").or(admin.getByText(/Stripe/)).first()).toBeVisible();
  noTrouble(admin);
});

test("sample data is clearly marked and can be removed", async ({ browser }) => {
  const page = await visitor(browser);
  await landlord(page, "Sue Sample", "Sue Homes");
  await page.getByRole("button", { name: "Add sample data" }).click();
  await expect(page.getByText("Sample data added")).toBeVisible({ timeout: 20_000 });
  await addProperty(page, { address: "1 Real Road" });
  await page.getByRole("button", { name: /Remove (the )?sample data/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove sample data" }).click();
  await expect(page.getByText("Sample data removed")).toBeVisible();
  expect(await database("select p.address from properties p join organisations o on o.id = p.org_id where o.name = 'Sue Homes'")).toEqual([{ address: "1 Real Road" }]);
  noTrouble(page);
});

test("a slow or broken connection is explained", async ({ browser }) => {
  const page = await visitor(browser);
  await landlord(page, "Slo Line", "Slow Homes");
  await page.reload({ waitUntil: "networkidle" });
  // Hold back page data, as a weak phone signal would.
  await page.route(/\/app\/settings.*_rsc=/, async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Loading" })).toBeVisible({ timeout: 1400 });
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

  await page.unrouteAll({ behavior: "wait" });
  await page.context().setOffline(true);
  await page.getByLabel("Name", { exact: true }).fill("New Name");
  await page.getByRole("button", { name: "Save", exact: false }).first().click();
  await expect(page.getByText(/You are offline/).first()).toBeVisible();
  await page.context().setOffline(false);
  expect(await database("select id from \"user\" where name = 'New Name'")).toEqual([]);
  await page.getByRole("button", { name: "Save", exact: false }).first().click();
  await expect(page.getByText("Profile saved")).toBeVisible();
});
