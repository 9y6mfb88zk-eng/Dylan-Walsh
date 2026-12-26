"use client";

import clsx from "clsx";
import {
  ArrowLeft, Banknote, CalendarDays, Check, Eye, FileQuestion, HardHat, Lock, MessageSquare, PoundSterling, Quote, Sparkles, StickyNote, Wrench, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PropertyArt } from "@/components/brand/property-art";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input, Segmented, Textarea } from "@/components/ui/form";
import { EmptyState, Panel, PanelHeader } from "@/components/ui/panel";
import { Badge, PriorityLabel } from "@/components/ui/status";
import { useActions, useDemo } from "@/lib/demo-context";
import { formatDate, formatLong, formatShort, formatTime, money, relativeDay } from "@/lib/format";
import { contractorOf, propertyOf } from "@/lib/selectors";
import { analyseReport } from "@/lib/triage";
import { CASE_STATUSES, type CaseEventKind, type MaintenanceCase } from "@/lib/types";
import { ContractorControl, PriorityControl, StatusControl } from "./case-controls";
import { CompleteModal, QuoteModal, VisitModal } from "./case-modals";

type Open = "quote" | "visit" | "complete" | null;

export function CaseDetail() {
  const { id } = useParams<{ id: string }>();
  const s = useDemo();
  const item = s.cases.find((c) => c.id === id);
  const [open, setOpen] = useState<Open>(null);

  if (!item) {
    return (
      <Panel>
        <EmptyState
          icon={FileQuestion}
          title="This case is not in the demo data"
          body="Cases you create are cleared when the page is refreshed."
          action={<ButtonLink href="/app/maintenance">All cases</ButtonLink>}
        />
      </Panel>
    );
  }

  return (
    <>
      <Link href="/app/maintenance" className="mb-4 inline-flex items-center gap-1.5 rounded-sm text-[13px] font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        Maintenance
      </Link>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[22px] leading-7 font-semibold tracking-[-0.01em]">{item.title}</h1>
          <p className="mt-1 text-sm text-muted">
            <span className="tabular-nums">{item.id}</span>, reported {formatDate(item.reportedAt)} by {item.reportedBy === "tenant" ? (propertyOf(s, item.propertyId)?.tenantName ?? "the tenant") : "you"}
          </p>
        </div>
        <StatusControl item={item} box />
      </div>

      <Progress item={item} />
      <NextStep item={item} onOpen={setOpen} />

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <Report item={item} />
          <Quotes item={item} onAdd={() => setOpen("quote")} />
          <Activity item={item} />
        </div>
        <Side item={item} onVisit={() => setOpen("visit")} />
      </div>

      {open === "quote" ? <QuoteModal item={item} onClose={() => setOpen(null)} /> : null}
      {open === "visit" ? <VisitModal item={item} onClose={() => setOpen(null)} /> : null}
      {open === "complete" ? <CompleteModal item={item} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function Progress({ item }: { item: MaintenanceCase }) {
  const at = CASE_STATUSES.indexOf(item.status);
  return (
    <ol className="grid grid-cols-7 gap-1" aria-label="Case progress">
      {CASE_STATUSES.map((s, i) => (
        <li key={s} aria-current={i === at ? "step" : undefined}>
          <span className={clsx("block h-1 rounded-full", i <= at ? (item.status === "Completed" ? "bg-ok-mark" : "bg-accent") : "bg-line-strong")} />
          <span className={clsx("mt-1.5 hidden text-xs md:block", i === at ? "font-medium text-ink" : "text-muted")}>{s}</span>
          <span className="sr-only">{i < at ? "done" : i === at ? "current" : "to do"}</span>
        </li>
      ))}
    </ol>
  );
}

function NextStep({ item, onOpen }: { item: MaintenanceCase; onOpen: (o: Open) => void }) {
  const s = useDemo();
  const actions = useActions();
  const contractor = contractorOf(s, item.contractorId);
  const pending = item.quotes.find((q) => q.status === "Pending");
  const invoiced = s.invoices.some((i) => i.caseId === item.id);

  let text: string;
  let action: ReactNode = null;
  const button = (label: string, run: () => void) => (
    <Button variant="primary" onClick={run}>
      {label}
    </Button>
  );

  if (item.status === "Completed") {
    if (invoiced || item.finalCost !== undefined) return null;
    text = "This case is complete, but it has no final cost yet.";
    action = button("Record final cost", () => onOpen("complete"));
  } else if (pending && ["New", "Under review", "Awaiting quotation"].includes(item.status)) {
    text = `${contractorOf(s, pending.contractorId)?.company} quoted ${money(pending.amount)}. Approve it to move ahead.`;
    action = button("Approve quotation", () => actions.decideQuote(item.id, pending.id, true));
  } else if (item.status === "New") {
    text = "Read the report, check the priority, then start the review.";
    action = button("Start review", () => actions.setStatus(item.id, "Under review"));
  } else if (item.status === "Under review") {
    text = contractor ? `Ask ${contractor.company} for a quotation, then move this case on.` : "Assign a contractor, then ask them for a quotation.";
    action = contractor ? button("Mark as awaiting quotation", () => actions.setStatus(item.id, "Awaiting quotation")) : <ContractorControl item={item} />;
  } else if (item.status === "Awaiting quotation") {
    text = `Record the quotation when it arrives from ${contractor?.company ?? "the contractor"}.`;
    action = button("Record quotation", () => onOpen("quote"));
  } else if (item.status === "Approved") {
    text = "The cost is agreed. Book a time that suits the tenant.";
    action = button("Book visit", () => onOpen("visit"));
  } else if (item.status === "Scheduled") {
    text = item.visit ? `Visit booked for ${formatLong(item.visit.date)}, ${item.visit.window}.` : "This case is scheduled but has no visit date yet.";
    action = item.visit ? button("Mark as started", () => actions.setStatus(item.id, "In progress")) : button("Add visit date", () => onOpen("visit"));
  } else {
    text = "Work is under way. Complete the case when the contractor has finished.";
    action = button("Complete case", () => onOpen("complete"));
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent-soft bg-accent-tint py-3 pr-3 pl-4">
      <p className="text-sm text-ink">
        <span className="font-semibold">Next step.</span> {text}
      </p>
      {action}
    </div>
  );
}

function Report({ item }: { item: MaintenanceCase }) {
  const [showTriage, setShowTriage] = useState(false);
  const result = analyseReport(`${item.title}. ${item.description}`);
  return (
    <Panel>
      <PanelHeader title="Report" />
      <div className="px-4 pb-5 sm:px-5">
        <p className="max-w-[68ch] leading-relaxed whitespace-pre-line text-ink">{item.description}</p>
        {item.access ? (
          <p className="mt-3 text-sm">
            <span className="font-medium text-ink">Access:</span> {item.access}
          </p>
        ) : null}
        {item.photos.length ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {item.photos.map((p) => (
              <li key={p.id}>
                <a href={p.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                  <img src={p.url} alt={`Photo from the tenant: ${p.name}`} className="h-28 w-36 object-cover" />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-[13px] text-muted">No photos attached.</p>
        )}
        <div className="mt-4 border-t border-line pt-4">
          {showTriage ? (
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 font-semibold text-ink">
                  <Sparkles className="size-4 text-accent" aria-hidden />
                  Suggested triage
                </span>
                <Badge>Simulated</Badge>
              </div>
              <p className="max-w-[68ch]">{result.summary}</p>
              <dl className="flex flex-wrap gap-x-8 gap-y-2">
                <Fact label="Category">{result.category}</Fact>
                <Fact label="Urgency">
                  <PriorityLabel priority={result.priority} />
                </Fact>
                <Fact label="Trade">{result.trade}</Fact>
              </dl>
              <div>
                <p className="font-medium text-ink">Questions to ask</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {result.questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </div>
              {result.emergencyNote ? <p className="rounded-md bg-warn-tint px-3 py-2.5 text-warn">{result.emergencyNote}</p> : null}
            </div>
          ) : (
            <Button size="sm" onClick={() => setShowTriage(true)}>
              <Sparkles className="size-4 text-accent" aria-hidden />
              Analyse this report
            </Button>
          )}
        </div>
      </div>
    </Panel>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-[13px] text-muted">{label}</dt>
    <dd className="mt-0.5 text-sm font-medium text-ink">{children}</dd>
  </div>
);

function Quotes({ item, onAdd }: { item: MaintenanceCase; onAdd: () => void }) {
  const s = useDemo();
  const actions = useActions();
  return (
    <Panel>
      <PanelHeader
        title="Quotations"
        action={
          item.status !== "Completed" ? (
            <Button size="sm" onClick={onAdd}>
              Record quotation
            </Button>
          ) : null
        }
      />
      {item.quotes.length ? (
        <ul className="divide-y divide-line border-t border-line">
          {item.quotes.map((q) => (
            <li key={q.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-sm font-medium text-ink">{contractorOf(s, q.contractorId)?.company ?? "Contractor"}</p>
                <p className="text-[13px] text-muted">
                  Received {formatShort(q.receivedAt)}
                  {q.notes ? `. ${q.notes}` : ""}
                </p>
              </div>
              <span className="text-[15px] font-semibold text-ink tabular-nums">{money(q.amount)}</span>
              {q.status === "Pending" ? (
                <span className="flex gap-2">
                  <Button size="sm" variant="danger" onClick={() => actions.decideQuote(item.id, q.id, false)}>
                    Decline
                  </Button>
                  <Button size="sm" onClick={() => actions.decideQuote(item.id, q.id, true)}>
                    Approve
                  </Button>
                </span>
              ) : (
                <Badge tone={q.status === "Approved" ? "ok" : "neutral"}>{q.status}</Badge>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 pb-5 text-sm text-muted sm:px-5">No quotations recorded for this case.</p>
      )}
    </Panel>
  );
}

const EVENT_ICON: Record<CaseEventKind, LucideIcon> = {
  report: Wrench, status: Check, assign: HardHat, quote: Quote, visit: CalendarDays, note: StickyNote, message: MessageSquare, cost: Banknote,
};

function Activity({ item }: { item: MaintenanceCase }) {
  const s = useDemo();
  const actions = useActions();
  const [text, setText] = useState("");
  const [to, setTo] = useState<"note" | "tenant">("note");
  const tenant = propertyOf(s, item.propertyId)?.tenantName;
  const events = [...item.events].reverse();

  return (
    <Panel>
      <PanelHeader title="Activity" />
      <form
        className="border-b border-line px-4 pb-4 sm:px-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          actions.addNote(item.id, text.trim(), to === "tenant");
          setText("");
        }}
      >
        <Textarea aria-label={to === "tenant" ? "Message to tenant" : "Private note"} className="min-h-18!" value={text} placeholder={to === "tenant" ? `Write to ${tenant}` : "Add a private note"} onChange={(e) => setText(e.target.value)} />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          {tenant ? (
            <Segmented
              label="Who can see this"
              value={to}
              onChange={setTo}
              options={[
                { value: "note", label: <><Lock className="size-3.5" /> Private note</> },
                { value: "tenant", label: <><Eye className="size-3.5" /> Tenant</> },
              ]}
            />
          ) : (
            <span className="text-[13px] text-muted">Only you can see notes.</span>
          )}
          <Button type="submit" size="sm" variant="primary" disabled={!text.trim()}>
            {to === "tenant" ? "Send to tenant" : "Add note"}
          </Button>
        </div>
      </form>
      <ol className="px-4 py-4 sm:px-5">
        {events.map((e, i) => {
          const Icon = EVENT_ICON[e.kind];
          const quoted = e.kind === "note" || e.kind === "message";
          return (
            <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
              {i < events.length - 1 ? <span className="absolute top-7 bottom-0 left-3 w-px bg-line" aria-hidden /> : null}
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-sunken text-navy-600">
                <Icon className="size-3.5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-sm">
                  <span className={quoted ? "font-medium text-ink" : "text-ink"}>{quoted ? e.author : e.text}</span>
                  {e.kind === "message" ? <span className="text-muted">, visible to tenant</span> : null}
                  {e.kind === "note" ? <span className="text-muted">, private note</span> : null}
                </p>
                {quoted ? <p className="mt-1 max-w-[68ch] rounded-md bg-canvas px-3 py-2 text-sm whitespace-pre-line text-ink">{e.text}</p> : null}
                <p className="mt-0.5 text-[13px] text-muted">
                  {quoted ? "" : `${e.author}, `}
                  {formatShort(e.at)} at {formatTime(e.at)}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[92px_minmax(0,1fr)] items-start gap-2 py-1">
      <dt className="pt-1.5 text-[13px] text-muted">{label}</dt>
      <dd className="flex min-h-8 items-center text-sm text-ink">{children}</dd>
    </div>
  );
}

function Side({ item, onVisit }: { item: MaintenanceCase; onVisit: () => void }) {
  const s = useDemo();
  const p = propertyOf(s, item.propertyId);
  const visitor = contractorOf(s, item.visit?.contractorId);
  const contractor = contractorOf(s, item.contractorId);
  return (
    <div className="space-y-5">
      <Panel>
        <PanelHeader title="Details" className="pb-1!" />
        <dl className="px-4 pb-4 sm:px-5">
          <Row label="Priority">
            <PriorityControl item={item} />
          </Row>
          <Row label="Category">{item.category}</Row>
          <Row label="Contractor">
            <ContractorControl item={item} />
          </Row>
          {contractor ? <Row label="Phone">{contractor.phone}</Row> : null}
          <Row label="Estimate">
            <EstimateInput key={item.estimate} item={item} />
          </Row>
          {item.finalCost !== undefined ? <Row label="Final cost">{money(item.finalCost)}</Row> : null}
          {item.completedAt ? <Row label="Completed">{formatDate(item.completedAt)}</Row> : null}
        </dl>
      </Panel>
      <Panel>
        <PanelHeader
          title="Visit"
          action={
            item.visit && item.status !== "Completed" ? (
              <Button size="sm" onClick={onVisit}>
                Change
              </Button>
            ) : null
          }
        />
        <div className="px-4 pb-4 text-sm sm:px-5">
          {item.visit ? (
            <>
              <p className="font-medium text-ink">{formatLong(item.visit.date)}</p>
              <p className="mt-0.5">
                {item.visit.window}, {visitor?.company}
              </p>
              <p className="mt-0.5 text-[13px] text-muted">{relativeDay(item.visit.date, s.now)}</p>
            </>
          ) : (
            <>
              <p className="text-muted">No visit booked.</p>
              {item.status !== "Completed" ? (
                <Button size="sm" className="mt-3" onClick={onVisit}>
                  <CalendarDays className="size-4" aria-hidden />
                  Book visit
                </Button>
              ) : null}
            </>
          )}
        </div>
      </Panel>
      {p ? (
        <Panel className="overflow-hidden">
          <PropertyArt type={p.type} seed={p.id} className="h-28 w-full" />
          <div className="px-4 py-3.5 text-sm sm:px-5">
            <Link href={`/app/properties/${p.id}`} className="font-medium text-ink hover:text-accent hover:underline">
              {p.address}
            </Link>
            <p className="text-muted">
              {p.city} {p.postcode}
            </p>
            {p.tenantName ? (
              <div className="mt-3 border-t border-line pt-3">
                <p className="font-medium text-ink">{p.tenantName}</p>
                <p className="text-muted">{p.tenantPhone}</p>
                <p className="truncate text-muted">{p.tenantEmail}</p>
              </div>
            ) : null}
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

function EstimateInput({ item }: { item: MaintenanceCase }) {
  const actions = useActions();
  const [value, setValue] = useState(item.estimate === undefined ? "" : String(item.estimate));
  const save = () => {
    const n = Number(value);
    if (value.trim() === "") actions.setEstimate(item.id, undefined);
    else if (n >= 0) actions.setEstimate(item.id, n);
    else setValue(item.estimate === undefined ? "" : String(item.estimate));
  };
  return (
    <span className="relative block w-28">
      <PoundSterling className="absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
      <Input aria-label="Estimated cost in pounds" inputMode="decimal" className="h-9! pl-7! sm:h-8!" value={value} placeholder="Not set" onChange={(e) => setValue(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
    </span>
  );
}
