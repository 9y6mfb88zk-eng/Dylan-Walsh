"use client";

import { Download } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { BarList, ChartPanel } from "@/components/charts/charts";
import { Button } from "@/components/ui/button";
import { FilterSelect, Segmented } from "@/components/ui/form";
import { PageHeader, Panel, PanelHeader, Stat, StatStrip } from "@/components/ui/panel";
import { Tabs } from "@/components/ui/tabs";
import { useWorkspace } from "@/lib/workspace";
import { toCsv } from "@/lib/csv";
import { isoDate, money, plural } from "@/lib/format";
import { committed, contractorOf, daysOverdue, fullAddress, groupSpend, invoiceState, lastMonths, owed, propertyOf, spendIn, sum, totalOwed, type Range } from "@/lib/selectors";
import type { Workspace, Invoice } from "@/lib/types";
import { Change } from "./change";
import { Compare } from "./compare";
import { compareInvoices, RANGE_LABEL, trend } from "./finance-data";
import { Invoices } from "./invoices";
import { RepeatRepairs } from "./repeat-repairs";
import { SummaryPanel } from "./summary-panel";

const SPEND = { key: "spend", label: "Spend", color: "var(--color-series-1)" };
const BEFORE = { key: "before", label: "Same month a year earlier", color: "var(--color-series-2)" };
export const axisMoney = (n: number) => `£${n.toLocaleString("en-GB")}`;

const TABS = [
  { value: "trends", label: "Trends" },
  { value: "compare", label: "Compare" },
  { value: "repeat", label: "Repeat repairs" },
  { value: "invoices", label: "Invoices" },
] as const;
type Tab = (typeof TABS)[number]["value"];

