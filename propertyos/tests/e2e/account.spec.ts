import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { database, landlord, mail, noTrouble, PASSWORD, register, signIn, unique, visitor } from "./helpers";

function totp(secret: string, at = Date.now()) {
  const bits = [...secret.replace(/=+$/, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}

const signOut = async (page: import("@playwright/test").Page) => {
  await page.getByRole("button", { name: /Test Landlord|Account/ }).first().click();
  await page.getByRole("menuitem", { name: "Sign out" }).or(page.getByRole("button", { name: "Sign out" })).first().click();
  await page.waitForURL(/sign-in|\/$/);
};

test("register, confirm, sign out and sign in", async ({ browser }) => {
  const page = await visitor(browser);
  const email = unique("landlord");
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Test Landlord");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use at least 12 characters")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  // Not usable until the address is confirmed.
  await signIn(page, email);
  await expect(page.getByText("You need to confirm")).toBeVisible();
  await page.goto((await mail(email, /Confirm your email/)).link);
  await page.getByLabel("Account name").fill("Test Lettings");
  await page.getByRole("button", { name: "Open my account" }).click();
  await page.waitForURL("**/app");
  await expect(page.getByRole("heading").first()).toBeVisible();

  const [session] = (await page.context().cookies()).filter((c) => c.name.endsWith("session_token"));
  expect(session).toMatchObject({ httpOnly: true, sameSite: "Lax" });

  await signOut(page);
  await page.goto("/app");
  await expect(page).toHaveURL(/sign-in/);
  await signIn(page, email);
  await page.waitForURL("**/app");

  // Registering again says the same thing to the visitor, and tells the owner of the address by email.
  const other = await visitor(browser);
  await other.goto("/register");
  await other.getByLabel("Your name").fill("Someone");
  await other.getByLabel("Email address").fill(email);
  await other.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await other.getByRole("button", { name: "Create account" }).click();
  await expect(other.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await mail(email, /already have/);
  noTrouble(page);
});

test("forgotten password", async ({ browser }) => {
  const page = await visitor(browser);
  const email = await landlord(page);
  const other = await visitor(browser);
  await other.goto("/forgot-password");
  await other.getByLabel("Email address").fill(email);
  await other.getByRole("button", { name: "Send me a link" }).click();
  await expect(other.getByText("has an account, we have sent it a link")).toBeVisible();
  const { link } = await mail(email, /Reset your/);
  await other.goto(link);
  await other.getByLabel("New password").fill("a brand new long password");
  await other.getByRole("button", { name: "Save new password" }).click();
  await expect(other.getByRole("heading", { name: "Password changed" })).toBeVisible();

  // The old session has ended, the old password no longer works and the link can't be used again.
  await page.goto("/app");
  await expect(page).toHaveURL(/sign-in/);
  await signIn(page, email);
  await expect(page.getByText("don't match")).toBeVisible();
  await signIn(page, email, "a brand new long password");
  await page.waitForURL("**/app");
  await other.goto(link);
  await other.getByLabel("New password").fill("another brand new password");
  await other.getByRole("button", { name: "Save new password" }).click();
  await expect(other.getByRole("heading", { name: "This link no longer works" })).toBeVisible();

  // Someone who isn't registered gets the same answer, and no email.
  await other.goto("/forgot-password");
  await other.getByLabel("Email address").fill("nobody@people.propertyos-e2e.org");
  await other.getByRole("button", { name: "Send me a link" }).click();
  await expect(other.getByText("has an account, we have sent it a link")).toBeVisible();
});

test("repeated wrong passwords are stopped, whichever address they come from", async ({ browser }) => {
  const email = await landlord(await visitor(browser));
  const page = await visitor(browser);
  await page.goto("/sign-in");
  const guess = (password: string, from: string) =>
    page.request.post("/api/auth/sign-in/email", { data: { email, password }, headers: { "x-forwarded-for": from, origin: "http://localhost:3100" } });
  for (let i = 0; i < 8; i++) expect((await guess(`wrong password ${i}`, `172.16.4.${i}`)).status()).toBe(401);
  const right = await guess(PASSWORD, "172.16.4.99");
  expect(right.status()).toBe(429);
  expect((await database("select action from audit_log where action = 'signin.locked'")).length).toBeGreaterThan(0);
});

test("two-step sign-in", async ({ browser }) => {
  const page = await visitor(browser);
  const email = await landlord(page);
  await page.goto("/app/settings?tab=security");
  await page.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await page.getByLabel("Your password").fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  const secret = await page.locator(".font-mono").first().innerText();
  await expect(page.getByAltText(/scan with your authenticator/)).toBeVisible();
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Turn on", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Keep your recovery codes" })).toBeVisible();
  const recovery = await page.locator("ul.font-mono li").first().innerText();
  await page.getByRole("button", { name: "I have saved them" }).click();

  const phone = await visitor(browser);
  await signIn(phone, email);
  await expect(phone.getByRole("heading", { name: "Enter your code" })).toBeVisible();
  await phone.goto("/app");
  await expect(phone).toHaveURL(/sign-in/);
  await signIn(phone, email);
  await phone.getByLabel("Six-digit code").fill("000000");
  await phone.getByRole("button", { name: "Continue" }).click();
  await expect(phone.getByText("That code isn't right")).toBeVisible();
  await phone.getByLabel("Six-digit code").fill(totp(secret, Date.now() + 30_000));
  await phone.getByRole("button", { name: "Continue" }).click();
  await phone.waitForURL("**/app");

  const lost = await visitor(browser);
  await signIn(lost, email);
  await lost.getByRole("button", { name: "Use a recovery code" }).click();
  await lost.getByLabel("Recovery code").fill(recovery);
  await lost.getByRole("button", { name: "Continue" }).click();
  await lost.waitForURL("**/app");
  noTrouble(page);
});

