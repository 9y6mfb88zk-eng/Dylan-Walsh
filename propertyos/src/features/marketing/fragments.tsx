import { Sparkles } from "lucide-react";
import { PriorityLabel } from "@/components/ui/status";
import type { DocumentStatus } from "@/lib/types";

/** Small static pieces of the interface used to illustrate features. Not interactive. */

const card = "rounded-lg border border-line bg-surface shadow-raise";

export function QueueFragment() {
  const rows: [string, string, string, string][] = [
    ["bg-danger-mark", "£485 quotation for faulty boiler", "8 Park Avenue", "Approve £485"],
    ["bg-warn-mark", "Book a visit for extractor fan failure", "Kingsway Court", "Book visit"],
    ["bg-warn-mark", "£142 invoice to approve", "42 Willow Close", "Approve £142"],
  ];
  return (
    <ul className={`${card} divide-y divide-line`} aria-hidden>
      {rows.map(([dot, title, place, action]) => (
        <li key={title} className="flex items-center gap-3 px-4 py-3">
          <span className={`size-2 shrink-0 rounded-full ${dot}`} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-ink">{title}</span>
            <span className="block text-[13px] text-muted">{place}</span>
          </span>
          <span className="hidden shrink-0 rounded-md border border-line-strong px-2.5 py-1 text-[13px] font-medium text-ink sm:block">{action}</span>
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

export function DocumentsFragment() {
  const rows: [string, DocumentStatus[]][] = [
    ["24 Victoria Road", ["Current", "Current", "Current"]],
    ["8 Park Avenue", ["Expiring soon", "Current", "Current"]],
    ["42 Willow Close", ["Expired", "Current", "Current"]],
  ];
  return (
    <div className={`${card} overflow-hidden text-[13px]`} aria-hidden>
      <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr] border-b border-line text-xs font-medium text-muted [&>*]:px-3 [&>*]:py-2">
        <span>Property</span>
        <span>Gas</span>
        <span>Electrical</span>
        <span>Insurance</span>
      </div>
      {rows.map(([place, states]) => (
        <div key={place} className="grid grid-cols-[1.4fr_1fr_1fr_1fr] border-b border-line last:border-0 [&>*]:px-3 [&>*]:py-2.5">
          <span className="truncate font-medium text-ink">{place}</span>
          {states.map((st, i) => (
            <span key={i} className={st === "Expired" ? "bg-danger-tint font-medium text-danger" : st === "Expiring soon" ? "bg-warn-tint font-medium text-warn" : "text-ok"}>
              {st === "Expired" ? "Expired" : st === "Expiring soon" ? "18 days" : "In date"}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

export function TenantFragment() {
  return (
    <div className={`${card} mx-auto max-w-sm p-5`} aria-hidden>
      <p className="text-lg font-semibold text-ink">Kitchen ceiling leak</p>
      <p className="mt-1 text-[15px]">A visit has been offered</p>
      <div className="mt-4 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={`h-1.5 flex-1 rounded-full ${n < 4 ? "bg-accent" : "bg-line-strong"}`} />
        ))}
      </div>
      <div className="mt-5 rounded-lg border border-accent-soft bg-accent-tint px-4 py-3.5">
        <p className="font-semibold text-ink">Tomorrow, 08:00 to 10:00</p>
        <p className="mt-0.5 text-sm">Halewright Plumbing</p>
      </div>
      <p className="mt-4 rounded-md bg-accent px-4 py-3 text-center text-[15px] font-medium text-white">This time works</p>
    </div>
  );
}

export function JobFragment() {
  return (
    <div className={`${card} mx-auto max-w-sm overflow-hidden`} aria-hidden>
      <div className="p-5">
        <p className="text-lg font-semibold text-ink">Shower losing pressure</p>
        <p className="mt-0.5 text-sm text-muted">Leeds LS6, from Lawson Lettings</p>
        <p className="mt-4 text-[15px] text-ink">&ldquo;The pressure drops to a trickle after a minute.&rdquo;</p>
      </div>
      <div className="flex gap-2.5 border-t border-line bg-canvas px-5 py-4">
        <span className="rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-white">Accept the job</span>
        <span className="rounded-md border border-line-strong bg-surface px-4 py-2.5 text-sm font-medium text-ink">I can&apos;t take it</span>
      </div>
    </div>
  );
}
