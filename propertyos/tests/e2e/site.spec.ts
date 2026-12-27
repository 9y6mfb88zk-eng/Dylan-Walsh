import { expect, test } from "@playwright/test";
import { database, inspect, mail, noTrouble, visitor } from "./helpers";

for (const [name, paths] of Object.entries({
  marketing: ["/", "/pricing", "/for-landlords", "/for-tenants", "/for-contractors"],
  "legal and sign-in": ["/contact", "/privacy", "/cookies", "/terms", "/sign-in", "/register", "/forgot-password", "/reset-password", "/no-such-page"],
})) {
  test(`${name} pages fit every screen and are accessible`, async ({ browser }) => {
    const page = await visitor(browser);
    const problems: string[] = [];
    for (const p of paths) problems.push(...(await inspect(page, p, `site-${p.slice(1) || "home"}`)));
    expect(problems).toEqual([]);
    noTrouble(page);
  });
}

test("every link on the public site goes somewhere", async ({ browser }) => {
  const page = await visitor(browser);
  const seen = new Set<string>();
  const queue = ["/"];
  const broken: string[] = [];
  while (queue.length) {
    const path = queue.shift()!;
    if (seen.has(path)) continue;
    seen.add(path);
    const res = await page.request.get(path);
    if (res.status() >= 400) broken.push(`${res.status()} ${path}`);
    if (!(res.headers()["content-type"] ?? "").includes("html")) continue;
    const html = await res.text();
    for (const [, href] of html.matchAll(/<a [^>]*href="(\/[^"#?]*)/g)) queue.push(href);
    for (const [, id] of html.matchAll(/<a [^>]*href="#([^"]+)"/g)) if (!html.includes(`id="${id}"`)) broken.push(`${path}#${id}`);
  }
  expect(broken).toEqual([]);
  expect(seen.size).toBeGreaterThan(10);
});

test("cookie choices", async ({ browser }) => {
  const page = await visitor(browser);
  await page.context().clearCookies();
  await page.goto("/");
  const banner = page.getByRole("region", { name: /cookie/i }).or(page.getByRole("dialog", { name: /cookie/i })).first();
  await expect(banner).toBeVisible();
  expect((await page.context().cookies()).filter((c) => c.name !== "pos_consent")).toEqual([]);
  expect(await page.locator("script[src^='http']").count()).toBe(0);
  await banner.getByRole("button", { name: "Reject non-essential" }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await expect(page.getByRole("button", { name: "Reject non-essential" })).toBeHidden();
  expect((await page.context().cookies()).map((c) => c.name)).toEqual(["pos_consent"]);
  await page.getByRole("button", { name: /cookie (preferences|settings|choices)/i }).first().click();
  await expect(page.getByRole("dialog", { name: "Cookie preferences" })).toBeVisible();
  noTrouble(page);
});

test("contact form", async ({ browser }) => {
  const page = await visitor(browser);
  await page.goto("/contact");
  await page.getByLabel("Your name").fill("Curious <b>Person</b>");
  await page.getByLabel("Email address").fill("curious@people.propertyos-e2e.org");
  await page.getByLabel("Message").fill("How do I get a copy of my data?");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Your message has been saved")).toBeVisible();
  await mail("support@propertyos.test", /./);
  expect(await database("select name from contact_messages")).toHaveLength(1);
  noTrouble(page);
});

test("the brand typeface loads", async ({ browser }) => {
  const page = await visitor(browser);
  await page.goto("/");
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replaceAll('"', ""));
  });
  expect(loaded).toContain("Hanken Grotesk Variable");
  noTrouble(page);
});

test("headers and indexing", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-powered-by"]).toBeUndefined();
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /");
  expect((await request.get("/sitemap.xml")).status()).toBe(200);
  // A forged request from another website is refused.
  expect((await request.post("/api/files", { headers: { origin: "https://evil.example" }, multipart: { a: "b" } })).status()).toBe(403);
});