test("export and delete everything", async ({ browser }) => {
  const page = await visitor(browser);
  const email = await landlord(page, "Dee Leet", "Leet Homes");
  const zip = await page.request.get("/api/export");
  expect(zip.headers()["content-type"]).toBe("application/zip");
  expect((await zip.body()).subarray(0, 2).toString()).toBe("PK");
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Delete my sign-in" }).click();
  await page.getByLabel("Your password").fill("not the password");
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByText("That password isn't right")).toBeVisible();
  await page.getByLabel("Your password").fill(PASSWORD);
  await page.getByRole("button", { name: "Delete for good" }).click();
  await page.waitForURL("**/goodbye");
  expect(await database('select id from "user" where email = $1', [email])).toEqual([]);
  expect(await database("select id from organisations where name = 'Leet Homes'")).toEqual([]);
});

test("a contractor can register without an invitation", async ({ browser }) => {
  const page = await visitor(browser);
  await register(page, { name: "Sam Spark", email: unique("electrician"), as: "Contractor" });
  await page.getByLabel("Business name").fill("Spark Ltd");
  await page.getByLabel("Main trade").selectOption("Electrician");
  await page.getByLabel("Area you cover").fill("York");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL("**/contractor");
  await expect(page.getByText("No landlord has added you yet")).toBeVisible();
  noTrouble(page);
});

test("nobody can make themselves an administrator, or reach parts of sign-in we don't use", async ({ browser }) => {
  const page = await visitor(browser);
  const headers = { origin: "http://localhost:3100" };
  const email = unique("sneaky");
  await page.request.post("/api/auth/sign-up/email", { headers, data: { name: "Sneaky", email, password: PASSWORD, platformAdmin: true, emailVerified: true, termsAcceptedAt: "x" } });
  expect(await database('select id from "user" where email = $1 and (platform_admin or email_verified)', [email])).toEqual([]);
  const spam = await page.request.post("/api/auth/sign-up/email", { headers, data: { name: "Win money at https://evil.example", email: unique("victim"), password: PASSWORD } });
  expect(spam.status()).toBe(400);

  const mine = await landlord(page);
  for (const path of ["update-user", "delete-user", "list-accounts", "sign-in/social"]) expect((await page.request.post(`/api/auth/${path}`, { headers, data: { name: "x", platformAdmin: true, provider: "google" } })).status(), path).toBe(404);
  expect(await database('select id from "user" where email = $1 and platform_admin', [mine])).toEqual([]);
  // The same request from another website is refused, even with the person's cookies.
  const forged = await page.request.post("/api/auth/change-password", { headers: { origin: "https://evil.example" }, data: { currentPassword: PASSWORD, newPassword: "taken over by someone" } });
  expect(forged.status()).toBe(403);
});
