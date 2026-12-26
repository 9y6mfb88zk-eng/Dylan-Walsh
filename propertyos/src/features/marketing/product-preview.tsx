"use client";

import clsx from "clsx";
import { CalendarDays, Search } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { NAV } from "@/components/shell/nav";
import { Badge, PriorityIcon, StatusLabel } from "@/components/ui/status";
import { useDemo } from "@/lib/demo-context";
import { formatWeekday, formatDay, money, relativeDay } from "@/lib/format";
import { insights } from "@/lib/intelligence";
import { byNewest, contractorOf, lastMonths, openCases, propertyOf, spendIn, upcomingVisits } from "@/lib/selectors";
import { LANDLORD } from "@/lib/types";

/** A condensed dashboard drawn from the same demo data as the app. The whole window links to the real one. */
export function ProductPreview() {
  const s = useDemo();
  const open = openCases(s);
  const months = lastMonths(6, s.now).map((m) => ({ ...m, spend: spendIn(s.invoices, m.key) }));
  const max = Math.max(...months.map((m) => m.spend), 1);
  const visits = upcomingVisits(s).slice(0, 3);
  const top = insights(s)[0];

  return (
    <div className="relative overflow-hidden rounded-xl bg-canvas text-left shadow-window ring-1 ring-navy-700">
      <Link href="/app" className="absolute inset-0 z-10 rounded-xl focus-visible:-outline-offset-4" aria-label="Open the PropertyOS demo dashboard" />
      <div aria-hidden className="flex">
        <div className="hidden w-48 shrink-0 flex-col bg-navy-900 px-3 py-4 md:flex">
          <div className="origin-left scale-85 px-2">
            <Logo light />
          </div>
          <ul className="mt-5 space-y-0.5">
            {NAV.map(({ label, icon: Icon }, i) => (
              <li key={label} className={clsx("flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium", i === 0 ? "bg-navy-700 text-white" : "text-navy-200")}>
                <Icon className="size-4 text-navy-300" strokeWidth={1.75} />
                {label}
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex h-12 items-center justify-between gap-4 border-b border-line bg-surface px-4">
            <span className="flex h-8 w-56 items-center gap-2 rounded-md border border-line bg-canvas px-2.5 text-[13px] text-muted">
              <Search className="size-3.5" />
              Search
            </span>
            <Avatar name={LANDLORD.name} className="size-7! bg-navy-800! text-white!" />
          </div>
          <div className="p-4 lg:p-5">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4 [&>*]:bg-surface [&>*]:px-4 [&>*]:py-3">
              {[
                ["Properties", s.properties.length],
                ["Active cases", open.length],
                ["Urgent cases", open.filter((c) => c.priority === "Urgent").length],
                ["Spend this month", money(months[5].spend)],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-muted">{label}</p>
                  <p className="mt-0.5 text-xl font-semibold text-ink">{value}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_270px]">
              <div className="overflow-hidden rounded-lg border border-line bg-surface">
                <p className="border-b border-line px-4 py-2.5 text-[13px] font-semibold text-ink">Recent maintenance requests</p>
                <ul className="divide-y divide-line">
                  {[...open].sort(byNewest).slice(0, 6).map((c, i) => (
                    <li key={c.id} className={clsx("grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-4 py-2.5 sm:grid-cols-[auto_minmax(0,1fr)_150px_80px]", i > 3 && "hidden sm:grid")}>
                      <PriorityIcon priority={c.priority} />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-medium text-ink">{c.title}</span>
                        <span className="block truncate text-xs text-muted">{propertyOf(s, c.propertyId)?.address}</span>
                      </span>
                      <StatusLabel status={c.status} className="hidden! text-[13px] sm:inline-flex!" />
                      <span className="hidden text-right text-xs text-muted sm:block">{relativeDay(c.reportedAt, s.now)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="hidden flex-col gap-4 lg:flex">
                {top ? (
                  <div className="rounded-lg border border-line bg-surface px-4 py-3">
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                      AI insight <Badge>Simulated</Badge>
                    </p>
                    <p className="mt-1.5 text-[13px] font-medium text-ink">{top.title}</p>
                    <p className="mt-0.5 text-xs leading-snug text-muted">{top.detail}</p>
                  </div>
                ) : null}
                <div className="flex-1 rounded-lg border border-line bg-surface px-4 py-3">
                  <p className="text-[13px] font-semibold text-ink">Upcoming visits</p>
                  <ul className="mt-2 space-y-2">
                    {visits.map(({ visit }) => (
                      <li key={visit.id} className="flex items-center gap-2.5 text-xs">
                        <CalendarDays className="size-3.5 shrink-0 text-accent" />
                        <span className="min-w-0 flex-1 truncate text-ink">{contractorOf(s, visit.contractorId)?.company}</span>
                        <span className="text-muted">
                          {formatWeekday(visit.date)} {formatDay(visit.date)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex h-16 items-end gap-2 border-b border-line-strong">
                    {months.map((m) => (
                      <span key={m.key} className="flex-1 rounded-t-[3px] bg-series-1" style={{ height: `${(m.spend / max) * 100}%` }} />
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-muted">Spend, last 6 months</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
