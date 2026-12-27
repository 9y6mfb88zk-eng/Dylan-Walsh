import { explain, forbidden } from "@/server/errors";
import { exportPerson } from "@/server/export";
import { getActor } from "@/server/session";
import { limit } from "@/server/throttle";

export async function GET() {
  try {
    const actor = await getActor();
    if (!actor) throw forbidden("Sign in first.");
    await limit(`export-me:${actor.id}`, 10, 3600);
    return new Response(JSON.stringify(await exportPerson(actor), null, 2), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="My PropertyOS data.json"', "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    const { message, status } = explain(e, "export.me");
    return new Response(message, { status });
  }
}
