import { redirect } from "next/navigation";
import { getActor, homeFor } from "@/server/session";

/** Sends a signed-in person to the part of PropertyOS they use. */
export async function GET() {
  const actor = await getActor();
  redirect(actor ? homeFor(actor) : "/sign-in");
}
