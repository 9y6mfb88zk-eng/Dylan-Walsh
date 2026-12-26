"use client";

import clsx from "clsx";
import { CalendarPlus, CircleCheck, CircleDot, FileX2, Sparkles, Upload, X } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { BarList } from "@/components/charts/charts";
import { Button, IconButton } from "@/components/ui/button";
import { Field, FilterSelect, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { EmptyState, Panel, PanelHeader } from "@/components/ui/panel";
import { Badge, DocumentBadge, PaymentBadge, PriorityIcon, StatusLabel } from "@/components/ui/status";
import { DocumentModal, UploadModal } from "@/features/documents/document-modals";
import { FindingCard, SimulatedNote } from "@/features/intelligence/finding-card";
import { useActions, useDemo } from "@/lib/demo-context";
import { daysBetween, formatDate, formatLong, fromDateInput, money, plural, relativeDay } from "@/lib/format";
import { CHECK_TEXT, FINDING_KINDS, findings, isReviewed } from "@/lib/intelligence";
import { byNewest, byPriority, caseCost, contractorOf, documentStatus, isOpen, keyDates, paymentStage } from "@/lib/selectors";
import { CATEGORIES, type MaintenanceCase, type Property } from "@/lib/types";
import { bookedVisit } from "@/lib/workflow";
import type { PropertyTab } from "./property-detail";

export function OverviewTab({ p, go }: { p: Property; go: (t: PropertyTab) => void }) {
  const s = useDemo();
  const cases = s.cases.filter((c) => c.propertyId === p.id);
  const open = cases.filter(isOpen).sort(byPriority);
  const past = cases.filter((c) => !isOpen(c)).sort(byNewest);
  const patterns = findings(s, p.id).filter((f) => !isReviewed(s, f));
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        <Panel className="overflow-hidden">
          <PanelHeader title="Active maintenance" />
          <CaseRows rows={open} empty="No open cases at this property." />
        </Panel>
        <Panel className="overflow-hidden">
          <PanelHeader
            title={
              <span className="flex items-center gap-2">
                <Sparkles className="size-4 text-accent" aria-hidden />
                Property intelligence
                <Badge>Simulated</Badge>
              </span>
            }
            action={
              <Button size="sm" onClick={() => go("intelligence")}>
                {patterns.length ? "Review" : "See the checks"}
              </Button>
            }
          />
          {patterns.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {[...patterns].sort((a, b) => Number(b.strong) - Number(a.strong)).slice(0, 3).map((f) => (
                <li key={f.id} className="px-4 py-3 sm:px-5">
                  <p className="text-sm font-medium text-ink">{f.title}</p>
                  <p className="mt-0.5 text-[13px] text-muted">{f.kind}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 pb-5 text-sm text-muted sm:px-5">Nothing to review at the moment.</p>
          )}
        </Panel>
        <Panel className="overflow-hidden">
          <PanelHeader
            title="Recently completed"
            action={
              past.length ? (
                <Button size="sm" onClick={() => go("maintenance")}>
                  Full history
                </Button>
              ) : null
            }
          />
          <CaseRows rows={past.slice(0, 4)} empty="No completed work yet." />
        </Panel>
      </div>
      <div className="min-w-0 space-y-5">
        <Tenant p={p} />
        <Dates p={p} />
      </div>
    </div>
  );
}

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4">
    <dt className="shrink-0 text-muted">{label}</dt>
    <dd className="min-w-0 text-right break-words text-ink">{children}</dd>
  </div>
);

function Tenant({ p }: { p: Property }) {
  const s = useDemo();
  const reports = s.cases.filter((c) => c.propertyId === p.id && c.reportedBy === "tenant").length;
  return (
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
              {p.occupants ? <Line label="People living here">{p.occupants}</Line> : null}
              {p.tenancyStart ? <Line label="Tenancy started">{formatDate(p.tenancyStart)}</Line> : null}
              {p.tenancyEnd ? <Line label="Moving out">{formatDate(p.tenancyEnd)}</Line> : null}
              {p.deposit ? <Line label="Deposit held">{money(p.deposit)}</Line> : null}
              <Line label="Problems reported">{reports}</Line>
            </dl>
          </>
        ) : (
          <p className="text-sm text-muted">This property is vacant. Edit the property to add a tenant.</p>
        )}
      </div>
    </Panel>
  );
}

