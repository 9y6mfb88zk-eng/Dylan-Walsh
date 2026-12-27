import "server-only";
import { env } from "./env";

/** Only pages on our own site may post to our routes, whatever cookies the browser attaches. */
export const fromOurSite = (request: Request) => request.headers.get("origin") === new URL(env().APP_URL).origin;
