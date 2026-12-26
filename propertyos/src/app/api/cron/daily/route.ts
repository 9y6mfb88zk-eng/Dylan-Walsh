import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";
import { explain } from "@/server/errors";
import { runDaily } from "@/server/jobs";
import { clear, count } from "@/server/throttle";

const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

const DUE = "daily-job";

/** Called once a day by a scheduler, with the shared secret. With `?when=due` it can be called more often, and runs only if it hasn't in the last 20 hours. */
export async function POST(request: Request) {
  const secret = env().CRON_SECRET;
  if (!secret || !same(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("Not found", { status: 404 });
  const ifDue = new URL(request.url).searchParams.get("when") === "due";
  try {
    if (ifDue && (await count(DUE, 20 * 3600)) > 1) return Response.json({ due: false });
    const report = await runDaily();
    console.log(JSON.stringify({ level: "info", where: "daily", ...report }));
    return Response.json(report, { status: report.problems ? 500 : 200 });
  } catch (e) {
    explain(e, "daily");
    if (ifDue) await clear(DUE).catch(() => undefined);
    return new Response("The daily job failed", { status: 500 });
  }
}
