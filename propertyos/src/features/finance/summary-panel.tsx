"use client";

import { useState } from "react";
import { Segmented } from "@/components/ui/form";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Table, Tbody, Td, Th } from "@/components/ui/table";
import { useWorkspace } from "@/lib/workspace";
import { money, monthKey } from "@/lib/format";
import { allMonths, sum } from "@/lib/selectors";
import type { Invoice } from "@/lib/types";
import { annual } from "./finance-data";

const round = (n: number) => money(Math.round(n));

/** Month-by-month and tax-year totals for whichever invoices are passed in. */
export function SummaryPanel({ invoices, className }: { invoices: Invoice[]; className?: string }) {
  const s = useWorkspace();
  const [view, setView] = useState<"monthly" | "annual">("annual");
  const years = annual(s, invoices);
  const months = allMonths(s)
    .slice(-12)
    .reverse()
    .map((m) => {
      const list = invoices.filter((i) => monthKey(i.receivedAt) === m.key);
      return { ...m, count: list.length, spend: sum(list), paid: sum(invoices.filter((i) => i.paidAt && monthKey(i.paidAt) === m.key)) };
    });
  return (
    <Panel className={`overflow-hidden ${className ?? ""}`}>
      <PanelHeader
        title={view === "annual" ? "Annual summary" : "Monthly summary"}
        description={view === "annual" ? "UK tax years, 6 April to 5 April" : "Last 12 months"}
        action={
          <Segmented
            label="Summary"
            value={view}
            onChange={setView}
            options={[
              { value: "annual", label: "Annual" },
              { value: "monthly", label: "Monthly" },
            ]}
          />
        }
      />
      {view === "annual" ? (
        <Table label="Annual summary">
          <thead>
            <tr>
              <Th>Tax year</Th>
              <Th className="text-right">Invoices</Th>
              <Th className="hidden text-right sm:table-cell">Average invoice</Th>
              <Th className="text-right">Spend</Th>
            </tr>
          </thead>
          <Tbody>
            {years.map((y) => (
              <tr key={y.label}>
                <Td>
                  <span className="font-medium text-ink">{y.label}</span>
                  {y.partial ? <span className="block text-[13px] text-muted">{y.partial}</span> : null}
                </Td>
                <Td className="text-right tabular-nums">{y.count}</Td>
                <Td className="hidden text-right tabular-nums sm:table-cell">{round(y.average)}</Td>
                <Td className="text-right font-medium text-ink tabular-nums">{money(y.spend)}</Td>
              </tr>
            ))}
            <tr className="bg-canvas">
              <Td className="font-semibold text-ink">All records</Td>
              <Td className="text-right font-semibold text-ink tabular-nums">{invoices.length}</Td>
              <Td className="hidden text-right font-semibold text-ink tabular-nums sm:table-cell">{round(invoices.length ? sum(invoices) / invoices.length : 0)}</Td>
              <Td className="text-right font-semibold text-ink tabular-nums">{money(sum(invoices))}</Td>
            </tr>
          </Tbody>
        </Table>
      ) : (
        <Table label="Monthly summary">
          <thead>
            <tr>
              <Th>Month</Th>
              <Th className="text-right">Invoices</Th>
              <Th className="text-right">Paid out</Th>
              <Th className="text-right">Spend</Th>
            </tr>
          </thead>
          <Tbody>
            {months.map((m) => (
              <tr key={m.key}>
                <Td className="py-2!">{m.full}</Td>
                <Td className="py-2! text-right tabular-nums">{m.count}</Td>
                <Td className="py-2! text-right tabular-nums">{money(m.paid)}</Td>
                <Td className="py-2! text-right font-medium text-ink tabular-nums">{money(m.spend)}</Td>
              </tr>
            ))}
            <tr className="bg-canvas">
              <Td className="font-semibold text-ink">12 months</Td>
              <Td className="text-right font-semibold text-ink tabular-nums">{months.reduce((t, m) => t + m.count, 0)}</Td>
              <Td className="text-right font-semibold text-ink tabular-nums">{money(months.reduce((t, m) => t + m.paid, 0))}</Td>
              <Td className="text-right font-semibold text-ink tabular-nums">{money(months.reduce((t, m) => t + m.spend, 0))}</Td>
            </tr>
          </Tbody>
        </Table>
      )}
      <p className="border-t border-line px-4 py-3 text-[13px] text-muted sm:px-5">Spend is counted when an invoice arrives{view === "monthly" ? ". Paid out is counted when it is marked as paid" : ""}.</p>
    </Panel>
  );
}
