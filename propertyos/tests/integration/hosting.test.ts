import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST } from "@/app/api/cron/daily/route";
import { db, scoped } from "@/server/db";
import { env } from "@/server/env";
import { deleteFile, getFile, newStorageKey, putFile } from "@/server/files";
import { storedFiles } from "@/server/schema";
import { clear } from "@/server/throttle";

describe("files kept in the database", () => {
  const before = env().STORAGE_DRIVER;
  beforeAll(() => void (env().STORAGE_DRIVER = "database"));
  afterAll(() => void (env().STORAGE_DRIVER = before));

  it("saves, returns and deletes exactly what was uploaded", async () => {
    const key = newStorageKey(randomUUID());
    const body = Buffer.from(Array.from({ length: 70_000 }, (_, i) => i % 256));
    await putFile(key, body);
    expect((await getFile(key)).equals(body)).toBe(true);
    await deleteFile(key);
    await expect(getFile(key)).rejects.toThrow("no such file");
    expect(await db.select().from(storedFiles).where(eq(storedFiles.key, key))).toEqual([]);
    await expect(putFile("../../etc/passwd", body)).rejects.toThrow("Bad storage key");
  });

  it("can't be read by the role that customers' queries run as", async () => {
    const failure = await scoped(randomUUID(), (tx) => tx.execute(sql`select * from stored_files`)).catch((e) => e);
    expect(String(failure.cause?.message ?? failure)).toContain("permission denied");
  });
});

describe("the daily job on a host without a scheduler", () => {
  const call = (secret: string) => POST(new Request("http://localhost:3000/api/cron/daily?when=due", { method: "POST", headers: { Authorization: `Bearer ${secret}` } }));
  it("runs when due, not again the same day, and never without the secret", async () => {
    env().CRON_SECRET = "hosting-test";
    await clear("daily-job");
    expect((await call("wrong")).status).toBe(404);
    expect(await (await call("hosting-test")).json()).toHaveProperty("accounts");
    expect(await (await call("hosting-test")).json()).toEqual({ due: false });
    await clear("daily-job");
  });
});
