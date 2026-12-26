"use client";

import clsx from "clsx";
import { ArrowDown, ArrowUp } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { FilterSelect, Segmented } from "@/components/ui/form";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Table, Tbody, Td, Th } from "@/components/ui/table";
import { useWorkspace } from "@/lib/workspace";
import { isoDate, money, monthKey, plural } from "@/lib/format";
import { monthsForRange, sum, type Range } from "@/lib/selectors";
import { TRADES, type Invoice } from "@/lib/types";
import { Change } from "./change";
import { compareInvoices, RANGE_LABEL } from "./finance-data";

const round = (n: number) => money(Math.round(n));

function useSort<K extends string>(first: K) {
  const [sort, setSort] = useState<{ key: K; desc: boolean }>({ key: first, desc: true });
  const head = (key: K, label: string, className = "") => {
    const on = sort.key === key;
    const Icon = sort.desc ? ArrowDown : ArrowUp;
    return (
      <Th className={`text-right ${className}`} aria-sort={on ? (sort.desc ? "descending" : "ascending") : undefined}>
        <button type="button" onClick={() => setSort({ key, desc: on ? !sort.desc : true })} className={clsx("inline-flex flex-row-reverse items-center gap-1 rounded-sm hover:text-ink", on && "text-ink")}>
          {label}
          <Icon className={clsx("size-3", !on && "invisible")} aria-hidden />
        </button>
      </Th>
    );
  };
  const order = <T extends Record<K, number>>(rows: T[]) => rows.sort((a, b) => (sort.desc ? b[sort.key] - a[sort.key] : a[sort.key] - b[sort.key]));
  return { head, order };
}

const Bar = ({ value, max }: { value: number; max: number }) => (
  <span className="mt-1.5 block h-1.5 w-full max-w-56 rounded-r-[3px] bg-sunken">
    <span className="block h-full rounded-r-[3px] bg-series-1" style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
  </span>
);

/** Property and contractor comparisons. A property filter does not apply here, since the point is to compare. */
export function Compare({ range }: { range: Range }) {
  const [by, setBy] = useState<"properties" | "contractors">("properties");
  const toggle = (
    <Segmented
      label="Compare"
      value={by}
      onChange={setBy}
      options={[
        { value: "properties", label: "Properties" },
        { value: "contractors", label: "Contractors" },
      ]}
    />
  );
  return by === "properties" ? <Properties range={range} toggle={toggle} /> : <Contractors range={range} toggle={toggle} />;
}

function Properties({ range, toggle }: { range: Range; toggle: ReactNode }) {
  const s = useWorkspace();
  const { head, order } = useSort<"spend" | "jobs" | "average" | "share" | "change">("spend");
  const months = monthsForRange(range, s);
  const rows = order(
    s.properties.map((p) => {
      const { now, before, window } = compareInvoices(s, s.invoices.filter((i) => i.propertyId === p.id), range);
      const spend = sum(now);
      const jobs = new Set(now.map((i) => i.caseId)).size;
      // Only count rent for months this property has been on record.
      const held = months.filter((m) => m.key >= monthKey(p.managedSince)).length;
      const earlier = before && window && isoDate(p.managedSince) <= window.from ? sum(before) : undefined;
      return { p, spend, jobs, average: jobs ? spend / jobs : 0, share: p.tenancy === "Vacant" || !held ? -1 : (spend / (p.rent * held)) * 100, earlier, change: earlier === undefined ? 0 : spend - earlier };
    }),
  );
  const max = Math.max(...rows.map((r) => r.spend), 1);
  const total = rows.reduce((t, r) => t + r.spend, 0);
  return (
    <Panel className="overflow-hidden">
      <PanelHeader title="Property by property" description={`${money(total)} across ${plural(rows.length, "property", "properties")}, ${RANGE_LABEL[range]}`} action={toggle} />
      <Table label="Property comparison">
        <thead>
          <tr>
            <Th>Property</Th>
            {head("spend", "Spend")}
            {head("jobs", "Jobs", "hidden sm:table-cell")}
            {head("average", "Average job", "hidden md:table-cell")}
            {head("share", "Share of rent", "hidden md:table-cell")}
            {range === "all" ? null : head("change", "Against period before", "hidden lg:table-cell")}
          </tr>
        </thead>
        <Tbody>
          {rows.map((r) => (
            <tr key={r.p.id}>
              <Td className="w-full lg:w-auto">
                <Link href={`/app/properties/${r.p.id}?tab=costs`} className="font-medium text-ink hover:text-accent hover:underline">
                  {r.p.address}
                </Link>
                <Bar value={r.spend} max={max} />
                <span className="mt-1.5 block text-[13px] text-muted lg:hidden">
                  <span className="sm:hidden">{plural(r.jobs, "job")}{range === "all" ? "" : ". "}</span>
                  {range === "all" ? null : <Change now={r.spend} before={r.earlier} />}
                </span>
              </Td>
              <Td className="text-right font-medium text-ink tabular-nums">{money(r.spend)}</Td>
              <Td className="hidden text-right tabular-nums sm:table-cell">{r.jobs}</Td>
              <Td className="hidden text-right tabular-nums md:table-cell">{round(r.average)}</Td>
              <Td className="hidden text-right tabular-nums md:table-cell">{r.share < 0 ? <span className="text-muted">Vacant</span> : `${r.share.toFixed(1)}%`}</Td>
              {range === "all" ? null : (
                <Td className="hidden text-right lg:table-cell">
                  <Change now={r.spend} before={r.earlier} />
                </Td>
              )}
            </tr>
          ))}
        </Tbody>
      </Table>
      <p className="border-t border-line px-4 py-3 text-[13px] text-muted sm:px-5">Share of rent uses today&apos;s monthly rent. A property needs records for the whole earlier period to show a change.</p>
    </Panel>
  );
}

