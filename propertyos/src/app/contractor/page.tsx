import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { JobsList } from "@/features/contractor/jobs-list";
import { linksOf, loadJobs } from "@/server/actions/contractor";
import { homeFor, requireActor } from "@/server/session";

export const metadata: Metadata = { title: "Jobs" };

export default async function Page() {
  const actor = await requireActor("/contractor");
  if (!actor.business) redirect(homeFor(actor));
  const [jobs, links] = await Promise.all([loadJobs(actor.business), linksOf(actor.business.id)]);
  return <JobsList jobs={jobs} now={new Date().toISOString()} landlords={links.length} />;
}
