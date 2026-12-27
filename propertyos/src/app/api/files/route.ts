import { explain, UserError } from "@/server/errors";
import { MAX_BYTES } from "@/server/files";
import { fromOurSite } from "@/server/origin";
import { getActor } from "@/server/session";
import { receive } from "@/server/uploads";

export async function POST(request: Request) {
  try {
    if (!fromOurSite(request)) throw new UserError("That request did not come from PropertyOS.", 403);
    const actor = await getActor();
    if (!actor) throw new UserError("You have been signed out. Sign in again to carry on.", 401);
    if (Number(request.headers.get("content-length") ?? Infinity) > MAX_BYTES + 100_000) throw new UserError("Files can be up to 20 MB.", 413);
    return Response.json({ ok: true, ...(await receive(actor, await request.formData())) });
  } catch (e) {
    const { message, status } = explain(e, "upload");
    return Response.json({ ok: false, message }, { status });
  }
}
