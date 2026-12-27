import "server-only";
import { sql } from "drizzle-orm";
import { db } from "./db";
import { UserError } from "./errors";
import { throttle } from "./schema";

/** Counts one use and returns how many there have been in the current window. */
export async function count(key: string, seconds: number) {
  const until = sql`now() + make_interval(secs => ${seconds})`;
  const [row] = await db
    .insert(throttle)
    .values({ key, count: 1, resetsAt: until as unknown as string })
    .onConflictDoUpdate({
      target: throttle.key,
      set: { count: sql`case when ${throttle.resetsAt} < now() then 1 else ${throttle.count} + 1 end`, resetsAt: sql`case when ${throttle.resetsAt} < now() then ${until} else ${throttle.resetsAt} end` },
    })
    .returning({ count: throttle.count });
  return row.count;
}

export async function current(key: string) {
  const [row] = await db.select({ count: throttle.count }).from(throttle).where(sql`${throttle.key} = ${key} and ${throttle.resetsAt} > now()`);
  return row?.count ?? 0;
}

export const clear = (key: string) => db.delete(throttle).where(sql`${throttle.key} = ${key}`);

export async function limit(key: string, max: number, seconds: number, message = "That is more than we allow in a short time. Please wait a while and try again.") {
  if ((await count(key, seconds)) > max) throw new UserError(message, 429);
}
