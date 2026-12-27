import { explain } from "@/server/errors";
import { readInvoice } from "@/server/invoice-access";
import { invoicePdf } from "@/server/invoice-pdf";
import { getActor } from "@/server/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getActor();
    const found = actor && (await readInvoice(actor, (await params).id));
    if (!found) return new Response("Not found", { status: 404 });
    const body = await invoicePdf(found.detail);
    const name = `Invoice ${found.detail.number}`.replace(/[^\w .-]/g, "-");
    return new Response(new Uint8Array(body), {
      headers: { "Content-Type": "application/pdf", "Content-Length": String(body.length), "Content-Disposition": `attachment; filename="${name}.pdf"`, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    explain(e, "invoice.pdf");
    return new Response("The invoice could not be made into a PDF. Please try again.", { status: 500 });
  }
}
