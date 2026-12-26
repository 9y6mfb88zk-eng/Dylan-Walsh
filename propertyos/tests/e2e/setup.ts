import pg from "pg";
import { testEnv } from "./env";

/** Empties the test database. Refuses to touch one that isn't clearly for tests. */
export default async function setup() {
  if (!/_e2e(\?|$)/.test(testEnv.DATABASE_URL)) throw new Error("The browser tests wipe their database, so its name must end in _e2e.");
  const client = new pg.Client({ connectionString: testEnv.DATABASE_URL });
  await client.connect();
  const { rows } = await client.query<{ tablename: string }>("select tablename from pg_tables where schemaname = 'public'");
  if (rows.length) await client.query(`truncate ${rows.map((r) => `"${r.tablename}"`).join(", ")} cascade`);
  await client.end();
}
