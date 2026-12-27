"use client";

import clsx from "clsx";
import { ChevronDown, Repeat } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, Panel, PanelHeader, PanelLink, Stat, StatStrip } from "@/components/ui/panel";
import { useWorkspace } from "@/lib/workspace";
import { formatDate, money, plural } from "@/lib/format";
import { repeatSpend } from "@/lib/intelligence";
import { inRange, propertyOf, sum, type Range } from "@/lib/selectors";
import { RANGE_LABEL } from "./finance-data";

/** What has been spent going back to the same kind of fault at the same property. */
export function RepeatRepairs({ range, propertyId }: { range: Range; propertyId: string }) {
  const s = useWorkspace();
  const [open, setOpen] = useState<string>();
  const groups = repeatSpend(s, (at) => inRange(at, range, s.now)).filter((g) => !propertyId || g.propertyId === propertyId);
  const repeat = groups.reduce((t, g) => t + g.amount, 0);
  const total = sum(s.invoices.filter((i) => (!propertyId || i.propertyId === propertyId) && inRange(i.receivedAt, range, s.now)));
  const max = groups[0]?.amount ?? 1;
  return (
    <div className="space-y-5">
      <StatStrip className="grid-cols-1 sm:grid-cols-3">
        <Stat label="Spent on repeat repairs" value={money(repeat)} detail={`In ${RANGE_LABEL[range]}`} />
        <Stat label="Share of all spend" value={total ? `${Math.round((repeat / total) * 100)}%` : "0%"} detail={`Of ${money(total)}`} />
        <Stat label="Repeat invoices" value={groups.reduce((t, g) => t + g.invoices.length, 0)} detail={plural(groups.length, "recurring fault")} />
      </StatStrip>
      <Panel className="overflow-hidden">
        <PanelHeader title="Where the money goes back" description="Select a row to see each repair" action={<PanelLink href="/app/intelligence">Property intelligence</PanelLink>} />
        {groups.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {groups.map((g) => {
              const on = open === g.key;
              const p = propertyOf(s, g.propertyId);
              return (
                <li key={g.key}>
                  <button type="button" aria-expanded={on} onClick={() => setOpen(on ? undefined : g.key)} className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 px-4 py-3 text-left hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-ink">
                        {g.category} at {p?.address}
                      </span>
                      <span className="block text-[13px] text-muted">{plural(g.invoices.length, "repeat repair")}</span>
                      <span className="mt-1.5 block h-1.5 max-w-md rounded-r-[3px] bg-sunken">
                        <span className="block h-full rounded-r-[3px] bg-series-1" style={{ width: `${(g.amount / max) * 100}%` }} />
                      </span>
                    </span>
                    <span className="text-sm font-medium text-ink tabular-nums">{money(g.amount)}</span>
                    <ChevronDown className={clsx("size-4 text-muted transition-transform duration-100", on && "rotate-180")} aria-hidden />
                  </button>
                  {on ? (
                    <ul className="border-t border-line bg-canvas px-4 py-2 sm:px-5">
                      {g.invoices
                        .toSorted((a, b) => b.receivedAt.localeCompare(a.receivedAt))
                        .map((i) => (
                          <li key={i.id} className="flex items-center justify-between gap-4 py-2 text-sm">
                            <span className="min-w-0">
                              <Link href={`/app/maintenance/${i.caseId}`} className="font-medium text-ink hover:text-accent hover:underline">
                                {i.description}
                              </Link>
                              <span className="block text-[13px] text-muted">{formatDate(i.receivedAt)}</span>
                            </span>
                            <span className="tabular-nums">{money(i.amount)}</span>
                          </li>
                        ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState icon={Repeat} title="No repeat repairs" body="No property has gone back to the same type of fault in this period." />
        )}
        <p className="border-t border-line px-4 py-3 text-[13px] text-muted sm:px-5">A repair counts as a repeat when the same property had another job in that category in the 12 months before it. General repairs are left out.</p>
      </Panel>
    </div>
  );
}
