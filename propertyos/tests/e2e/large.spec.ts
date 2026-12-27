import { expect, test } from "@playwright/test";
import { database, landlord, noTrouble, visitor } from "./helpers";

/** The largest plan covers 100 properties. This is ten years of a repair every quarter in each, less what most would have. */
test("a full-size portfolio stays quick", async ({ browser }) => {
  const page = await visitor(browser);
  await landlord(page, "Lara Large", "Large Lettings");
  const [{ id: org }] = await database<{ id: string }>("select id from organisations where name = 'Large Lettings'");
  await database("update subscriptions set plan = 'professional' where org_id = $1", [org]);
  await database("insert into properties (org_id, address, city, postcode, type, bedrooms, bathrooms, rent, tenancy) select $1, n || ' Long Street', 'Leeds', 'LS1 1AA', 'Flat', 2, 1, 95000, 'Vacant' from generate_series(1,100) n", [org]);
  await database("insert into contractors (org_id, company, name, trade, area) select $1, 'Firm ' || n, 'Person ' || n, 'Plumber', 'Leeds' from generate_series(1,20) n", [org]);
  await database(`with p as (select id, row_number() over () r from properties where org_id = $1), c as (select id, row_number() over () r from contractors where org_id = $1)
    insert into cases (org_id, ref, title, description, property_id, category, area, priority, status, reported_at, reported_by, completed_at, contractor_id)
    select $1, 5000 + n, 'Tap dripping ' || n, 'The kitchen tap has been dripping for several days now.', p.id, 'Plumbing', 'Kitchen', 'Medium', case when n % 30 = 0 then 'New' else 'Completed' end, now() - n * interval '1 day', 'Tenant', case when n % 30 = 0 then null else now() - n * interval '1 day' + interval '5 hours' end, c.id
    from generate_series(1,3000) n join p on p.r = 1 + n % 100 join c on c.r = 1 + n % 20`, [org]);
  await database(`insert into case_events (org_id, case_id, position, at, kind, author, text, tenant_visible) select $1, k.id, n, k.reported_at, 'note', 'Someone', 'An ordinary line of history for this case', false from cases k, generate_series(0,7) n where k.org_id = $1`, [org]);
  await database(`insert into invoices (org_id, case_id, property_id, contractor_id, number, status, category, description, supplier, customer, issued_on, due_on, net, vat, total, paid, submitted_at, approved_at, paid_at)
    select $1, k.id, k.property_id, k.contractor_id, 'L' || k.ref, 'Paid', 'Plumbing', k.title, '{"name":"Firm"}', '{"name":"Large"}', k.completed_at::date, k.completed_at::date + 30, 9000, 0, 9000, 9000, k.completed_at, k.completed_at, k.completed_at from cases k where k.org_id = $1 and k.completed_at is not null`, [org]);
  await database("analyze");
  const slow: string[] = [], seen: string[] = [];
  for (const path of ["/app", "/app/properties", "/app/maintenance", "/app/maintenance/PM-5030", "/app/finance", "/app/intelligence", "/app/contractors"]) {
    const t = Date.now();
    await page.goto(path, { waitUntil: "load" });
    await expect(page.locator("h1").first()).toBeVisible();
    const { server, size } = await page.evaluate(() => {
      const n = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
      return { server: Math.round(n.responseEnd - n.requestStart), size: Math.round(n.encodedBodySize / 1024) };
    });
    const line = `${path}: ${Date.now() - t}ms in all, ${server}ms on the server, ${size} KB`;
    seen.push(line);
    if (Date.now() - t > 4000) slow.push(line);
  }
  const t = Date.now();
  await page.goto("/app/maintenance/PM-5030");
  await page.getByRole("button", { name: "Start review" }).click();
  await expect(page.getByText("Under review").first()).toBeVisible();
  seen.push(`Changing a case: ${Date.now() - t}ms including opening it`);
  console.log(seen.join("\n"));
  expect(slow).toEqual([]);
  noTrouble(page);
});
