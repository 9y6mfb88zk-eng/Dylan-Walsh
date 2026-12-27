"use client";

import { CalendarDays, ChevronRight, CircleHelp, Download, FileText, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PropertyArt } from "@/components/brand/property-art";
import { Button, ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { formatDate, formatLong, plural, relativeDay } from "@/lib/format";
import { awaitingFeedback, byNewest, contractorOf, isOpen, tenantStage, TENANT_STAGES, upcomingVisits } from "@/lib/selectors";
import type { MaintenanceCase } from "@/lib/types";
import { StageBar } from "./tenant-progress";
import { useTenant } from "./tenant-context";

export function TenantHome() {
  const { s } = useTenant();
  const home = s.property;
  const [allDone, setAllDone] = useState(false);
  const mine = [...s.cases].sort(byNewest);
  const open = mine.filter(isOpen);
  const done = mine.filter((c) => !isOpen(c));
  const visits = upcomingVisits(s);
  const check = done.filter((c) => awaitingFeedback(c, s.now));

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

      {visits.map(({ item: c, visit }) => (
        <Link key={visit.id} href={`/tenant/reports/${c.id}`} className="flex items-start gap-4 rounded-lg border border-accent-soft bg-accent-tint px-4 py-4 hover:border-accent">
          <CalendarDays className="mt-0.5 size-5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink">
              {formatLong(visit.date)}, {visit.window}
            </span>
            <span className="mt-0.5 block text-sm">
              {contractorOf(s, visit.contractorId)?.company} is visiting about: {c.title.toLowerCase()}
            </span>
            <span className="mt-1.5 block text-sm font-medium text-accent">{visit.tenantConfirmed ? "You have confirmed this time" : "Does this time work for you?"}</span>
          </span>
          <ChevronRight className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
        </Link>
      ))}

      {check.map((c) => (
        <Link key={c.id} href={`/tenant/reports/${c.id}`} className="flex items-start gap-4 rounded-lg border border-line bg-surface px-4 py-4 shadow-raise hover:border-navy-300">
          <CircleHelp className="mt-0.5 size-5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink">Is it fixed?</span>
            <span className="mt-0.5 block text-sm">{c.title}. Let your landlord know if it needs another look.</span>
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
                  {s.landlord}
                </dd>
              </div>
              {s.contact.phone || s.contact.email ? (
                <div className="min-w-0">
                  <dt className="text-muted">Contact</dt>
                  <dd className="text-ink">
                    {s.contact.phone ? (
                      <a href={`tel:${s.contact.phone.replace(/\s/g, "")}`} className="block text-accent hover:underline">
                        {s.contact.phone}
                      </a>
                    ) : null}
                    {s.contact.email ? (
                      <a href={`mailto:${s.contact.email}`} className="block truncate text-accent hover:underline">
                        {s.contact.email}
                      </a>
                    ) : null}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        </Panel>
      </section>

      {s.documents.length ? (
        <section>
          <h2 className="mb-2.5 text-base font-semibold">Documents</h2>
          <Panel className="overflow-hidden">
            <ul className="divide-y divide-line">
              {s.documents.map((d) => (
                <li key={d.id}>
                  <a href={d.url} download className="flex items-center gap-3 px-4 py-4 hover:bg-canvas focus-visible:-outline-offset-2">
                    <FileText className="size-5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{d.name}</span>
                      <span className="block text-sm text-muted">{d.expiresAt ? `${d.category}, valid until ${formatDate(d.expiresAt)}` : d.category}</span>
                    </span>
                    <Download className="size-5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </Panel>
        </section>
      ) : null}

      {done.length ? (
        <section>
          <h2 className="mb-2.5 text-base font-semibold">Fixed</h2>
          <Reports list={allDone ? done : done.slice(0, 4)} />
          {done.length > 4 ? (
            <Button className="mt-3 h-11! w-full" onClick={() => setAllDone(!allDone)}>
              {allDone ? "Show fewer" : `Show all ${done.length}`}
            </Button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function Reports({ list }: { list: MaintenanceCase[] }) {
  const { now } = useTenant().s;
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
