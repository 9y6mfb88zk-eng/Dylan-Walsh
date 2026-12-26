"use client";

import { ArrowLeft, FileQuestion, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PropertyArt } from "@/components/brand/property-art";
import { BarList } from "@/components/charts/charts";
import { Avatar } from "@/components/ui/avatar";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState, Panel, PanelHeader, PanelLink, Stat, StatStrip } from "@/components/ui/panel";
import { DocumentBadge, PriorityIcon, StatusLabel, TenancyBadge } from "@/components/ui/status";
import { CaseFormModal } from "@/features/maintenance/case-form";
import { useDemo } from "@/lib/demo-context";
import { formatDate, formatLong, money, relativeDay } from "@/lib/format";
import { byNewest, byPriority, contractorOf, documentStatus, groupSpend, inRange, isOpen, sum, upcomingVisits } from "@/lib/selectors";
import type { MaintenanceCase } from "@/lib/types";
import { PropertyFormModal } from "./property-form";

export function PropertyDetail() {
  const { id } = useParams<{ id: string }>();
  const s = useDemo();
  const p = s.properties.find((x) => x.id === id);
  const [modal, setModal] = useState<"edit" | "case" | null>(null);
  const [allHistory, setAllHistory] = useState(false);

  if (!p) {
    return (
      <Panel>
        <EmptyState icon={FileQuestion} title="This property is not in the demo data" body="Properties you add are cleared when the page is refreshed." action={<ButtonLink href="/app/properties">All properties</ButtonLink>} />
      </Panel>
    );
  }

  const cases = s.cases.filter((c) => c.propertyId === p.id);
  const open = cases.filter(isOpen).sort(byPriority);
  const past = cases.filter((c) => !isOpen(c)).sort(byNewest);
  const invoices = s.invoices.filter((i) => i.propertyId === p.id && inRange(i.issuedAt, "12m", s.now));
  const documents = s.documents.filter((d) => d.propertyId === p.id);
  const visit = upcomingVisits(s).find((c) => c.propertyId === p.id);

  return (
    <>
      <Link href="/app/properties" className="mb-4 inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        Properties
      </Link>
      <Panel className="overflow-hidden">
        <div className="grid md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <PropertyArt type={p.type} seed={p.id} className="h-44 w-full md:h-full" />
          <div className="p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h1 className="text-[22px] leading-7 font-semibold tracking-[-0.01em]">{p.address}</h1>
                  <TenancyBadge status={p.tenancy} />
                </div>
                <p className="mt-0.5 text-sm text-muted">
                  {p.city} {p.postcode}
                </p>
              </div>
              <div className="flex gap-2">
                <Button onClick={() => setModal("edit")}>
                  <Pencil className="size-4" aria-hidden />
                  Edit
                </Button>
                <Button variant="primary" onClick={() => setModal("case")}>
                  <Plus className="size-4" aria-hidden />
                  New case
                </Button>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              <Fact label="Type">{p.type}</Fact>
              <Fact label="Bedrooms">{p.bedrooms}</Fact>
              <Fact label="Bathrooms">{p.bathrooms}</Fact>
              <Fact label="Monthly rent">{money(p.rent)}</Fact>
            </dl>
          </div>
        </div>
      </Panel>

      <StatStrip className="mt-5 grid-cols-2 lg:grid-cols-4">
        <Stat label="Open cases" value={open.length} />
        <Stat label="Completed cases" value={past.length} />
        <Stat label="Maintenance, last 12 months" value={money(sum(invoices))} />
        <Stat label="Next visit" value={visit ? relativeDay(visit.visit!.date, s.now) : "None"} detail={visit?.title} href={visit ? `/app/maintenance/${visit.id}` : undefined} />
      </StatStrip>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Panel className="overflow-hidden">
            <PanelHeader title="Open maintenance" />
            <CaseRows rows={open} empty="No open cases at this property." />
          </Panel>
          <Panel className="overflow-hidden">
            <PanelHeader
              title="History"
              action={
                past.length > 5 ? (
                  <Button size="sm" variant="ghost" onClick={() => setAllHistory(!allHistory)}>
                    {allHistory ? "Show fewer" : `Show all ${past.length}`}
                  </Button>
                ) : null
              }
            />
            <CaseRows rows={allHistory ? past : past.slice(0, 5)} empty="No completed work yet." />
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Tenant" />
            <div className="px-4 pb-4 sm:px-5">
              {p.tenantName ? (
                <>
                  <div className="flex items-center gap-3">
                    <Avatar name={p.tenantName} />
                    <div className="min-w-0 text-sm">
                      <p className="font-medium text-ink">{p.tenantName}</p>
                      <p className="truncate text-muted">{p.tenantEmail ?? "No email added"}</p>
                    </div>
                  </div>
                  <dl className="mt-4 space-y-2 text-sm">
                    <Line label="Phone">{p.tenantPhone ?? "Not added"}</Line>
                    {p.tenancyStart ? <Line label="Tenancy started">{formatDate(p.tenancyStart)}</Line> : null}
                    {p.tenancyEnd ? <Line label="Moving out">{formatDate(p.tenancyEnd)}</Line> : null}
                  </dl>
                </>
              ) : (
                <p className="text-sm text-muted">This property is vacant.</p>
              )}
            </div>
          </Panel>
          <Panel>
            <PanelHeader title="Spend by category" description="Last 12 months" />
            <div className="px-4 pb-5 sm:px-5">
              {invoices.length ? (
                <BarList items={groupSpend(invoices, (i) => i.category).map((g) => ({ key: g.key, label: g.key, value: g.amount }))} format={money} />
              ) : (
                <p className="text-sm text-muted">No maintenance costs recorded.</p>
              )}
            </div>
          </Panel>
          <Panel className="overflow-hidden">
            <PanelHeader title="Documents" action={<PanelLink href="/app/documents">All documents</PanelLink>} />
            {documents.length ? (
              <ul className="divide-y divide-line border-t border-line">
                {documents.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-ink">{d.name}</span>
                      <span className="block text-[13px] text-muted">{d.expiresAt ? `Expires ${formatDate(d.expiresAt)}` : d.category}</span>
                    </span>
                    <DocumentBadge status={documentStatus(d, s.now)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 pb-4 text-sm text-muted sm:px-5">No documents for this property.</p>
            )}
          </Panel>
        </div>
      </div>
      {modal === "edit" ? <PropertyFormModal property={p} onClose={() => setModal(null)} /> : null}
      {modal === "case" ? <CaseFormModal draft={{ propertyId: p.id }} onClose={() => setModal(null)} /> : null}
    </>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-[13px] text-muted">{label}</dt>
    <dd className="mt-0.5 text-sm font-medium text-ink">{children}</dd>
  </div>
);

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4">
    <dt className="text-muted">{label}</dt>
    <dd className="text-right text-ink">{children}</dd>
  </div>
);

function CaseRows({ rows, empty }: { rows: MaintenanceCase[]; empty: string }) {
  const s = useDemo();
  if (!rows.length) return <p className="px-4 pb-5 text-sm text-muted sm:px-5">{empty}</p>;
  return (
    <ul className="divide-y divide-line border-t border-line">
      {rows.map((c) => (
        <li key={c.id}>
          <Link href={`/app/maintenance/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
            <PriorityIcon priority={c.priority} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-ink">{c.title}</span>
              <span className="block truncate text-[13px] text-muted">
                {contractorOf(s, c.contractorId)?.company ?? "No contractor"}
                {c.visit && isOpen(c) ? `, visit ${formatLong(c.visit.date)}` : ""}
              </span>
            </span>
            <span className="shrink-0 text-right text-[13px]">
              {isOpen(c) ? <StatusLabel status={c.status} className="text-ink" /> : <span className="font-medium text-ink tabular-nums">{c.finalCost !== undefined ? money(c.finalCost) : "No cost"}</span>}
              <span className="block text-muted">{isOpen(c) ? relativeDay(c.reportedAt, s.now) : formatDate(c.completedAt ?? c.reportedAt)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
