import { FileText, Quote as QuoteIcon, Sparkles } from "lucide-react";
import { Badge, DocumentBadge, PriorityIcon, PriorityLabel, StatusIcon, StatusLabel } from "@/components/ui/status";
import type { CaseStatus, DocumentStatus, Priority } from "@/lib/types";

/** Small static pieces of the interface used to illustrate features. Not interactive. */

const card = "rounded-lg border border-line bg-surface shadow-raise";

export function CasesFragment() {
  const rows: [Priority, string, string, CaseStatus][] = [
    ["Urgent", "Kitchen ceiling leak", "24 Victoria Road", "Scheduled"],
    ["Urgent", "Faulty boiler", "8 Park Avenue", "Awaiting quotation"],
    ["High", "Broken front door lock", "16 Station Road", "In progress"],
    ["Medium", "Bathroom extractor fan failure", "Kingsway Court", "Approved"],
  ];
  return (
    <ul className={`${card} divide-y divide-line`} aria-hidden>
      {rows.map(([p, title, place, status]) => (
        <li key={title} className="flex items-center gap-3 px-4 py-3">
          <PriorityIcon priority={p} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-ink">{title}</span>
            <span className="block text-[13px] text-muted">{place}</span>
          </span>
          <StatusIcon status={status} className="sm:hidden" />
          <StatusLabel status={status} className="hidden! w-40 text-[13px] sm:inline-flex!" />
        </li>
      ))}
    </ul>
  );
}

export function TriageFragment() {
  return (
    <div className={card} aria-hidden>
      <p className="border-b border-line px-4 py-3 text-sm text-ink">&ldquo;No hot water since last night and we have a newborn&rdquo;</p>
      <dl className="grid grid-cols-2 gap-y-3 px-4 py-3.5 text-sm">
        <div>
          <dt className="text-[13px] text-muted">Urgency</dt>
          <dd className="mt-0.5 font-medium text-ink">
            <PriorityLabel priority="Urgent" />
          </dd>
        </div>
        <div>
          <dt className="text-[13px] text-muted">Trade</dt>
          <dd className="mt-0.5 font-medium text-ink">Heating engineer</dd>
        </div>
      </dl>
      <p className="flex items-start gap-2 border-t border-line px-4 py-3 text-[13px]">
        <Sparkles className="mt-0.5 size-3.5 shrink-0 text-accent" />
        Ask whether there is an error code on the boiler display.
      </p>
    </div>
  );
}

export function CostsFragment() {
  const rows: [string, number][] = [
    ["42 Willow Close", 1397],
    ["19 Beech Grove", 1090],
    ["8 Park Avenue", 915],
  ];
  return (
    <div className={`${card} space-y-3 px-4 py-4`} aria-hidden>
      {rows.map(([name, v]) => (
        <div key={name}>
          <p className="mb-1 flex justify-between text-[13px]">
            <span className="text-ink">{name}</span>
            <span className="font-medium text-ink tabular-nums">£{v.toLocaleString("en-GB")}</span>
          </p>
          <div className="h-2 rounded-r-[4px] bg-sunken">
            <div className="h-full rounded-r-[4px] bg-series-1" style={{ width: `${(v / 1397) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DocumentsFragment() {
  const rows: [string, string, DocumentStatus][] = [
    ["Gas safety record", "42 Willow Close", "Expired"],
    ["Gas safety record", "8 Park Avenue", "Expiring soon"],
    ["Electrical inspection report", "24 Victoria Road", "Current"],
  ];
  return (
    <ul className={`${card} divide-y divide-line`} aria-hidden>
      {rows.map(([name, place, status]) => (
        <li key={place} className="flex items-center gap-3 px-4 py-3">
          <FileText className="size-4.5 shrink-0 text-navy-300" strokeWidth={1.5} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-ink">{name}</span>
            <span className="block text-[13px] text-muted">{place}</span>
          </span>
          <DocumentBadge status={status} />
        </li>
      ))}
    </ul>
  );
}

export const QuoteFragment = () => (
  <div className="flex items-center justify-between gap-2 text-sm">
    <span className="flex items-center gap-2 font-semibold text-ink">
      <QuoteIcon className="size-3.5 text-muted" />
      £310
    </span>
    <Badge tone="ok">Approved</Badge>
  </div>
);
