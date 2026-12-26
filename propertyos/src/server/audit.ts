import "server-only";
import type { db, Tx } from "./db";
import { auditLog } from "./schema";

/** Records who did what. Never pass passwords, links, message text or bank details in `detail`. */
export const audit = async (on: typeof db | Tx, entry: { orgId?: string; userId?: string; actor: string; action: string; entity?: string; detail?: string }) => {
  await on.insert(auditLog).values(entry);
};