function Dates({ p }: { p: Property }) {
  const s = useDemo();
  const actions = useActions();
  const [adding, setAdding] = useState(false);
  const [all, setAll] = useState(false);
  const dates = keyDates(s, p);
  const shown = all ? dates : dates.slice(0, 6);
  return (
    <Panel className="overflow-hidden">
      <PanelHeader
        title="Important dates"
        action={
          <Button size="sm" onClick={() => setAdding(true)}>
            <CalendarPlus className="size-4" aria-hidden />
            Add
          </Button>
        }
      />
      {dates.length ? (
        <ul className="divide-y divide-line border-t border-line">
          {shown.map((d) => {
            const left = daysBetween(s.now, d.date);
            const tone = left < 0 ? "danger" : left <= 60 && d.source !== "Visit" ? "warn" : "neutral";
            return (
              <li key={d.id} className="flex items-center gap-3 px-4 py-2.5 text-sm sm:px-5">
                <span className="min-w-0 flex-1">
                  {d.href ? (
                    <Link href={d.href} className="font-medium text-ink hover:text-accent hover:underline">
                      {d.label}
                    </Link>
                  ) : (
                    <span className="font-medium text-ink">{d.label}</span>
                  )}
                  <span className="block text-[13px] text-muted">
                    {formatDate(d.date)}, {d.source.toLowerCase()}
                  </span>
                </span>
                <Badge tone={tone}>{left < 0 ? `${plural(-left, "day")} ago` : left === 0 ? "Today" : left > 99 ? `${Math.round(left / 30.4)} months` : plural(left, "day")}</Badge>
                {d.source === "Added by you" ? (
                  <IconButton label={`Remove ${d.label}`} className="-mr-2" onClick={() => actions.removePropertyDate(p.id, d.id)}>
                    <X className="size-4" />
                  </IconButton>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 pb-4 text-sm text-muted sm:px-5">No dates yet. Add one, or upload a document with an expiry date.</p>
      )}
      {dates.length > 6 ? (
        <div className="border-t border-line px-4 py-2 sm:px-5">
          <Button size="sm" variant="ghost" className="-ml-3" onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `Show all ${dates.length}`}
          </Button>
        </div>
      ) : null}
      {adding ? <DateModal p={p} onClose={() => setAdding(false)} /> : null}
    </Panel>
  );
}

function DateModal({ p, onClose }: { p: Property; onClose: () => void }) {
  const actions = useActions();
  const id = useId();
  const [label, setLabel] = useState("");
  const [date, setDate] = useState("");
  const [tried, setTried] = useState(false);
  return (
    <Modal
      title="Add an important date"
      description={p.address}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={id} variant="primary">
            Add date
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!label.trim() || !date) return;
          actions.addPropertyDate(p.id, label.trim(), fromDateInput(date));
          onClose();
        }}
      >
        <Field label="What is it?" error={tried && !label.trim() ? "Enter a short name" : undefined}>
          {(f) => <Input {...f} value={label} maxLength={60} placeholder="Rent review" onChange={(e) => setLabel(e.target.value)} />}
        </Field>
        <Field label="Date" error={tried && !date ? "Choose a date" : undefined}>
          {(f) => <Input {...f} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
      </form>
    </Modal>
  );
}

export function MaintenanceTab({ p }: { p: Property }) {
  const s = useDemo();
  const [category, setCategory] = useState("");
  const cases = s.cases.filter((c) => c.propertyId === p.id && (!category || c.category === category));
  const open = cases.filter(isOpen).sort(byPriority);
  const past = cases.filter((c) => !isOpen(c)).sort(byNewest);
  const used = CATEGORIES.filter((x) => s.cases.some((c) => c.propertyId === p.id && c.category === x));
  const years = [...new Set(past.map((c) => (c.completedAt ?? c.reportedAt).slice(0, 4)))].sort().reverse();
  return (
    <div className="space-y-5">
      <FilterSelect label="Category" all="Every category" value={category} options={used} onChange={setCategory} />
      <Panel className="overflow-hidden">
        <PanelHeader title="Active cases" description={plural(open.length, "case")} />
        <CaseRows rows={open} empty={category ? "No open cases in this category." : "No open cases at this property."} />
      </Panel>
      <Panel className="overflow-hidden">
        <PanelHeader title="Maintenance history" description={`${plural(past.length, "completed case")}, newest first`} />
        {years.map((y) => {
          const rows = past.filter((c) => (c.completedAt ?? c.reportedAt).startsWith(y));
          return (
            <section key={y}>
              <h3 className="flex justify-between border-t border-line bg-canvas px-4 py-2 text-[13px] font-medium text-body sm:px-5">
                {y}
                <span className="font-normal text-muted">
                  {plural(rows.length, "case")}, {money(rows.reduce((t, c) => t + (caseCost(s, c) ?? 0), 0))} invoiced
                </span>
              </h3>
              <CaseRows rows={rows} empty="" />
            </section>
          );
        })}
        {!past.length ? <p className="px-4 pb-5 text-sm text-muted sm:px-5">No completed work{category ? " in this category" : ""} yet.</p> : null}
      </Panel>
    </div>
  );
}

export function VisitsTab({ p }: { p: Property }) {
  const s = useDemo();
  const [contractorId, setContractorId] = useState("");
  const all = s.cases
    .filter((c) => c.propertyId === p.id)
    .flatMap((item) => item.visits.map((visit) => ({ item, visit })))
    .sort((a, b) => b.visit.date.localeCompare(a.visit.date));
  const firms = [...new Set(all.map((v) => v.visit.contractorId))]
    .map((id) => ({ id, label: contractorOf(s, id)?.company ?? "Unknown contractor", trade: contractorOf(s, id)?.trade, n: all.filter((v) => v.visit.contractorId === id && v.visit.state === "Attended").length }))
    .sort((a, b) => b.n - a.n);
  const rows = all.filter((v) => !contractorId || v.visit.contractorId === contractorId);

  if (!all.length) {
    return (
      <Panel>
        <EmptyState icon={CalendarPlus} title="No visits yet" body="Contractor visits appear here when you book them on a case." />
      </Panel>
    );
  }
  const list = (title: string, items: typeof rows, empty: string) => (
    <Panel className="overflow-hidden">
      <PanelHeader title={title} description={items.length ? plural(items.length, "visit") : undefined} />
      {items.length ? (
        <ul className="divide-y divide-line border-t border-line">
          {items.map(({ item, visit }) => (
            <li key={visit.id}>
              <Link href={`/app/maintenance/${item.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
                <span className="w-28 shrink-0 text-ink">{formatDate(visit.date)}</span>
                <span className="min-w-0 flex-1 basis-48">
                  <span className="block truncate font-medium text-ink">{item.title}</span>
                  <span className="block truncate text-[13px] text-muted">
                    {contractorOf(s, visit.contractorId)?.company}, {visit.window}
                  </span>
                </span>
                <Badge tone={visit.state === "Booked" ? "accent" : visit.state === "Attended" ? "ok" : "neutral"}>{visit.state}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 pb-5 text-sm text-muted sm:px-5">{empty}</p>
      )}
    </Panel>
  );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        <FilterSelect label="Contractor" all="Every contractor" value={contractorId} options={firms.map((f) => ({ value: f.id, label: f.label }))} onChange={setContractorId} />
        {list("Booked", rows.filter((v) => v.visit.state === "Booked").reverse(), "No visits booked.")}
        {list("Past visits", rows.filter((v) => v.visit.state !== "Booked"), "No past visits.")}
      </div>
      <Panel>
        <PanelHeader title="Visits by contractor" description="Attended visits, all time" />
        <div className="px-4 pb-5 sm:px-5">
          <BarList format={String} items={firms.filter((f) => f.n).map((f) => ({ key: f.id, label: f.label, value: f.n, href: `/app/contractors?open=${f.id}` }))} />
        </div>
      </Panel>
    </div>
  );
}

export function DocumentsTab({ p }: { p: Property }) {
  const s = useDemo();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [viewing, setViewing] = useState<string>();
  const [error, setError] = useState("");
  const documents = s.documents.filter((d) => d.propertyId === p.id);
  const doc = documents.find((d) => d.id === viewing);
  return (
    <Panel className="overflow-hidden">
      <PanelHeader
        title="Documents"
        description="Select a document to see its details"
        action={
          <Button size="sm" onClick={() => input.current?.click()}>
            <Upload className="size-4" aria-hidden />
            Add document
          </Button>
        }
      />
      <input
        ref={input}
        type="file"
        hidden
        aria-label="Choose a document for this property"
        accept=".pdf,.doc,.docx,image/*"
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (!chosen) return;
          const ok = /\.(pdf|docx?|png|jpe?g|webp|gif|heic)$/i.test(chosen.name) && chosen.size <= 20 * 1024 * 1024;
          setError(ok ? "" : "Choose a PDF, Word document or image under 20 MB.");
          if (ok) setFile(chosen);
        }}
      />
      <p role="alert" className="px-4 pb-3 text-[13px] text-danger empty:hidden sm:px-5">
        {error}
      </p>
      {documents.length ? (
        <ul className="divide-y divide-line border-t border-line">
          {documents.map((d) => (
            <li key={d.id}>
              <button type="button" onClick={() => setViewing(d.id)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-ink">{d.name}</span>
                  <span className="block text-[13px] text-muted">
                    {d.category}, {d.expiresAt ? `expires ${formatDate(d.expiresAt)}` : `added ${formatDate(d.uploadedAt)}`}
                  </span>
                </span>
                <DocumentBadge status={documentStatus(d, s.now)} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={FileX2} title="No documents yet" body="Add a gas safety record, inventory, warranty or anything else for this property." />
      )}
      {file ? <UploadModal file={file} propertyId={p.id} onNext={() => setFile(undefined)} /> : null}
      {doc ? <DocumentModal doc={doc} onClose={() => setViewing(undefined)} /> : null}
    </Panel>
  );
}

export function IntelligenceTab({ p }: { p: Property }) {
  const s = useDemo();
  const all = findings(s, p.id);
  const sorted = [...all].sort((a, b) => Number(isReviewed(s, a)) - Number(isReviewed(s, b)));
  return (
    <div className="space-y-5">
      <SimulatedNote />
      <Panel className="overflow-hidden">
        <PanelHeader title="Five checks" description="Run against this property's cases, visits and invoices" />
        <ul className="divide-y divide-line border-t border-line">
          {FINDING_KINDS.map((kind) => {
            const hits = all.filter((f) => f.kind === kind);
            const Icon = hits.length ? CircleDot : CircleCheck;
            return (
              <li key={kind} className="flex items-start gap-3 px-4 py-3 text-sm sm:px-5">
                <Icon className={clsx("mt-0.5 size-4 shrink-0", hits.length ? "text-warn-mark" : "text-ok-mark")} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-ink">{kind}</span>
                  <span className="block text-[13px] text-muted">{hits.length ? CHECK_TEXT[kind].rule : CHECK_TEXT[kind].clear}</span>
                </span>
                <Badge tone={hits.length ? "warn" : "ok"}>{hits.length ? `${hits.length} found` : "Clear"}</Badge>
              </li>
            );
          })}
        </ul>
      </Panel>
      {sorted.map((f) => (
        <FindingCard key={f.id} finding={f} />
      ))}
    </div>
  );
}

function CaseRows({ rows, empty }: { rows: MaintenanceCase[]; empty: string }) {
  const s = useDemo();
  if (!rows.length) return <p className="px-4 pb-5 text-sm text-muted sm:px-5">{empty}</p>;
  return (
    <ul className="divide-y divide-line border-t border-line">
      {rows.map((c) => {
        const cost = caseCost(s, c);
        const payment = paymentStage(s, c);
        const visit = bookedVisit(c);
        return (
          <li key={c.id}>
            <Link href={`/app/maintenance/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
              <PriorityIcon priority={c.priority} />
              <span className="min-w-0 flex-1">
                <span className="sr-only">{c.priority} priority. </span>
                <span className="block truncate text-sm font-medium text-ink">{c.title}</span>
                <span className="block truncate text-[13px] text-muted">
                  {contractorOf(s, c.contractorId)?.company ?? "No contractor"}
                  {visit ? `, visit ${formatLong(visit.date)}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-right text-[13px]">
                {isOpen(c) ? (
                  <StatusLabel status={c.status} className="text-ink" />
                ) : payment === "Awaiting invoice" || payment === "No charge" ? (
                  <PaymentBadge stage={payment} />
                ) : (
                  <span className="font-medium text-ink tabular-nums">{money(cost ?? 0)}</span>
                )}
                <span className="block text-muted">{isOpen(c) ? relativeDay(c.reportedAt, s.now) : formatDate(c.completedAt ?? c.reportedAt)}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