export function FinanceView() {
  const s = useWorkspace();
  const router = useRouter();
  const wanted = useSearchParams().get("tab");
  const tab: Tab = TABS.find((t) => t.value === wanted)?.value ?? "trends";
  const [range, setRange] = useState<Range>("12m");
  const [propertyId, setPropertyId] = useState("");

  // Comparisons always cover every property.
  const scope = tab === "compare" ? "" : propertyId;
  const scoped = s.invoices.filter((i) => !scope || i.propertyId === scope);
  const { now: inPeriod, before } = compareInvoices(s, scoped, range);
  const unpaid = scoped.filter((i) => !i.paidAt);
  const overdue = unpaid.filter((i) => daysOverdue(i, s.now));
  const agreed = committed(s).filter((x) => !scope || x.item.propertyId === scope);
  const [previous, current] = lastMonths(2, s.now);

  return (
    <>
      <PageHeader
        title="Finance"
        description="Maintenance costs, from invoices recorded against your cases."
        actions={
          <Button onClick={() => exportCsv(s, inPeriod)} disabled={!inPeriod.length}>
            <Download className="size-4" aria-hidden />
            Export CSV
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          label="Period"
          value={range}
          onChange={setRange}
          options={[
            { value: "6m", label: "6 months" },
            { value: "12m", label: "12 months" },
            { value: "tax", label: "Tax year" },
            { value: "all", label: "All" },
          ]}
        />
        {tab === "compare" ? null : (
          <FilterSelect label="Property" all="All properties" value={propertyId} options={s.properties.map((p) => ({ value: p.id, label: fullAddress(p) }))} onChange={setPropertyId} className="grow sm:grow-0" />
        )}
      </div>

      <StatStrip className="grid-cols-2 lg:grid-cols-4">
        <Stat label={`Spend, ${RANGE_LABEL[range]}`} value={money(sum(inPeriod))} detail={before ? <Change now={sum(inPeriod)} before={sum(before)} /> : plural(inPeriod.length, "invoice")} />
        <Stat label="Spend this month" value={money(spendIn(scoped, current.key))} detail={`${money(spendIn(scoped, previous.key))} last month`} />
        <Stat
          label="Unpaid invoices"
          value={money(totalOwed(unpaid))}
          detail={
            <>
              {plural(unpaid.length, "invoice")}
              {overdue.length ? <span className="font-medium text-danger">, {overdue.length} overdue</span> : null}
            </>
          }
        />
        <Stat label="Agreed, not invoiced" value={money(agreed.reduce((t, a) => t + a.quote.amount, 0))} detail={plural(agreed.length, "approved quotation")} />
      </StatStrip>

      <Tabs className="mt-4" label="Finance sections" value={tab} options={[...TABS]} onChange={(t) => router.replace(`/app/finance${t === "trends" ? "" : `?tab=${t}`}`, { scroll: false })}>
        {tab === "trends" ? <Trends invoices={scoped} inPeriod={inPeriod} range={range} /> : null}
        {tab === "compare" ? <Compare range={range} /> : null}
        {tab === "repeat" ? <RepeatRepairs range={range} propertyId={propertyId} /> : null}
        {tab === "invoices" ? <Invoices range={range} propertyId={propertyId} /> : null}
      </Tabs>
    </>
  );
}

function Trends({ invoices, inPeriod, range }: { invoices: Invoice[]; inPeriod: Invoice[]; range: Range }) {
  const s = useWorkspace();
  const byProperty = groupSpend(inPeriod, (i) => i.propertyId);
  const byCategory = groupSpend(inPeriod, (i) => i.category);
  const byContractor = groupSpend(inPeriod, (i) => i.contractorId ?? "");
  return (
    <div className="space-y-5">
      <ChartPanel
        title={range === "all" ? "Maintenance spend by quarter" : "Monthly maintenance spend"}
        description={`${money(sum(inPeriod))} in ${RANGE_LABEL[range]}`}
        data={trend(s, invoices, range)}
        series={range === "all" ? [SPEND] : [SPEND, BEFORE]}
        format={money}
        axisFormat={axisMoney}
        axisName={range === "all" ? "Quarter" : "Month"}
        height={260}
        label={range === "all" ? "Column chart of maintenance spend by quarter" : "Column chart of maintenance spend by month, beside the same month a year earlier"}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Cost by property" />
          <div className="px-4 pb-5 sm:px-5">
            {byProperty.length ? (
              <BarList
                format={money}
                items={byProperty.map((g) => {
                  const p = propertyOf(s, g.key);
                  return { key: g.key, label: p?.address ?? "Unknown property", detail: plural(g.count, "invoice"), value: g.amount, href: p ? `/app/properties/${p.id}?tab=costs` : undefined };
                })}
              />
            ) : (
              <p className="text-sm text-muted">No costs in this period.</p>
            )}
          </div>
        </Panel>
        <Panel>
          <PanelHeader title="Cost by category" />
          <div className="px-4 pb-5 sm:px-5">
            {byCategory.length ? (
              <BarList format={money} items={byCategory.map((g) => ({ key: g.key, label: g.key, detail: plural(g.count, "invoice"), value: g.amount }))} />
            ) : (
              <p className="text-sm text-muted">No costs in this period.</p>
            )}
          </div>
        </Panel>
      </div>
      <Panel>
        <PanelHeader title="Cost by contractor" />
        <div className="px-4 pb-5 sm:px-5">
          {byContractor.length ? (
            <BarList
              format={money}
              items={byContractor.map((g) => {
                const k = contractorOf(s, g.key);
                return { key: g.key, label: k?.company ?? "Not recorded", detail: plural(g.count, "invoice"), value: g.amount, href: k && !k.archived ? `/app/contractors?open=${k.id}` : undefined };
              })}
            />
          ) : (
            <p className="text-sm text-muted">No costs in this period.</p>
          )}
        </div>
      </Panel>
      <SummaryPanel invoices={invoices} />
      <p className="text-[13px] text-muted">These figures help you keep track of repairs. They are not a full set of accounts or tax advice.</p>
    </div>
  );
}

function exportCsv(s: Workspace, invoices: Invoice[]) {
  const rows = [
    ["Invoice", "Status", "Received", "Due", "Approved", "Paid", "Property", "Category", "Description", "Contractor", "Total (GBP)", "VAT included (GBP)", "Paid (GBP)", "Left to pay (GBP)"],
    ...invoices.map((i) => [
      i.number, invoiceState(i, s.now), isoDate(i.receivedAt), isoDate(i.dueAt), i.approvedAt ? isoDate(i.approvedAt) : "", i.paidAt ? isoDate(i.paidAt) : "", fullAddress(propertyOf(s, i.propertyId)), i.category, i.description,
      contractorOf(s, i.contractorId)?.company ?? "", i.amount.toFixed(2), i.vat.toFixed(2), i.paidAmount.toFixed(2), owed(i).toFixed(2),
    ]),
  ];
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `propertyos-maintenance-costs-${isoDate(s.now)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
