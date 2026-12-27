import "server-only";
import { sql, type ExtractTablesWithRelations } from "drizzle-orm";
import { drizzle, type NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgTransaction } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { env } from "./env";
import * as schema from "./schema";

type Db = ReturnType<typeof connect>;
export type Tx = PgTransaction<NodePgQueryResultHKT, typeof schema, ExtractTablesWithRelations<typeof schema>>;

const connect = () => {
  const pool = new Pool({ connectionString: env().DATABASE_URL, max: env().DATABASE_POOL, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 });
  // An idle connection dropping is normal on hosted databases. Without a handler it would stop the process.
  pool.on("error", (e) => console.error("Database connection lost:", e.message));
  return drizzle(pool, { schema });
};

// Kept on globalThis so hot reloads in development do not open a new pool each time.
const store = globalThis as unknown as { propertyosDb?: Db };

/**
 * Unscoped access. Only for work that happens before an account is known (sign-in, invitations),
 * across accounts (the daily job, Stripe events, platform administration) or on a person's own rows.
 * Everything about a customer's records goes through `scoped`.
 */
export const db = new Proxy({} as Db, {
  get: (_, key) => {
    const real = (store.propertyosDb ??= connect());
    const value = Reflect.get(real, key, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Runs `work` in one transaction that can only see and change the accounts named. Enforced by the database. */
export async function scoped<T>(orgIds: string | string[], work: (tx: Tx) => Promise<T>): Promise<T> {
  const ids = [orgIds].flat();
  if (!ids.every((id) => UUID.test(id))) throw new Error("Not an account id");
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.org_ids', ${ids.join(",")}, true), set_config('role', 'propertyos_app', true)`);
    return work(tx);
  });
}
