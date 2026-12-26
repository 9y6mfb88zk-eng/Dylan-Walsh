import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { CaseDetail } from "@/features/maintenance/case-detail";
import { byRef, loadCases } from "@/server/cases";
import { scoped } from "@/server/db";
import { cases } from "@/server/schema";
import { activeMembership, requireActor } from "@/server/session";

export const metadata: Metadata = { title: "Maintenance case" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const m = activeMembership(await requireActor());
  const { id } = await params;
  const [full] = m ? await scoped(m.orgId, (tx) => loadCases(tx, and(eq(cases.orgId, m.orgId), byRef(id)))) : [];
  return <CaseDetail full={full} />;
}
