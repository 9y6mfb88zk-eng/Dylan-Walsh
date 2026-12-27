import { explain } from "@/server/errors";
import { getFile } from "@/server/files";
import { getActor } from "@/server/session";
import { findFile } from "@/server/uploads";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getActor();
    const file = actor && (await findFile(actor, (await params).id));
    if (!file) return new Response("Not found", { status: 404 });
    const body = await getFile(file.storageKey);
    const plain = file.name.replace(/[^\x20-\x7e]|["\\]/g, "_");
    return new Response(new Uint8Array(body), {
      headers: {
        "Content-Type": file.mime,
        "Content-Length": String(body.length),
        // Photos can be shown on a page. Everything else is downloaded, never opened as part of the site.
        "Content-Disposition": `${file.mime === "image/jpeg" ? "inline" : "attachment"}; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-cache, max-age=0",
        ETag: `"${file.sha256}"`,
      },
    });
  } catch (e) {
    explain(e, "download");
    return new Response("That file could not be opened. Please try again.", { status: 500 });
  }
}
