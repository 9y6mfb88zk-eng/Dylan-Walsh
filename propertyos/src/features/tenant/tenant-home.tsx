"use client";

import { CalendarDays, ChevronRight, Home, Plus } from "lucide-react";
import Link from "next/link";
import { PropertyArt } from "@/components/brand/property-art";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Panel } from "@/components/ui/panel";
import { useDemo } from "@/lib/demo-context";
import { formatDate, formatLong, plural, relativeDay } from "@/lib/format";
import { byNewest, contractorOf, isOpen, tenantStage, TENANT_STAGES, upcomingVisits } from "@/lib/selectors";
import { LANDLORD, type MaintenanceCase } from "@/lib/types";
import { StageBar } from "./tenant-progress";
import { useTenantHome } from "./tenant-shell";

export function TenantHome() {
  const s = useDemo();
  const home = useTenantHome();
  if (!home) {
    return (
      <Panel>
        <EmptyState icon={Home} title="No tenants yet" body="Add a tenant to a property in the landlord view to see their portal." />
      </Panel>
    );
  }
  const mine = s.cases.filter((c) => c.propertyId === home.id && c.reportedBy === "tenant").sort(byNewest);
  const open = mine.filter(isOpen);
  const done = mine.filter((c) => !isOpen(c));
  const visits = upcomingVisits(s).filter((c) => c.propertyId === home.id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.01em]">Hello {home.tenantName?.split(" ")[0]}</h1>
        <p className="mt-1 text-[15px]">
          {open.length ? `You have ${plural(open.length, "open report")}.` : "Everything is up to date. You have no open reports."}
        </p>
      </div>

      <ButtonLink href="/tenant/report" variant="primary" size="lg" className="w-full">
        <Plus className="size-5" aria-hidden />
        Report a problem
      </ButtonLink>

      {visits.map((c) => (
        <Link key={c.id} href={`/tenant/reports/${c.id}`} className="flex items-start gap-4 rounded-lg border border-accent-soft bg-accent-tint px-4 py-4 hover:border-accent">
          <CalendarDays className="mt-0.5 size-5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink">
              {formatLong(c.visit!.date)}, {c.visit!.window}
            </span>
            <span className="mt-0.5 block text-sm">
              {contractorOf(s, c.visit!.contractorId)?.company} is visiting about: {c.title.toLowerCase()}
            </span>
          </span>
          <ChevronRight className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
        </Link>
      ))}

      {open.length ? (
        <section>
          <h2 className="mb-2.5 text-base font-semibold">Your reports</h2>
          <Reports list={open} />
        </section>
      ) : null}

      <section>
        <h2 className="mb-2.5 text-base font-semibold">Your home</h2>
        <Panel className="overflow-hidden">
          <PropertyArt type={home.type} seed={home.id} className="h-40 w-full" />
          <div className="p-4">
            <p className="font-semibold text-ink">{home.address}</p>
            <p className="text-sm text-muted">
              {home.city} {home.postcode}
            </p>
            <dl className="mt-4 grid gap-x-6 gap-y-3 border-t border-line pt-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Home</dt>
                <dd className="text-ink">
                  {home.type}, {plural(home.bedrooms, "bedroom")}
                </dd>
              </div>
              {home.tenancyStart ? (
                <div>
                  <dt className="text-muted">Tenancy started</dt>
                  <dd className="text-ink">{formatDate(home.tenancyStart)}</dd>
                </div>
              ) : null}
              <div>
                <dt className="text-muted">Managed by</dt>
                <dd className="text-ink">
                  {LANDLORD.name}, {LANDLORD.company}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted">Contact</dt>
                <dd className="truncate text-ink">{LANDLORD.email}</dd>
              </div>
            </dl>
          </div>
        </Panel>
      </section>

      {done.length ? (
        <section>
          <h2 className="mb-2.5 text-base font-semibold">Fixed</h2>
          <Reports list={done.slice(0, 5)} />
        </section>
      ) : null}
    </div>
  );
}

function Reports({ list }: { list: MaintenanceCase[] }) {
  const { now } = useDemo();
  return (
    <Panel className="overflow-hidden">
      <ul className="divide-y divide-line">
        {list.map((c) => {
          const stage = tenantStage(c.status);
          return (
            <li key={c.id}>
              <Link href={`/tenant/reports/${c.id}`} className="flex items-center gap-3 px-4 py-4 hover:bg-canvas focus-visible:-outline-offset-2">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink">{c.title}</span>
                  <span className="mt-0.5 block text-sm text-muted">
                    {isOpen(c) ? `${TENANT_STAGES[stage]}, reported ${relativeDay(c.reportedAt, now).toLowerCase()}` : `Fixed ${formatDate(c.completedAt ?? c.reportedAt)}`}
                  </span>
                  {isOpen(c) ? (
                    <span className="mt-2.5 block max-w-64">
                      <StageBar stage={stage} />
                    </span>
                  ) : null}
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
