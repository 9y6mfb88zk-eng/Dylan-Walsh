// Applies any database migrations that have not run yet. Safe to run on every deployment.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL first.");
  process.exit(1);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  // One migration run at a time, even if two servers start together.
  await client.query("select pg_advisory_lock(727274)");
  await migrate(drizzle(client), { migrationsFolder: path.join(path.dirname(fileURLToPath(import.meta.url)), "../drizzle") });
  console.log("Database is up to date.");
} finally {
  await client.end();
}
