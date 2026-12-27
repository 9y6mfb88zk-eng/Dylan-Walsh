import { sql } from "drizzle-orm";
import { db } from "@/server/db";
import { explain } from "@/server/errors";

/** For uptime checks. Says only whether the app can reach its database. */
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    explain(e, "health");
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
