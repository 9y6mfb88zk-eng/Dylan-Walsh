import { buildSeed } from "@/lib/seed";
import type { Workspace } from "@/lib/types";

let cached: { day: string; workspace: Workspace } | undefined;

/** The made-up portfolio shown in pictures of the product. Rebuilt once a day so its dates stay current. */
export function sampleWorkspace(): Workspace {
  const now = new Date();
  now.setUTCHours(9, 0, 0, 0);
  const day = now.toISOString();
  if (cached?.day !== day) {
    cached = { day, workspace: { ...buildSeed(day), me: { id: "", name: "", email: "", role: "owner", areas: [] }, account: { id: "", name: "", others: [], emailReady: false } } };
  }
  return cached.workspace;
}
