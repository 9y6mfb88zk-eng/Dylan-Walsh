import { isoDate } from "@/lib/format";
import { explain, forbidden } from "@/server/errors";
import { exportAccount } from "@/server/export";
import { activeMembership, getActor } from "@/server/session";
import { limit } from "@/server/throttle";

export async function GET() {
  try {
    const actor = await getActor();
    const m = actor && activeMembership(actor);
    if (!actor || m?.role !== "owner") throw forbidden("Only the account owner can download the account's data.");
    await limit(`export:${m.orgId}`, 6, 3600, "You have downloaded this several times. Please wait an hour.");
    return new Response(await exportAccount(m.orgId, actor), {
      headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="PropertyOS ${isoDate(new Date().toISOString())}.zip"`, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    const { message, status } = explain(e, "export");
    return new Response(message, { status });
  }
}
