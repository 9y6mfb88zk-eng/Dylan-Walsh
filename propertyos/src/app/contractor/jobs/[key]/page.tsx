import { FileQuestion } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Panel } from "@/components/ui/panel";
import { JobView } from "@/features/contractor/job-view";
import { findJob } from "@/server/actions/contractor";
import { homeFor, requireActor } from "@/server/session";

export const metadata: Metadata = { title: "Job" };

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const actor = await requireActor("/contractor");
  if (!actor.business) redirect(homeFor(actor));
  const found = await findJob(actor.business, (await params).key);
  if (!found) {
    return (
      <Panel>
        <EmptyState icon={FileQuestion} title="You don't have this job" body="The landlord may have given it to someone else, or the link is out of date." action={<ButtonLink href="/contractor">Your jobs</ButtonLink>} />
      </Panel>
    );
  }
  return <JobView job={found.job} now={new Date().toISOString()} me={actor.business.company} />;
}
