"use client";

import { Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PropertyPicture } from "@/components/brand/property-picture";
import { ChartPanel } from "@/components/charts/charts";
import { NotificationRow } from "@/components/shell/topbar";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/form";
import { PageHeader, Panel, PanelHeader, PanelLink, Stat, StatStrip } from "@/components/ui/panel";
import { Badge, PriorityIcon, StatusLabel, TenancyBadge } from "@/components/ui/status";
import { CaseFormModal } from "@/features/maintenance/case-form";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";
import { formatDay, formatLong, formatMonth, money, monthKey, plural, relativeDay } from "@/lib/format";
import { insights } from "@/lib/intelligence";
import { byNewest, contractorOf, daysOverdue, isOpen, lastMonths, openCases, propertyOf, spendIn, totalOwed, upcomingVisits } from "@/lib/selectors";
import { pendingQuotes } from "@/lib/workflow";
import { GetStarted } from "./get-started";
import { WorkQueue } from "./work-queue";

const ACTIVITY = [
  { key: "reported", label: "Reported", color: "var(--color-series-1)" },
  { key: "completed", label: "Completed", color: "var(--color-series-2)" },
];

export function DashboardView() {
  const s = useWorkspace();
  const actions = useActions();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [span, setSpan] = useState<"6" | "12">("6");

  const canWork = useCan("work");
  const open = openCases(s);
  const urgent = open.filter((c) => c.priority === "Urgent");
  const months = lastMonths(12, s.now);
  const spend = months.map((m) => spendIn(s.invoices, m.key));
  const thisMonth = spend[11];
  const average = Math.round(spend.slice(5, 11).reduce((a, b) => a + b, 0) / 6);
  const let_ = s.properties.filter((p) => p.tenancy !== "Vacant").length;

  if (!s.properties.length) return <GetStarted />;

  const outstanding = s.invoices.filter((i) => !i.paidAt);
  const late = outstanding.filter((i) => daysOverdue(i, s.now)).length;
  const quotes = s.cases.flatMap(pendingQuotes);

  const activity = months.slice(span === "6" ? 6 : 0).map((m) => ({
    label: m.label,
    full: m.full,
    reported: s.cases.filter((c) => monthKey(c.reportedAt) === m.key).length,
    completed: s.cases.filter((c) => c.completedAt && monthKey(c.completedAt) === m.key).length,
  }));

  return (
    <>
      <PageHeader
        title={`Good to see you, ${s.me.name.split(" ")[0]}`}
        description={`${formatLong(s.now)}. ${urgent.length ? `${plural(urgent.length, "urgent case")} open.` : "No urgent cases right now."}`}
        actions={
          canWork && s.properties.length ? (
            <Button variant="primary" className="max-md:hidden!" onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />
              New case
            </Button>
          ) : null
        }
      />

      <div className="flex flex-col gap-5">
        <WorkQueue />
      <StatStrip className="grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Properties" value={s.properties.length} detail={`${let_} let, ${s.properties.length - let_} vacant`} href="/app/properties" />
        <Stat label="Active cases" value={open.length} detail={`${open.filter((c) => c.status === "New").length} not yet reviewed`} href="/app/maintenance" />
        <Stat
          label="Urgent cases"
          value={
            <span className="inline-flex items-center gap-2">
              {urgent.length}
              {urgent.length ? <PriorityIcon priority="Urgent" /> : null}
            </span>
          }
          detail={urgent.length ? "Open the urgent list" : "Nothing urgent"}
          href="/app/maintenance?priority=Urgent"
        />
        <Stat label="Quotations to decide" value={quotes.length} detail={quotes.length ? `${money(quotes.reduce((t, q) => t + q.amount, 0))} in total` : "None waiting"} href="/app/maintenance?status=Awaiting quotation" />
        <Stat label="Unpaid invoices" value={money(totalOwed(outstanding))} detail={late ? <span className="font-medium text-danger">{late} overdue</span> : plural(outstanding.length, "invoice")} href="/app/finance?tab=invoices" />
        <Stat label="Maintenance spend this month" value={money(thisMonth)} detail={`6-month average ${money(average)}`} href="/app/finance" />
      </StatStrip>
      </div>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <RecentCases />
          <ChartPanel
            title="Maintenance activity"
            description="Cases reported and completed each month"
            data={activity}
            series={ACTIVITY}
            format={String}
            height={220}
            label="Column chart of maintenance cases reported and completed each month"
            controls={
              <Segmented
                label="Period"
                value={span}
                onChange={setSpan}
                options={[
                  { value: "6", label: "6 months" },
                  { value: "12", label: "12 months" },
                ]}
              />
            }
          />
          <Portfolio />
        </div>
        <div className="grid min-w-0 gap-5 md:grid-cols-2 xl:grid-cols-1">
          <InsightsPanel />
          <Visits />
          <Panel className="overflow-hidden md:col-span-2 xl:col-span-1">
            <PanelHeader title="Recent notifications" />
            <div className="divide-y divide-line border-t border-line">
              {s.notifications.slice(0, 4).map((n) => (
                <NotificationRow
                  key={n.id}
                  n={n}
                  now={s.now}
                  onOpen={() => {
                    actions.markRead(n.id);
                    router.push(n.href);
                  }}
                />
              ))}
              {!s.notifications.length ? <p className="px-5 py-8 text-center text-sm text-muted">Nothing yet.</p> : null}
            </div>
          </Panel>
        </div>
      </div>
      {creating ? <CaseFormModal onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function RecentCases() {
  const s = useWorkspace();
  const rows = openCases(s).sort(byNewest).slice(0, 6);
  return (
    <Panel className="overflow-hidden">
      <PanelHeader title="Recent maintenance requests" action={<PanelLink href="/app/maintenance">All cases</PanelLink>} />
      <ul className="divide-y divide-line border-t border-line">
        {rows.map((c) => (
          <li key={c.id}>
            <Link href={`/app/maintenance/${c.id}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 sm:grid-cols-[auto_minmax(0,1fr)_170px_96px] sm:px-5">
              <PriorityIcon priority={c.priority} />
              <span className="min-w-0">
                <span className="sr-only">{c.priority} priority. </span>
                <span className="block truncate text-sm font-medium text-ink">{c.title}</span>
                <span className="block truncate text-[13px] text-muted">{propertyOf(s, c.propertyId)?.address}</span>
                <StatusLabel status={c.status} className="mt-1 text-[13px] sm:hidden!" />
              </span>
              <StatusLabel status={c.status} className="hidden! text-sm sm:inline-flex!" />
              <span className="self-start pt-0.5 text-right text-[13px] text-muted sm:self-auto sm:pt-0">{relativeDay(c.reportedAt, s.now)}</span>
            </Link>
          </li>
        ))}
        {!rows.length ? <li className="px-5 py-8 text-center text-sm text-muted">No open cases.</li> : null}
      </ul>
    </Panel>
  );
}

function InsightsPanel() {
  const s = useWorkspace();
  const list = insights(s);
  return (
    <Panel className="overflow-hidden">
      <PanelHeader
        title={
          <span className="flex items-center gap-2">
            <Sparkles className="size-4 text-accent" aria-hidden />
            Insights
            <Badge>Rule based</Badge>
          </span>
        }
        action={<PanelLink href="/app/intelligence">All patterns</PanelLink>}
      />
      <ul className="divide-y divide-line border-t border-line">
        {list.slice(0, 4).map((i) => (
          <li key={i.id}>
            <Link href={i.href} className="block px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
              <p className="text-sm font-medium text-ink">{i.title}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-muted">{i.detail}</p>
            </Link>
          </li>
        ))}
        {!list.length ? <li className="px-5 py-8 text-center text-sm text-muted">No strong patterns right now.</li> : null}
      </ul>
    </Panel>
  );
}

function Visits() {
  const s = useWorkspace();
  const visits = upcomingVisits(s).slice(0, 4);
  return (
    <Panel className="overflow-hidden">
      <PanelHeader title="Upcoming appointments" />
      <ul className="divide-y divide-line border-t border-line">
        {visits.map(({ item: c, visit }) => (
          <li key={visit.id}>
            <Link href={`/app/maintenance/${c.id}`} className="flex items-center gap-3.5 px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
              <span className="w-10 shrink-0 rounded-md border border-line py-1 text-center leading-none">
                <span className="block text-[11px] text-muted">{formatMonth(visit.date)}</span>
                <span className="mt-0.5 block text-[15px] font-semibold text-ink">{formatDay(visit.date)}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{c.title}</span>
                <span className="block truncate text-[13px] text-muted">
                  {propertyOf(s, c.propertyId)?.address}, {contractorOf(s, visit.contractorId)?.company}
                </span>
                <span className="block text-[13px] text-body">
                  {relativeDay(visit.date, s.now)}, {visit.window}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {!visits.length ? <li className="px-5 py-8 text-center text-sm text-muted">No visits booked.</li> : null}
      </ul>
    </Panel>
  );
}

function Portfolio() {
  const s = useWorkspace();
  const list = [...s.properties]
    .map((p) => ({ p, open: s.cases.filter((c) => c.propertyId === p.id && isOpen(c)).length }))
    .sort((a, b) => b.open - a.open)
    .slice(0, 6);
  const rent = s.properties.filter((p) => p.tenancy !== "Vacant").reduce((t, p) => t + p.rent, 0);
  return (
    <Panel className="overflow-hidden">
      <PanelHeader title="Property portfolio" description={`${money(rent)} monthly rent across let properties`} action={<PanelLink href="/app/properties">All properties</PanelLink>} />
      <ul className="grid gap-px border-t border-line bg-line sm:grid-cols-2 [&>*]:bg-surface">
        {list.map(({ p, open }) => (
          <li key={p.id}>
            <Link href={`/app/properties/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
              <PropertyPicture property={p} className="h-11 w-16 shrink-0 rounded-sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{p.address}</span>
                <span className="block truncate text-[13px] text-muted">
                  {p.city}, {open ? plural(open, "open case") : "no open cases"}
                </span>
              </span>
              <TenancyBadge status={p.tenancy} />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
