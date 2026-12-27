import { daysBetween, plural } from "./format";
import { propertyOf } from "./selectors";
import { TRADE_FOR } from "./triage";
import type { Category, Contractor, Workspace } from "./types";

/** Wider areas a contractor might name instead of the town. Anywhere else is matched on the town itself. */
const REGIONS: Record<string, string[]> = {
  Manchester: ["manchester"],
  Leeds: ["leeds", "west yorkshire"],
  Preston: ["preston", "lancashire"],
  Liverpool: ["liverpool", "merseyside"],
  Sheffield: ["sheffield", "south yorkshire"],
  Chester: ["cheshire"],
};

/** Contractors for a job, best fit first: right trade, free to work, knows the property, covers the area. */
export function rankContractors(s: Workspace, job: { category: Category; propertyId: string }) {
  const trade = TRADE_FOR[job.category];
  const city = propertyOf(s, job.propertyId)?.city ?? "";
  const areas = [...(REGIONS[city] ?? []), city.toLowerCase()].filter(Boolean);
  return s.contractors
    .filter((c) => !c.archived)
    .map((contractor) => {
      const jobsHere = s.cases.filter((c) => c.propertyId === job.propertyId && c.contractorId === contractor.id && c.status === "Completed").length;
      const area = contractor.area.toLowerCase();
      const local = areas.some((a) => area.includes(a)) || (area === "yorkshire" && areas.some((a) => a.includes("yorkshire")));
      const fits = contractor.trade === trade;
      const free = contractor.status !== "Not taking work";
      return { contractor, jobsHere, local, fits, free, score: (fits ? 100 : 0) + (free ? 50 : 0) + (local ? 10 : 0) + Math.min(jobsHere, 4) * 4 + (contractor.status === "Available" ? 3 : 0) };
    })
    .sort((a, b) => b.score - a.score || a.contractor.company.localeCompare(b.contractor.company));
}

/** The best fit and why. Undefined when nobody in the directory has the right trade and is taking work. */
export function suggestContractor(s: Workspace, job: { category: Category; propertyId: string }): { contractor: Contractor; reason: string } | undefined {
  const best = rankContractors(s, job)[0];
  if (!best?.fits || !best.free) return undefined;
  const city = propertyOf(s, job.propertyId)?.city ?? "this area";
  const name = best.contractor.company;
  const reason = best.jobsHere
    ? `${name} has finished ${plural(best.jobsHere, "job")} at this property${best.local ? ` and covers ${city}` : ""}.`
    : best.local
      ? `${name} covers ${city}.`
      : `${name} has the right trade. Check they cover ${city}.`;
  return { contractor: best.contractor, reason };
}

/** Facts about a contractor's finished jobs. Averages need at least two jobs, so one odd case is not taken as a pattern. */
export function performance(s: Workspace, c: Contractor) {
  const done = s.cases.filter((k) => k.contractorId === c.id && k.status === "Completed" && k.completedAt);
  const invoices = s.invoices.filter((i) => i.contractorId === c.id);
  const lengths = done.map((k) => Math.max(0, daysBetween(k.reportedAt, k.completedAt!))).sort((a, b) => a - b);
  const gaps = done.flatMap((k) => {
    const quote = k.quotes.find((q) => q.status === "Approved" && q.contractorId === c.id);
    const billed = invoices.filter((i) => i.caseId === k.id).reduce((t, i) => t + i.amount, 0);
    return quote && billed ? [(billed - quote.amount) / quote.amount] : [];
  });
  const billed = Math.round(invoices.reduce((t, i) => t + i.amount, 0) * 100) / 100;
  return {
    finished: done.length,
    problems: done.filter((k) => k.tenantFeedback === "problem" || k.events.some((e) => e.kind === "feedback" && e.text.includes("not fixed"))).length,
    toFinish: lengths.length > 1 ? lengths[Math.floor(lengths.length / 2)] : undefined,
    overQuote: gaps.length > 1 ? Math.round((gaps.reduce((a, b) => a + b, 0) / gaps.length) * 100) : undefined,
    billed,
    average: invoices.length ? billed / invoices.length : undefined,
  };
}
