import { expect, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import pg from "pg";
import { testEnv } from "./env";

export const PASSWORD = "correct horse battery staple";
let address = 10 + Math.floor(Math.random() * 200);

/** A separate browser profile, from its own internet address so one test's rate limits don't affect another. */
export async function visitor(browser: Browser, options: Parameters<Browser["newContext"]>[0] = {}): Promise<Page> {
  address += 1;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": `10.${process.env.TEST_PARALLEL_INDEX ?? 0}.${Date.now() % 250}.${address % 250}` }, ...options });
  await context.addCookies([{ name: "pos_consent", value: "none.0", url: testEnv.APP_URL }]);
  const page = await context.newPage();
  watch(page);
  return page;
}

const trouble = new WeakMap<Page, string[]>();
function watch(page: Page) {
  const list: string[] = [];
  trouble.set(page, list);
  page.on("pageerror", (e) => list.push(`error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && list.push(`console: ${m.text()}`));
  page.on("response", (r) => r.status() >= 500 && list.push(`${r.status()} ${r.url()}`));
}
/** Fails if the page logged an error, broke the content security policy or got a server error. */
export const noTrouble = (page: Page) => expect(trouble.get(page)).toEqual([]);

export async function mail(to: string, subject: RegExp): Promise<{ subject: string; text: string; link: string }> {
  for (let i = 0; i < 60; i++) {
    const list = (await (await fetch(`http://127.0.0.1:12112/mail?to=${encodeURIComponent(to)}`)).json()) as { subject: string; text: string }[];
    const m = list.findLast((x) => subject.test(x.subject));
    if (m) return { ...m, link: /https?:\/\/\S+/.exec(m.text)?.[0] ?? "" };
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`No email to ${to} matching ${subject}`);
}

export const unique = (who: string) => `${who}.${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@people.propertyos-e2e.org`.toLowerCase();

export async function register(page: Page, who: { name: string; email: string; as?: "Contractor" }) {
  await page.goto("/register");
  if (who.as) await page.getByRole("radio", { name: who.as }).check();
  await page.getByLabel("Your name").fill(who.name);
  await page.getByLabel("Email address").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto((await mail(who.email, /Confirm your email/)).link);
}

export async function landlord(page: Page, name = "Test Landlord", account = "Test Lettings") {
  const email = unique("landlord");
  await register(page, { name, email });
  await page.getByLabel("Account name").fill(account);
  await page.getByRole("button", { name: "Open my account" }).click();
  await page.waitForURL("**/app");
  return email;
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

export async function addProperty(page: Page, p: { address: string; tenant?: { name: string; email: string } }) {
  await page.goto("/app/properties");
  await page.getByRole("button", { name: /Add (a )?property/ }).first().click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Street address").fill(p.address);
  await form.getByLabel("Town or city").fill("Leeds");
  await form.getByLabel("Postcode").fill("LS6 2AB");
  await form.getByLabel(/Monthly rent/).fill("950");
  await form.getByLabel("Tenant status").selectOption(p.tenant ? "Let" : "Vacant");
  if (p.tenant) {
    await form.getByLabel("Tenant name").fill(p.tenant.name);
    await form.getByLabel(/Tenant email/).fill(p.tenant.email);
  }
  await form.getByRole("button", { name: /property|Save/ }).last().click();
  await expect(form).toBeHidden();
}

/** A small real picture. */
export const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAPUlEQVRIie3VQQ0AMAwCwInDE55QORnb45L+mzSUO1mfzLF4Th3hqneaAonKLCSGxWJxWAwWi8VhMV+xeAE/dInL4KhYwQAAAABJRU5ErkJggg==", "base64");

export async function database<T extends pg.QueryResultRow>(query: string, values: unknown[] = []) {
  const client = new pg.Client({ connectionString: testEnv.DATABASE_URL });
  await client.connect();
  try {
    return (await client.query<T>(query, values)).rows;
  } finally {
    await client.end();
  }
}

const SHOTS = process.env.SHOTS;
/** Opens a page at four widths and checks it fits, has a title and one main heading, and passes the automated accessibility rules. */
export async function inspect(page: Page, path: string, name: string) {
  const problems: string[] = [];
  for (const [width, height] of [[1280, 850], [768, 1024], [360, 740], [320, 640]]) {
    await page.setViewportSize({ width, height });
    if (width === 1280) await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
    await page.waitForTimeout(350);
    const over = await page.evaluate(() => {
      const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const text = [...document.querySelectorAll("button, a, h1, h2, label")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && !e.closest("[class*=overflow-x], [class*=overflow-hidden], .sr-only, [aria-hidden]"); }).map((e) => e.textContent?.slice(0, 40));
      return { wide, text };
    });
    if (over.wide > 0 || over.text.length) problems.push(`${path} at ${width}: too wide by ${over.wide}, ${over.text.join(" | ")}`);
    if (width === 1280 || width === 360) {
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      problems.push(...violations.map((v) => `${path} at ${width}: ${v.id} (${v.impact}) ${v.nodes.slice(0, 3).map((n) => n.target.join(" ") + " " + (n.any[0]?.message ?? "")).join(" || ")}`));
    }
    if (SHOTS && width !== 320) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: true });
  }
  const headings = await page.locator("h1:visible").count();
  if (headings !== 1) problems.push(`${path}: ${headings} main headings`);
  if (!(await page.title())) problems.push(`${path}: no title`);
  return problems;
}