function Contractors({ range, toggle }: { range: Range; toggle: ReactNode }) {
  const s = useWorkspace();
  const [trade, setTrade] = useState("");
  const { head, order } = useSort<"spend" | "jobs" | "average" | "gap">("spend");
  const average = (list: Invoice[]) => (list.length ? sum(list) / list.length : 0);
  const { now } = compareInvoices(s, s.invoices, range);
  const all = s.contractors.map((c) => ({ c, list: now.filter((i) => i.contractorId === c.id) })).filter((r) => r.list.length);
  const rows = order(
    all
      .filter((r) => !trade || r.c.trade === trade)
      .map((r) => {
        const peers = all.filter((x) => x.c.trade === r.c.trade && x.c.id !== r.c.id).flatMap((x) => x.list);
        const own = average(r.list);
        return { ...r, spend: sum(r.list), jobs: r.list.length, average: own, peers: peers.length, gap: peers.length ? own - average(peers) : 0 };
      }),
  );
  const max = Math.max(...rows.map((r) => r.spend), 1);
  const compare = (r: (typeof rows)[number]) => (r.peers ? (Math.round(r.gap) ? `${round(Math.abs(r.gap))} ${r.gap > 0 ? "higher" : "lower"}` : "The same") : "Only one in this trade");
  return (
    <Panel className="overflow-hidden">
      <PanelHeader title="Contractor costs" description={`${money(rows.reduce((t, r) => t + r.spend, 0))} invoiced by ${plural(rows.length, "contractor")}, ${RANGE_LABEL[range]}`} action={toggle} />
      <div className="px-4 pb-3 sm:px-5">
        <FilterSelect label="Trade" all="Every trade" value={trade} options={TRADES.filter((t) => all.some((r) => r.c.trade === t))} onChange={setTrade} />
      </div>
      <Table label="Contractor comparison">
        <thead>
          <tr>
            <Th>Contractor</Th>
            {head("spend", "Invoiced")}
            {head("jobs", "Invoices", "hidden sm:table-cell")}
            {head("average", "Average invoice", "hidden sm:table-cell")}
            {head("gap", "Against same trade", "hidden md:table-cell")}
          </tr>
        </thead>
        <Tbody>
          {rows.map((r) => (
            <tr key={r.c.id}>
              <Td className="w-full lg:w-auto">
                <Link href={`/app/contractors?open=${r.c.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                  {r.c.company}
                </Link>
                <span className="block text-[13px] text-muted">{r.c.trade}</span>
                <Bar value={r.spend} max={max} />
                <span className="mt-1.5 block text-[13px] text-muted sm:hidden">
                  {plural(r.jobs, "invoice")}, {round(r.average)} on average
                </span>
                <span className="block text-[13px] text-muted md:hidden">{r.peers ? `Against same trade: ${compare(r).toLowerCase()}` : "Only one in this trade"}</span>
              </Td>
              <Td className="text-right font-medium text-ink tabular-nums">{money(r.spend)}</Td>
              <Td className="hidden text-right tabular-nums sm:table-cell">{r.jobs}</Td>
              <Td className="hidden text-right tabular-nums sm:table-cell">{round(r.average)}</Td>
              <Td className="hidden text-right whitespace-nowrap md:table-cell">{r.peers ? compare(r) : <span className="text-muted">Only one in this trade</span>}</Td>
            </tr>
          ))}
        </Tbody>
      </Table>
      {!rows.length ? <p className="px-4 pb-5 text-sm text-muted sm:px-5">No invoices in this period.</p> : null}
      <p className="border-t border-line px-4 py-3 text-[13px] text-muted sm:px-5">Averages depend on the size of each job, so a higher figure does not mean worse value.</p>
    </Panel>
  );
}
