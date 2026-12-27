import { expect, test } from "@playwright/test";
import { database, inspect, landlord, noTrouble, register, unique, visitor } from "./helpers";

/** Every signed-in page, filled with the sample records. */
const groups: Record<string, (x: { home: string; bill: string; refs: number[] }) => string[]> = {
  "work and properties": ({ home, refs }) => ["/app", "/app/properties", `/app/properties/${home}`, "/app/maintenance", ...refs.slice(0, 3).map((r) => `/app/maintenance/PM-${r}`)],
  "finance and insight": ({ bill }) => ["/app/coordinator", "/app/intelligence", "/app/contractors", "/app/finance", `/app/finance/invoices/${bill}`, "/app/documents"],
  settings: () => ["", "?tab=security", "?tab=emails", "?tab=account", "?tab=team", "?tab=billing"].map((t) => `/app/settings${t}`),
};
for (const [name, paths] of Object.entries(groups)) {
  test(`landlord pages: ${name}`, async ({ browser }) => {
    const page = await visitor(browser);
    const email = await landlord(page, "Sam Sample", `Sample ${name}`);
    await page.goto("/app");
    await page.getByRole("button", { name: "Add sample data" }).click();
    await expect(page.getByText("Sample data added")).toBeVisible({ timeout: 20_000 });
    const [{ id: org }] = await database<{ id: string }>("select org_id id from memberships m join \"user\" u on u.id = m.user_id where u.email = $1", [email]);
    const [{ id: home }] = await database<{ id: string }>("select property_id id from cases where org_id = $1 limit 1", [org]);
    const [{ id: bill }] = await database<{ id: string }>("select id from invoices where org_id = $1 limit 1", [org]);
    const refs = (await database<{ ref: number }>("select distinct on (status) ref from cases where org_id = $1", [org])).map((r) => r.ref);
    const problems: string[] = [];
    for (const p of paths({ home, bill, refs })) problems.push(...(await inspect(page, p, p.slice(1).replace(/[/?=]/g, "-").replace(home, "one").replace(bill, "one"))));
    expect(problems).toEqual([]);
    noTrouble(page);
  });
}

test("tenant and contractor pages", async ({ browser }) => {
  test.setTimeout(120_000);
  const owner = await visitor(browser);
  const email = await landlord(owner, "Olly Owner", "Portal Pages");
  await owner.getByRole("button", { name: "Add sample data" }).click();
  await expect(owner.getByText("Sample data added")).toBeVisible({ timeout: 20_000 });
  const [{ id: org }] = await database<{ id: string }>("select org_id id from memberships m join \"user\" u on u.id = m.user_id where u.email = $1", [email]);

  // Connected in the database, because sample people have made-up addresses that can't be invited.
  const tradeEmail = unique("sampletrade");
  const trade = await visitor(browser);
  await register(trade, { name: "Terry Trade", email: tradeEmail, as: "Contractor" });
  await trade.getByLabel("Business name").fill("Trade Ltd");
  await trade.getByLabel("Main trade").selectOption("Plumber");
  await trade.getByLabel("Area you cover").fill("Leeds");
  await trade.getByRole("button", { name: "Continue" }).click();
  await trade.waitForURL("**/contractor");
  await database("update contractors set business_id = (select b.id from businesses b join \"user\" u on u.id = b.owner_id where u.email = $1) where id = (select contractor_id from cases where org_id = $2 and contractor_id is not null group by 1 order by count(*) desc limit 1)", [tradeEmail, org]);
  await database("update invoices i set business_id = c.business_id from contractors c where c.id = i.contractor_id and i.org_id = $1", [org]);
  const jobs = await database<{ id: string; status: string }>("select k.id, k.status from cases k join contractors c on c.id = k.contractor_id where k.org_id = $1 and c.business_id is not null", [org]);
  const [bill] = await database<{ id: string }>("select id from invoices where org_id = $1 and business_id is not null limit 1", [org]);
  const problems: string[] = [];
  const done = jobs.find((j) => j.status === "Completed") ?? jobs[0];
  for (const [p, n] of [["/contractor", "list"], [`/contractor/jobs/${jobs[0].id}`, "job"], [`/contractor/jobs/${done.id}`, "done"], ["/contractor/invoices", "invoices"], [`/contractor/invoices/new?job=${done.id}`, "new-invoice"], [`/contractor/invoices/${bill.id}`, "invoice"], ["/contractor/settings", "settings"]]) problems.push(...(await inspect(trade, p, `contractor-${n}`)));

  const tenantEmail = unique("sampletenant");
  const tenant = await visitor(browser);
  await register(tenant, { name: "Tess Tenant", email: tenantEmail });
  await tenant.waitForURL("**/welcome");
  await database("update tenants set user_id = (select id from \"user\" where email = $1) where id = (select tenant_id from cases where org_id = $2 and tenant_id is not null group by 1 order by count(*) desc limit 1)", [tenantEmail, org]);
  const reports = await database<{ ref: number }>("select k.ref from cases k join tenants t on t.id = k.tenant_id where k.org_id = $1 and t.user_id is not null", [org]);
  for (const [p, n] of [["/tenant", "home"], ["/tenant/report", "report"], ["/tenant/settings", "settings"], ...reports.slice(0, 2).map((r, i) => [`/tenant/reports/PM-${r.ref}`, `tracking${i}`])]) problems.push(...(await inspect(tenant, p, `tenant-${n}`)));
  expect(problems).toEqual([]);
  noTrouble(trade);
  noTrouble(tenant);
});
