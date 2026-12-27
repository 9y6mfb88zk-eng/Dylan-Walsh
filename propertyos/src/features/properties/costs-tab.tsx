"use client";

import Link from "next/link";
import { useState } from "react";
import { BarList, ChartPanel } from "@/components/charts/charts";
import { Segmented } from "@/components/ui/form";
import { Panel, PanelHeader, Stat, StatStrip } from "@/components/ui/panel";
import { Badge } from "@/components/ui/status";
import { compareInvoices, trend } from "@/features/finance/finance-data";
import { Change } from "@/features/finance/change";
import { SummaryPanel } from "@/features/finance/summary-panel";
import { useWorkspace } from "@/lib/workspace";
import { formatDate, formatMonthYear, isoDate, money } from "@/lib/format";
import { committed, contractorOf, daysOverdue, groupSpend, invoiceStage, sum } from "@/lib/selectors";
import type { Property } from "@/lib/types";

const SERIES = [
  { key: "spend", label: "Spend", color: "var(--color-series-1)" },
  { key: "before", label: "Same month a year earlier", color: "var(--color-series-2)" },
];

export function CostsTab({ p }: { p: Property }) {
  const s = useWorkspace();
  const [span, setSpan] = useState<"life" | "year">("life");
  const [by, setBy] = useState<"category" | "contractor">("category");
  const invoices = s.invoices.filter((i) => i.propertyId === p.id);
  const { now: year, before, window } = compareInvoices(s, invoices, "12m");
  const full = window && isoDate(p.managedSince) <= window.from;
  const agreed = committed(s).filter((x) => x.item.propertyId === p.id);
  const unpaid = invoices.filter((i) => !i.paidAt).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const groups = groupSpend(span === "life" ? invoices : year, (i) => (by === "category" ? i.category : (i.contractorId ?? "")));

  return (
    <div className="space-y-5">
      <StatStrip className="grid-cols-2 lg:grid-cols-4">
        <Stat label="Lifetime maintenance" value={money(sum(invoices))} detail={`Since ${formatMonthYear(p.managedSince)}`} />
        <Stat label="Last 12 months" value={money(sum(year))} detail={<Change now={sum(year)} before={full && before ? sum(before) : undefined} />} />
        <Stat label="Share of a year's rent" value={p.tenancy === "Vacant" ? "Vacant" : `${((sum(year) / (p.rent * 12)) * 100).toFixed(1)}%`} detail={`At ${money(p.rent)} a month`} />
        <Stat label="Agreed, not invoiced" value={money(agreed.reduce((t, a) => t + a.quote.amount, 0))} detail="From approved quotations" />
      </StatStrip>
      <ChartPanel title="Monthly spend" description="Last 12 months" data={trend(s, invoices, "12m")} series={SERIES} format={money} axisFormat={(n) => `£${n.toLocaleString("en-GB")}`} height={220} label={`Column chart of monthly maintenance spend at ${p.address}`} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Where it went" />
          <div className="px-4 pb-5 sm:px-5">
            <div className="mb-4 flex flex-wrap gap-2">
              <Segmented label="Group by" value={by} onChange={setBy} options={[{ value: "category", label: "Category" }, { value: "contractor", label: "Contractor" }]} />
              <Segmented label="Period" value={span} onChange={setSpan} options={[{ value: "life", label: "Lifetime" }, { value: "year", label: "12 months" }]} />
            </div>
            {groups.length ? (
              <BarList format={money} items={groups.map((g) => ({ key: g.key, label: by === "category" ? g.key : (contractorOf(s, g.key)?.company ?? "Not recorded"), detail: `${g.count}`, value: g.amount }))} />
            ) : (
              <p className="text-sm text-muted">No costs recorded.</p>
            )}
          </div>
        </Panel>
        <div className="space-y-5">
          <Panel className="overflow-hidden">
            <PanelHeader title="Unpaid invoices" />
            {unpaid.length ? (
              <ul className="divide-y divide-line border-t border-line">
                {unpaid.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                    <span className="min-w-0">
                      <Link href={`/app/maintenance/${i.caseId}`} className="font-medium text-ink hover:text-accent hover:underline">
                        {i.description}
                      </Link>
                      <span className="block text-[13px] text-muted">Due {formatDate(i.dueAt)}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-medium text-ink tabular-nums">{money(i.amount)}</span>
                      <Badge tone={daysOverdue(i, s.now) ? "danger" : invoiceStage(i) === "To approve" ? "warn" : "accent"}>{daysOverdue(i, s.now) ? "Overdue" : invoiceStage(i)}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 pb-5 text-sm text-muted sm:px-5">Every invoice for this property is paid.</p>
            )}
          </Panel>
          <SummaryPanel invoices={invoices} />
        </div>
      </div>
    </div>
  );
}
