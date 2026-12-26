"use client";

import { ArrowLeft, FileQuestion, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PropertyPicture } from "@/components/brand/property-picture";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState, Panel, Stat, StatStrip } from "@/components/ui/panel";
import { TenancyBadge } from "@/components/ui/status";
import { Tabs } from "@/components/ui/tabs";
import { CaseFormModal } from "@/features/maintenance/case-form";
import { useCan, useWorkspace } from "@/lib/workspace";
import { formatMonthYear, money, plural, relativeDay } from "@/lib/format";
import { findings, isReviewed } from "@/lib/intelligence";
import { inRange, isOpen, sum, upcomingVisits } from "@/lib/selectors";
import { CostsTab } from "./costs-tab";
import { PropertyFormModal } from "./property-form";
import { DocumentsTab, IntelligenceTab, MaintenanceTab, OverviewTab, VisitsTab } from "./property-tabs";

const TABS = ["overview", "maintenance", "costs", "visits", "documents", "intelligence"] as const;
export type PropertyTab = (typeof TABS)[number];

export function PropertyDetail() {
  const { id } = useParams<{ id: string }>();
  const s = useWorkspace();
  const router = useRouter();
  const canManage = useCan("manage");
  const canWork = useCan("work");
  const wanted = useSearchParams().get("tab");
  const tab = TABS.find((t) => t === wanted) ?? "overview";
  const p = s.properties.find((x) => x.id === id);
  const [modal, setModal] = useState<"edit" | "case" | null>(null);

  if (!p) {
    return (
      <Panel>
        <EmptyState icon={FileQuestion} title="We can't find that property" body="It may have been deleted, or it belongs to another account." action={<ButtonLink href="/app/properties">All properties</ButtonLink>} />
      </Panel>
    );
  }

  const cases = s.cases.filter((c) => c.propertyId === p.id);
  const open = cases.filter(isOpen);
  const invoices = s.invoices.filter((i) => i.propertyId === p.id);
  const next = upcomingVisits(s).find((v) => v.item.propertyId === p.id);
  const patterns = findings(s, p.id).filter((f) => !isReviewed(s, f));
  const documents = s.documents.filter((d) => d.propertyId === p.id);
  const go = (t: PropertyTab) => router.replace(`/app/properties/${p.id}${t === "overview" ? "" : `?tab=${t}`}`, { scroll: false });

  return (
    <>
      <Link href="/app/properties" className="mb-4 inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        Properties
      </Link>
      <Panel className="overflow-hidden">
        <div className="grid md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <PropertyPicture property={p} className="h-36 w-full md:h-full" />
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
                {canManage ? (
                  <Button onClick={() => setModal("edit")}>
                    <Pencil className="size-4" aria-hidden />
                    Edit
                  </Button>
                ) : null}
                {canWork ? (
                  <Button variant="primary" onClick={() => setModal("case")}>
                    <Plus className="size-4" aria-hidden />
                    New case
                  </Button>
                ) : null}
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
        <Stat label="Open cases" value={open.length} detail={`${plural(cases.length - open.length, "completed case")}`} />
        <Stat label="Lifetime maintenance" value={money(sum(invoices))} detail={`Since ${formatMonthYear(p.managedSince)}`} />
        <Stat label="Last 12 months" value={money(sum(invoices.filter((i) => inRange(i.receivedAt, "12m", s.now))))} detail="From invoices received" />
        <Stat label="Next visit" value={next ? relativeDay(next.visit.date, s.now) : "None"} detail={next?.item.title ?? "Nothing booked"} href={next ? `/app/maintenance/${next.item.id}` : undefined} />
      </StatStrip>

      <Tabs
        className="mt-4"
        label="Property sections"
        value={tab}
        onChange={go}
        options={[
          { value: "overview", label: "Overview" },
          { value: "maintenance", label: "Maintenance", count: cases.length },
          { value: "costs", label: "Costs" },
          { value: "visits", label: "Visits", count: cases.reduce((t, c) => t + c.visits.length, 0) },
          { value: "documents", label: "Documents", count: documents.length },
          { value: "intelligence", label: "Intelligence", count: patterns.length },
        ]}
      >
        {tab === "overview" ? <OverviewTab p={p} go={go} /> : null}
        {tab === "maintenance" ? <MaintenanceTab p={p} /> : null}
        {tab === "costs" ? <CostsTab p={p} /> : null}
        {tab === "visits" ? <VisitsTab p={p} /> : null}
        {tab === "documents" ? <DocumentsTab p={p} /> : null}
        {tab === "intelligence" ? <IntelligenceTab p={p} /> : null}
      </Tabs>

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
