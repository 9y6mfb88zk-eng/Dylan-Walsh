import { plural } from "./format";
import { propertyOf } from "./selectors";
import { TRADE_FOR } from "./triage";
import type { Category, Contractor, DemoState } from "./types";

/** Counties and regions a contractor might list for each city in the sample data. */
const REGIONS: Record<string, string[]> = {
  Manchester: ["manchester"],
  Leeds: ["leeds", "west yorkshire"],
  Preston: ["preston", "lancashire"],
  Liverpool: ["liverpool", "merseyside"],
  Sheffield: ["sheffield", "south yorkshire"],
  Chester: ["cheshire"],
};

/** Contractors for a job, best fit first: right trade, free to work, knows the property, covers the area. */
export function rankContractors(s: DemoState, job: { category: Category; propertyId: string }) {
  const trade = TRADE_FOR[job.category];
  const city = propertyOf(s, job.propertyId)?.city ?? "";
  const areas = [...(REGIONS[city] ?? []), city.toLowerCase()].filter(Boolean);
  return s.contractors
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
export function suggestContractor(s: DemoState, job: { category: Category; propertyId: string }): { contractor: Contractor; reason: string } | undefined {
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
