"use client";

import { Download, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BarList, ChartPanel } from "@/components/charts/charts";
import { Button } from "@/components/ui/button";
import { FilterSelect, Segmented } from "@/components/ui/form";
import { EmptyState, PageHeader, Panel, PanelHeader, Stat, StatStrip } from "@/components/ui/panel";
import { Badge, StatusLabel } from "@/components/ui/status";
import { Table, Tbody, Td, Th } from "@/components/ui/table";
import { useActions, useDemo } from "@/lib/demo-context";
import { daysBetween, formatDate, formatShort, isoDate, money, monthKey, plural } from "@/lib/format";
import { contractorOf, fullAddress, groupSpend, inRange, isOpen, lastMonths, monthsForRange, propertyOf, spendIn, sum, taxYearStart, type Range } from "@/lib/selectors";
import type { DemoState, Invoice } from "@/lib/types";

const SPEND = [{ key: "spend", label: "Spend", color: "var(--color-series-1)" }];
const axisMoney = (n: number) => `£${n.toLocaleString("en-GB")}`;

export function FinanceView() {
  const s = useDemo();
  const [range, setRange] = useState<Range>("12m");
  const [propertyId, setPropertyId] = useState("");

  const scoped = s.invoices.filter((i) => !propertyId || i.propertyId === propertyId);
  const inPeriod = scoped.filter((i) => inRange(i.issuedAt, range, s.now));
  const outstanding = scoped.filter((i) => !i.paidAt);
  const overdue = outstanding.filter((i) => daysBetween(s.now, i.dueAt) < 0);
  const approved = s.cases
    .filter((c) => isOpen(c) && (!propertyId || c.propertyId === propertyId))
    .flatMap((c) => c.quotes.filter((q) => q.status === "Approved").map((q) => ({ item: c, quote: q })));

  const [previous, current] = lastMonths(2, s.now);
  const thisMonth = spendIn(scoped, current.key);
  const lastMonth = spendIn(scoped, previous.key);
  const taxYear = taxYearStart(s.now);
  const taxYearTotal = sum(scoped.filter((i) => isoDate(i.issuedAt) >= taxYear));

  const byProperty = groupSpend(inPeriod, (i) => i.propertyId);
  const byCategory = groupSpend(inPeriod, (i) => i.category);
  const months = monthsForRange(range, s.now).map((m) => ({ label: m.label, full: m.full, spend: sum(inPeriod.filter((i) => monthKey(i.issuedAt) === m.key)) }));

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
          ]}
        />
        <FilterSelect label="Property" all="All properties" value={propertyId} options={s.properties.map((p) => ({ value: p.id, label: fullAddress(p) }))} onChange={setPropertyId} />
      </div>

      <StatStrip className="grid-cols-2 lg:grid-cols-4">
        <Stat label="Spend this month" value={money(thisMonth)} detail={`${money(lastMonth)} last month`} />
        <Stat label="Tax year to date" value={money(taxYearTotal)} detail={`Since ${formatDate(`${taxYear}T12:00:00Z`)}`} />
        <Stat
          label="Outstanding invoices"
          value={money(sum(outstanding))}
          detail={
            <>
              {plural(outstanding.length, "invoice")}
              {overdue.length ? <span className="font-medium text-danger">, {overdue.length} overdue</span> : null}
            </>
          }
        />
        <Stat label="Approved quotations" value={money(approved.reduce((t, a) => t + a.quote.amount, 0))} detail={`${plural(approved.length, "job")} not yet invoiced`} />
      </StatStrip>

      <ChartPanel
        className="mt-5"
        title="Monthly maintenance spend"
        description={`${money(sum(inPeriod))} in this period`}
        data={months}
        series={SPEND}
        format={money}
        axisFormat={axisMoney}
        height={260}
        label="Column chart of maintenance spend by month"
      />

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Cost by property" />
          <div className="px-4 pb-5 sm:px-5">
            {byProperty.length ? (
              <BarList
                format={money}
                items={byProperty.map((g) => {
                  const p = propertyOf(s, g.key);
                  return { key: g.key, label: p?.address ?? "Unknown property", detail: plural(g.count, "invoice"), value: g.amount, href: p ? `/app/properties/${p.id}` : undefined };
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

      <Invoices outstanding={outstanding} paid={inPeriod.filter((i) => i.paidAt)} />

      <Panel className="mt-5 overflow-hidden">
        <PanelHeader title="Approved quotations" description="Agreed costs for work that has not been invoiced." />
        {approved.length ? (
          <Table label="Approved quotations">
            <thead>
              <tr>
                <Th>Job</Th>
                <Th className="hidden md:table-cell">Contractor</Th>
                <Th className="hidden sm:table-cell">Case status</Th>
                <Th className="text-right">Amount</Th>
              </tr>
            </thead>
            <Tbody>
              {approved.map(({ item, quote }) => (
                <tr key={quote.id}>
                  <Td>
                    <Link href={`/app/maintenance/${item.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                      {item.title}
                    </Link>
                    <span className="block text-[13px] text-muted">{propertyOf(s, item.propertyId)?.address}</span>
                  </Td>
                  <Td className="hidden md:table-cell">{contractorOf(s, quote.contractorId)?.company}</Td>
                  <Td className="hidden sm:table-cell">
                    <StatusLabel status={item.status} />
                  </Td>
                  <Td className="text-right font-medium text-ink tabular-nums">{money(quote.amount)}</Td>
                </tr>
              ))}
            </Tbody>
          </Table>
        ) : (
          <p className="px-4 pb-5 text-sm text-muted sm:px-5">No approved quotations are waiting for an invoice.</p>
        )}
      </Panel>
    </>
  );
}

function Invoices({ outstanding, paid }: { outstanding: Invoice[]; paid: Invoice[] }) {
  const s = useDemo();
  const actions = useActions();
  const [tab, setTab] = useState<"outstanding" | "paid">("outstanding");
  const [all, setAll] = useState(false);
  const list = tab === "outstanding" ? [...outstanding].sort((a, b) => a.dueAt.localeCompare(b.dueAt)) : [...paid].sort((a, b) => b.paidAt!.localeCompare(a.paidAt!));
  const rows = all ? list : list.slice(0, 8);
  return (
    <Panel className="mt-5 overflow-hidden">
      <PanelHeader
        title="Invoices"
        action={
          <Segmented
            label="Invoice status"
            value={tab}
            onChange={(v) => {
              setTab(v);
              setAll(false);
            }}
            options={[
              { value: "outstanding", label: `Outstanding ${outstanding.length}` },
              { value: "paid", label: `Paid ${paid.length}` },
            ]}
          />
        }
      />
      {rows.length ? (
        <Table label={`${tab} invoices`}>
          <thead>
            <tr>
              <Th>Invoice</Th>
              <Th className="hidden lg:table-cell">Contractor</Th>
              <Th className="hidden xl:table-cell">Category</Th>
              <Th className="hidden sm:table-cell">{tab === "paid" ? "Paid" : "Due"}</Th>
              <Th className="text-right">Amount</Th>
              {tab === "outstanding" ? (
                <Th>
                  <span className="sr-only">Action</span>
                </Th>
              ) : null}
            </tr>
          </thead>
          <Tbody>
            {rows.map((i) => {
              const late = -daysBetween(s.now, i.dueAt);
              const due = late > 0 ? <Badge tone="danger">{plural(late, "day")} overdue</Badge> : <>Due {formatShort(i.dueAt)}</>;
              return (
                <tr key={i.id}>
                  <Td>
                    <Link href={`/app/maintenance/${i.caseId}`} className="font-medium text-ink hover:text-accent hover:underline">
                      {i.description}
                    </Link>
                    <span className="block text-[13px] text-muted">
                      <span className="tabular-nums">{i.id}</span>, {propertyOf(s, i.propertyId)?.address}
                    </span>
                    <span className="mt-1 block text-[13px] sm:hidden">{tab === "paid" ? `Paid ${formatShort(i.paidAt!)}` : due}</span>
                  </Td>
                  <Td className="hidden lg:table-cell">{contractorOf(s, i.contractorId)?.company ?? "Not recorded"}</Td>
                  <Td className="hidden xl:table-cell">{i.category}</Td>
                  <Td className="hidden whitespace-nowrap sm:table-cell">{tab === "paid" ? formatDate(i.paidAt!) : due}</Td>
                  <Td className="text-right font-medium text-ink tabular-nums">{money(i.amount)}</Td>
                  {tab === "outstanding" ? (
                    <Td className="w-28 text-right">
                      <Button size="sm" onClick={() => actions.payInvoice(i.id)} aria-label={`Mark ${i.id} as paid`}>
                        Mark paid
                      </Button>
                    </Td>
                  ) : null}
                </tr>
              );
            })}
          </Tbody>
        </Table>
      ) : (
        <EmptyState icon={ReceiptText} title={tab === "outstanding" ? "Nothing outstanding" : "No paid invoices"} body={tab === "outstanding" ? "Every invoice has been marked as paid." : "Invoices you mark as paid in this period appear here."} />
      )}
      {list.length > 8 ? (
        <div className="border-t border-line px-4 py-2 sm:px-5">
          <Button size="sm" variant="ghost" className="-ml-3" onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `Show all ${list.length}`}
          </Button>
        </div>
      ) : null}
    </Panel>
  );
}

function exportCsv(s: DemoState, invoices: Invoice[]) {
  // Leading apostrophe stops spreadsheet apps running text that starts like a formula.
  const cell = (v: string | number) => {
    const text = typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : String(v);
    return `"${text.replaceAll('"', '""')}"`;
  };
  const rows = [
    ["Invoice", "Issued", "Due", "Paid", "Property", "Category", "Description", "Contractor", "Amount (GBP)"],
    ...invoices.map((i) => [
      i.id, isoDate(i.issuedAt), isoDate(i.dueAt), i.paidAt ? isoDate(i.paidAt) : "", fullAddress(propertyOf(s, i.propertyId)), i.category, i.description,
      contractorOf(s, i.contractorId)?.company ?? "", i.amount.toFixed(2),
    ]),
  ];
  const url = URL.createObjectURL(new Blob([`\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `propertyos-maintenance-costs-${isoDate(s.now)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
