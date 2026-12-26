import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";
import { explain } from "@/server/errors";
import { runDaily } from "@/server/jobs";

const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

/** Called once a day by a scheduler, with the shared secret. */
export async function POST(request: Request) {
  const secret = env().CRON_SECRET;
  if (!secret || !same(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("Not found", { status: 404 });
  try {
    const report = await runDaily();
    console.log(JSON.stringify({ level: "info", where: "daily", ...report }));
    return Response.json(report, { status: report.problems ? 500 : 200 });
  } catch (e) {
    explain(e, "daily");
    return new Response("The daily job failed", { status: 500 });
  }
}
