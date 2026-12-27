import { applyEvent, stripe } from "@/server/billing";
import { billingReady, env } from "@/server/env";
import { explain } from "@/server/errors";

/** Stripe calls this. The signature proves it came from Stripe, and covers the exact bytes sent. */
export async function POST(request: Request) {
  if (!billingReady()) return new Response("Billing is not set up", { status: 503 });
  const signature = request.headers.get("stripe-signature");
  const body = await request.text();
  let event;
  try {
    event = await stripe().webhooks.constructEventAsync(body, signature ?? "", env().STRIPE_WEBHOOK_SECRET!);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  // A test event must never change a live account, or the other way round.
  if (event.livemode !== env().STRIPE_SECRET_KEY!.includes("_live_")) return new Response("Wrong mode", { status: 400 });
  try {
    return Response.json({ received: true, result: await applyEvent(event) });
  } catch (e) {
    explain(e, `stripe.${event.type}`);
    // Stripe tries again later when it gets an error.
    return new Response("Could not be saved", { status: 500 });
  }
}
