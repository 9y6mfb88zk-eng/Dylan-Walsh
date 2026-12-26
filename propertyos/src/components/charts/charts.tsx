"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/form";
import { Table, Tbody, Td, Th } from "@/components/ui/table";
import { BarChart3, Table2 } from "lucide-react";

export interface Series {
  key: string;
  label: string;
  color: string;
}

export interface Row {
  label: string;
  /** Longer name for the tooltip and table. */
  full: string;
  [series: string]: string | number;
}

const AXIS = { fontSize: 12, fill: "var(--color-muted)" };

function Tip({ active, payload, series, format }: { active?: boolean; payload?: readonly { payload?: Row }[]; series: Series[]; format: (n: number) => string }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-2 text-[13px] shadow-pop">
      <p className="font-medium text-ink">{row.full}</p>
      {series.map((s) => (
        <p key={s.key} className="mt-1 flex items-center gap-2 text-body">
          <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
          {s.label}
          <span className="ml-auto pl-4 font-medium text-ink tabular-nums">{format(Number(row[s.key]))}</span>
        </p>
      ))}
    </div>
  );
}

export function ColumnChart({
  data,
  series,
  format,
  axisFormat = format,
  height = 240,
  label,
}: {
  data: Row[];
  series: Series[];
  format: (n: number) => string;
  axisFormat?: (n: number) => string;
  height?: number;
  label: string;
}) {
  return (
    <div role="img" aria-label={label} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }}>
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%" accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--color-line-strong)" }} tick={AXIS} dy={4} interval="preserveStartEnd" minTickGap={6} />
          <YAxis tickLine={false} axisLine={false} tick={AXIS} tickFormatter={axisFormat} width={52} allowDecimals={false} tickCount={5} />
          <Tooltip
            cursor={{ fill: "var(--color-sunken)", opacity: 0.7 }}
            isAnimationActive={false}
            content={(p) => <Tip active={p.active} payload={p.payload as unknown as { payload?: Row }[]} series={series} format={format} />}
          />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Chart card with a legend and a table alternative, so values never depend on hovering. */
export function ChartPanel({
  title,
  description,
  data,
  series,
  format,
  axisFormat,
  height,
  label,
  controls,
  className,
  axisName = "Month",
}: {
  title: string;
  description?: ReactNode;
  data: Row[];
  series: Series[];
  format: (n: number) => string;
  axisFormat?: (n: number) => string;
  height?: number;
  label: string;
  controls?: ReactNode;
  className?: string;
  axisName?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <Panel className={className}>
      <PanelHeader
        title={title}
        description={description}
        action={
          <div className="flex items-center gap-2">
            {controls}
            <Segmented
              label={`${title} view`}
              value={view}
              onChange={setView}
              options={[
                { value: "chart", label: <BarChart3 className="size-4" />, title: "Show as chart" },
                { value: "table", label: <Table2 className="size-4" />, title: "Show as table" },
              ]}
            />
          </div>
        }
      />
      {view === "chart" ? (
        <div className="px-3 pb-4 sm:px-4">
          {series.length > 1 ? (
            <ul className="flex gap-4 px-1 pb-2 sm:px-2">
              {series.map((s) => (
                <li key={s.key} className="flex items-center gap-1.5 text-[13px] text-body">
                  <span className="size-2.5 rounded-[2px]" style={{ background: s.color }} />
                  {s.label}
                </li>
              ))}
            </ul>
          ) : null}
          <ColumnChart data={data} series={series} format={format} axisFormat={axisFormat} height={height} label={label} />
        </div>
      ) : (
        <Table label={title}>
          <thead>
            <tr>
              <Th>{axisName}</Th>
              {series.map((s) => (
                <Th key={s.key} className="text-right">
                  {s.label}
                </Th>
              ))}
            </tr>
          </thead>
          <Tbody>
            {data.map((r) => (
              <tr key={r.full}>
                <Td className="py-2!">{r.full}</Td>
                {series.map((s) => (
                  <Td key={s.key} className="py-2! text-right tabular-nums">
                    {format(Number(r[s.key]))}
                  </Td>
                ))}
              </tr>
            ))}
          </Tbody>
        </Table>
      )}
    </Panel>
  );
}

/** Ranked horizontal bars with the value printed beside each one. */
export function BarList({
  items,
  format,
  className,
}: {
  items: { key: string; label: string; value: number; detail?: string; href?: string }[];
  format: (n: number) => string;
  className?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className={clsx("space-y-3.5", className)}>
      {items.map((i) => (
        <li key={i.key}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink">
              {i.href ? (
                <Link href={i.href} className="hover:text-accent hover:underline">
                  {i.label}
                </Link>
              ) : (
                i.label
              )}
              {i.detail ? <span className="ml-2 text-[13px] text-muted">{i.detail}</span> : null}
            </span>
            <span className="font-medium text-ink tabular-nums">{format(i.value)}</span>
          </div>
          <div className="h-2 rounded-r-[4px] bg-sunken">
            <div className="h-full rounded-r-[4px] bg-series-1" style={{ width: `${(i.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
