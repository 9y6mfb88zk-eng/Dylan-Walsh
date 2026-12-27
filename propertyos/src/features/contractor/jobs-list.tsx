import { Briefcase, ChevronRight } from "lucide-react";
import Link from "next/link";
import { EmptyState, PageHeader, Panel, PanelHeader } from "@/components/ui/panel";
import { Badge, PriorityIcon } from "@/components/ui/status";
import { formatShort, money, plural, relativeDay } from "@/lib/format";
import type { Job } from "@/server/actions/contractor";

export const jobVisit = (j: Job) => j.visits.find((v) => v.state === "Booked");

/** Where a job stands, in the contractor's terms. */
export function jobState(j: Job, now: string): { label: string; tone: "accent" | "neutral" | "ok" | "warn"; yours: boolean } {
  const visit = jobVisit(j);
  const approved = j.quotes.some((q) => q.status === "Approved");
  if (!j.accepted) return { label: "New job. Can you take it?", tone: "accent", yours: true };
  if (j.status === "Completed") {
    if (j.invoices.some((i) => i.status === "Draft")) return { label: "Invoice not sent yet", tone: "warn", yours: true };
    if (j.invoices.length && j.invoices.every((i) => i.status === "Rejected")) return { label: "Invoice sent back", tone: "warn", yours: true };
    if (!j.invoices.length) return { label: "Finished. Send your invoice", tone: "accent", yours: true };
    return { label: j.invoices.every((i) => ["Paid", "Rejected"].includes(i.status)) ? "Paid" : "Invoice sent", tone: j.invoices.every((i) => i.status === "Paid") ? "ok" : "neutral", yours: false };
  }
  if (j.status === "In progress") return { label: "Work under way", tone: "accent", yours: true };
  if (visit) return { label: `Visit ${relativeDay(visit.date, now).toLowerCase()}, ${visit.window}`, tone: "accent", yours: false };
  if (approved || j.status === "Approved") return j.proposedTimes?.length ? { label: "Waiting for a date to be chosen", tone: "neutral", yours: false } : { label: "Approved. Suggest a time", tone: "accent", yours: true };
  if (j.quotes.some((q) => q.status === "Pending")) return { label: "Waiting for a decision on your price", tone: "neutral", yours: false };
  return { label: "Send a price", tone: "accent", yours: true };
}

export function JobsList({ jobs, now, landlords }: { jobs: Job[]; now: string; landlords: number }) {
  const rows = jobs.map((j) => ({ j, state: jobState(j, now) }));
  const yours = rows.filter((r) => r.state.yours);
  const waiting = rows.filter((r) => !r.state.yours && r.j.status !== "Completed");
  const done = rows.filter((r) => !r.state.yours && r.j.status === "Completed");
  return (
    <>
      <PageHeader title="Jobs" description={landlords ? `From ${plural(landlords, "landlord")}. You only see jobs you have been given.` : undefined} />
      {!jobs.length ? (
        <Panel>
          <EmptyState icon={Briefcase} title={landlords ? "No jobs at the moment" : "No landlord has added you yet"} body={landlords ? "You will get an email when a landlord gives you a job." : "Ask your landlord to add you as a contractor in PropertyOS and invite you with the email address you signed in with."} />
        </Panel>
      ) : null}
      <div className="space-y-5">
        <Group title="Needs you" rows={yours} />
        <Group title="In hand" rows={waiting} />
        <Group title="Finished" rows={done} />
      </div>
    </>
  );
}

function Group({ title, rows }: { title: string; rows: { j: Job; state: ReturnType<typeof jobState> }[] }) {
  if (!rows.length) return null;
  return (
    <Panel className="overflow-hidden">
      <PanelHeader title={title} description={plural(rows.length, "job")} />
      <ul className="divide-y divide-line border-t border-line">
        {rows.map(({ j, state }) => {
          const price = j.quotes.findLast((q) => q.status === "Approved" || q.status === "Pending");
          return (
            <li key={j.key}>
              <Link href={`/contractor/jobs/${j.key}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
                <PriorityIcon priority={j.priority} />
                <span className="min-w-0 flex-1">
                  <span className="sr-only">{j.priority} priority. </span>
                  <span className="block font-medium text-ink">{j.title}</span>
                  <span className="block truncate text-[13px] text-muted">
                    {j.place}. {j.landlord}, reported {formatShort(j.reportedAt)}
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px]">
                    <Badge tone={state.tone}>{state.label}</Badge>
                    {price ? <span className="tabular-nums">{money(price.amount)}</span> : null}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
