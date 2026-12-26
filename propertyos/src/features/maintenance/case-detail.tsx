"use client";

import clsx from "clsx";
import {
  ArrowLeft, ArrowRight, CalendarDays, Camera, Check, CircleCheck, Eye, FileQuestion, HardHat, Lock, MessageSquare, Pencil, PoundSterling, Quote, ReceiptText, Smile, Sparkles, StickyNote, Trash2, Wrench, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { PropertyPicture } from "@/components/brand/property-picture";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Input, Segmented, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { EmptyState, Panel, PanelHeader } from "@/components/ui/panel";
import { Badge, PaymentBadge, StatusLabel } from "@/components/ui/status";
import { Questions } from "@/features/coordinator/analysis-result";
import { TriageDetails } from "@/features/coordinator/triage-details";
import { useToasts } from "@/lib/toasts";
import { PHOTO_TYPES, useUpload } from "@/lib/upload";
import { useBusy } from "@/lib/use-busy";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";
import { formatDate, formatLong, formatShort, formatTime, money, relativeDay } from "@/lib/format";
import { caseCost, contractorOf, daysOverdue, describeAvailability, invoicesFor, invoiceStage, owed, paymentStage, propertyOf } from "@/lib/selectors";
import { analyseReport, draftReply } from "@/lib/triage";
import { CASE_STATUSES, type CaseEventKind, type Invoice, type MaintenanceCase, type Photo, type Visit } from "@/lib/types";
import { approvedQuote, bookedVisit } from "@/lib/workflow";
import { ContractorControl, PriorityControl, StatusControl } from "./case-controls";
import { EditCaseModal, InvoiceModal, QuoteModal, VisitModal } from "./case-modals";

type Open = "quote" | "visit" | "invoice" | "edit" | null;

/** `full` is the case as the server just read it. It is used when the copy in the page left out an old case's history. */
export function CaseDetail({ full }: { full?: MaintenanceCase }) {
  const { id } = useParams<{ id: string }>();
  const s = useWorkspace();
  const actions = useActions();
  const router = useRouter();
  const canWork = useCan("work");
  const canManage = useCan("manage");
  const listed = s.cases.find((c) => c.id === id);
  const item = listed?.slim ? (full ?? listed) : listed;
  const [open, setOpen] = useState<Open>(null);

  if (!item) {
    return (
      <Panel>
        <EmptyState
          icon={FileQuestion}
          title="We can't find that case"
          body="It may have been deleted, or it belongs to another account."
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
            <span className="tabular-nums">{item.id}</span>, reported {formatDate(item.reportedAt)} by {item.reportedBy === "tenant" ? (item.events.find((e) => e.kind === "report")?.author ?? "the tenant") : (item.events.find((e) => e.kind === "report")?.author ?? "you")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && !invoicesFor(s, item.id).length ? (
            <IconButton label="Delete case" onClick={() => void actions.deleteCase(item.id).then((x) => x?.ok && router.push("/app/maintenance"))}>
              <Trash2 className="size-4" strokeWidth={1.75} />
            </IconButton>
          ) : null}
          {canWork ? (
            <Button onClick={() => setOpen("edit")}>
              <Pencil className="size-4" aria-hidden />
              Edit
            </Button>
          ) : null}
          <StatusControl item={item} box />
        </div>
      </div>

      <Panel className="px-4 py-4 sm:px-5">
        <Progress item={item} />
        <Payment item={item} />
      </Panel>
      {canWork ? <NextStep item={item} onOpen={setOpen} /> : null}

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <Report item={item} />
          <Quotes item={item} onAdd={() => setOpen("quote")} />
          <Invoices item={item} onAdd={() => setOpen("invoice")} />
          <History item={item} />
        </div>
        <Side item={item} onVisit={() => setOpen("visit")} />
      </div>

      {open === "quote" ? <QuoteModal item={item} onClose={() => setOpen(null)} /> : null}
      {open === "visit" ? <VisitModal item={item} onClose={() => setOpen(null)} /> : null}
      {open === "invoice" ? <InvoiceModal item={item} onClose={() => setOpen(null)} /> : null}
      {open === "edit" ? <EditCaseModal item={item} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function Progress({ item }: { item: MaintenanceCase }) {
  const at = CASE_STATUSES.indexOf(item.status);
  return (
    <>
      <h2 className="mb-2.5 flex items-center justify-between text-[13px] font-semibold">
        Repair
        <span className="font-normal text-muted md:hidden">
          Step {at + 1} of {CASE_STATUSES.length}
        </span>
      </h2>
      <ol className="grid grid-cols-7 gap-1" aria-label="Repair progress">
        {CASE_STATUSES.map((s, i) => (
          <li key={s} aria-current={i === at ? "step" : undefined}>
            <span className={clsx("block h-1 rounded-full", i <= at ? (item.status === "Completed" ? "bg-ok-mark" : "bg-accent") : "bg-line-strong")} />
            <span className={clsx("mt-1.5 hidden text-xs md:block", i === at ? "font-medium text-ink" : "text-muted")}>{s}</span>
            <span className="sr-only">{i < at ? "done" : i === at ? "current" : "to do"}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Finishing the work and paying for it are separate, so each has its own steps and dates. */
function Payment({ item }: { item: MaintenanceCase }) {
  const s = useWorkspace();
  const invoices = invoicesFor(s, item.id);
  // A step is done once every invoice has reached it. The date is the latest one.
  const reached = (pick: (i: Invoice) => string | undefined) => {
    const dates = invoices.map(pick);
    return dates.length && dates.every(Boolean) ? (dates as string[]).sort().at(-1) : undefined;
  };
  const steps = [
    { label: "Repair completed", at: item.completedAt },
    { label: "Invoice received", at: reached((i) => i.receivedAt) },
    { label: "Invoice approved", at: reached((i) => i.approvedAt) },
    { label: "Invoice paid", at: reached((i) => i.paidAt) },
  ];
  const next = steps.findIndex((x) => !x.at);
  return (
    <div className="mt-4 border-t border-line pt-3.5">
      <h2 className="mb-2.5 text-[13px] font-semibold">Payment</h2>
      {item.noCharge ? (
        <p className="text-sm">Completed {item.completedAt ? formatDate(item.completedAt) : ""} with no charge, so no invoice is expected.</p>
      ) : (
        <ol className="grid grid-cols-2 gap-x-3 gap-y-3 md:grid-cols-4" aria-label="Payment progress">
          {steps.map((x, i) => (
            <li key={x.label} aria-current={i === next ? "step" : undefined} className="flex items-start gap-2">
              <span className={clsx("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full", x.at ? "bg-ok-mark text-white" : i === next && item.completedAt ? "border-2 border-accent" : "border-2 border-line-strong")}>
                {x.at ? <Check className="size-2.5" strokeWidth={4} aria-hidden /> : null}
              </span>
              <span className="min-w-0 text-[13px] leading-snug">
                <span className={x.at || (i === next && item.completedAt) ? "font-medium text-ink" : "text-muted"}>{x.label}</span>
                <span className="block text-muted">{x.at ? formatShort(x.at) : "Not yet"}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function NextStep({ item, onOpen }: { item: MaintenanceCase; onOpen: (o: Open) => void }) {
  const s = useWorkspace();
  const actions = useActions();
  const canSpend = useCan("spend");
  const contractor = contractorOf(s, item.contractorId);
  const pending = item.quotes.findLast((q) => q.status === "Pending");
  const visit = bookedVisit(item);
  const payment = paymentStage(s, item);

  let text: string;
  let action: ReactNode = null;
  const button = (label: string, run: () => unknown, primary = true) => (
    <Button variant={primary ? "primary" : "secondary"} onClick={() => void run()}>
      {label}
    </Button>
  );

  if (item.status === "Completed") {
    if (payment === "Paid" || payment === "No charge") {
      return (
        <p className="mt-4 flex items-center gap-2.5 rounded-lg bg-ok-tint px-4 py-3 text-sm text-ok">
          <CircleCheck className="size-4 shrink-0" aria-hidden />
          {payment === "Paid" ? "All done. The repair is completed and the invoice is paid." : "All done. The repair is completed and there was nothing to pay."}
        </p>
      );
    }
    const invoices = invoicesFor(s, item.id);
    if (payment === "Awaiting invoice") {
      text = `The repair is done. Record the invoice when ${contractor?.company ?? "the contractor"} sends it.`;
      action = (
        <span className="flex flex-wrap gap-2">
          {canSpend ? button("No charge", () => actions.noCharge(item.id), false) : null}
          {button("Record invoice", () => onOpen("invoice"))}
        </span>
      );
    } else if (payment === "Invoice to approve") {
      const i = invoices.find((x) => !x.approvedAt)!;
      const gap = i.amount - (approvedQuote(item)?.amount ?? i.amount);
      text = `Check the ${money(i.amount)} invoice, then approve it.${gap > 0 ? ` It is ${money(gap)} more than the approved quotation.` : approvedQuote(item) && !gap ? " It matches the approved quotation." : ""}`;
      action = canSpend ? button("Approve invoice", () => actions.approveInvoice(i.id)) : null;
    } else {
      const i = invoices.find((x) => !x.paidAt)!;
      const late = daysOverdue(i, s.now);
      text = `Pay ${money(owed(i))} in your usual way, then mark it as paid. ${late ? `It is ${late} days overdue.` : `It is due ${formatDate(i.dueAt)}.`}`;
      action = canSpend ? button("Mark as paid", () => actions.payInvoice(i.id)) : null;
    }
  } else if (pending && ["New", "Under review", "Awaiting quotation"].includes(item.status)) {
    text = `${contractorOf(s, pending.contractorId)?.company} quoted ${money(pending.amount)}. ${canSpend ? "Approve it to move ahead." : "An owner or manager needs to approve it."}`;
    action = canSpend ? button("Approve quotation", () => actions.decideQuote(item.id, pending.id, true)) : null;
  } else if (item.proposedTimes?.length) {
    text = `${contractor?.company ?? "The contractor"} suggested ${item.proposedTimes.length === 1 ? "a time" : `${item.proposedTimes.length} times`}. Choose one to book the visit.`;
    action = button("Choose a time", () => onOpen("visit"));
  } else if (contractor && item.assignment === "Asked") {
    text = `Waiting for ${contractor.company} to accept the job. You can choose someone else at any time.`;
    action = <ContractorControl item={item} />;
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
    text = item.availability ? "The cost is agreed. The tenant has said when they are free." : "The cost is agreed. Book a time that suits the tenant.";
    action = button("Book visit", () => onOpen("visit"));
  } else if (item.status === "Scheduled") {
    text = visit ? `Visit booked for ${formatLong(visit.date)}, ${visit.window}.` : "This case is scheduled but has no visit date yet.";
    action = visit ? button("Mark as started", () => actions.setStatus(item.id, "In progress")) : button("Add visit date", () => onOpen("visit"));
  } else {
    text = "Work is under way. Mark the repair as completed when it is finished. The invoice comes later.";
    action = button("Mark repair completed", () => actions.setStatus(item.id, "Completed"));
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent-soft bg-accent-tint py-3 pr-3 pl-4">
      <p className="min-w-0 flex-1 basis-64 text-sm text-ink">
        <span className="font-semibold">Next step.</span> {text}
      </p>
      {action}
    </div>
  );
}

function Report({ item }: { item: MaintenanceCase }) {
  const s = useWorkspace();
  const actions = useActions();
  const [showTriage, setShowTriage] = useState(false);
  const [photo, setPhoto] = useState<Photo>();
  const canWork = useCan("work");
  const finding = item.fromFinding ? propertyOf(s, item.propertyId) : undefined;
  return (
    <Panel>
      <PanelHeader title="Report" />
      <div className="px-4 pb-5 sm:px-5">
        <p className="max-w-[68ch] leading-relaxed whitespace-pre-line text-ink">{item.description}</p>
        <dl className="mt-3 space-y-1.5 text-sm">
          <div className="flex gap-2">
            <dt className="shrink-0 font-medium text-ink">Area:</dt>
            <dd>{item.area}</dd>
          </div>
          {item.availability ? (
            <div className="flex gap-2">
              <dt className="shrink-0 font-medium text-ink">Available:</dt>
              <dd>{describeAvailability(item.availability)}</dd>
            </div>
          ) : null}
        </dl>
        {finding ? (
          <p className="mt-3 text-sm">
            Opened from{" "}
            <Link href={`/app/properties/${finding.id}?tab=intelligence`} className="font-medium text-accent underline underline-offset-2">
              property intelligence for {finding.address}
            </Link>
            .
          </p>
        ) : null}
        {item.tenantFeedback === "fixed" ? <p className="mt-3 text-sm font-medium text-ok">The tenant has confirmed this is fixed.</p> : null}
        <Photos item={item} photos={item.photos} empty="No photos attached." onOpen={setPhoto} canAdd={canWork} />
        {item.completionPhotos.length ? (
          <>
            <h3 className="mt-5 text-[13px] font-semibold">Photos of the finished work</h3>
            <Photos item={item} photos={item.completionPhotos} empty="" onOpen={setPhoto} />
          </>
        ) : null}
        <div className="mt-4 border-t border-line pt-4">
          {showTriage ? (
            <Triage item={item} />
          ) : (
            <Button size="sm" onClick={() => setShowTriage(true)}>
              <Sparkles className="size-4 text-accent" aria-hidden />
              Analyse this report
            </Button>
          )}
        </div>
      </div>
      {photo ? (
        <Modal
          title="Photo"
          description={photo.name}
          size="lg"
          onClose={() => setPhoto(undefined)}
          footer={canWork ? <Button variant="danger" onClick={() => void actions.removePhoto(photo.id).then((x) => x?.ok && setPhoto(undefined))}>Delete photo</Button> : null}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route */}
          <img src={photo.url} alt={`Larger view of ${photo.name}`} className="mx-auto max-h-[70dvh] rounded-md" />
        </Modal>
      ) : null}
    </Panel>
  );
}

function Photos({ item, photos, empty, onOpen, canAdd }: { item: MaintenanceCase; photos: Photo[]; empty: string; onOpen: (p: Photo) => void; canAdd?: boolean }) {
  const s = useWorkspace();
  const actions = useActions();
  const upload = useUpload();
  const [busy, run] = useBusy();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {photos.map((p) => (
        <button key={p.id} type="button" onClick={() => onOpen(p)} className="block cursor-zoom-in overflow-hidden rounded-md border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route */}
          <img src={p.url} alt={`Photo: ${p.name}`} loading="lazy" className="h-28 w-36 object-cover" />
        </button>
      ))}
      {!photos.length ? <p className="mr-2 text-[13px] text-muted">{empty}</p> : null}
      {canAdd ? (
        <>
          <Button size="sm" disabled={busy} onClick={() => input.current?.click()}>
            <Camera className="size-4" aria-hidden />
            {busy ? "Adding" : "Add photo"}
          </Button>
          <input
            ref={input}
            type="file"
            hidden
            multiple
            aria-label="Add photos to this case"
            accept={PHOTO_TYPES}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              void run(async () => {
                for (const file of files) {
                  const result = await upload(file, { purpose: "case_photo", org: s.account.id, case: item.key });
                  if (result?.patch) actions.apply(result.patch);
                  if (!result) break;
                }
              });
            }}
          />
        </>
      ) : null}
    </div>
  );
}

function Triage({ item }: { item: MaintenanceCase }) {
  const s = useWorkspace();
  const actions = useActions();
  const canWork = useCan("work");
  const tenant = canWork ? propertyOf(s, item.propertyId)?.tenantName : undefined;
  const result = analyseReport(`${item.title}. ${item.description}`, { area: item.area, photos: item.photos.length > 0, access: Boolean(item.availability) });
  const [chosen, setChosen] = useState(() => result.questions.slice(0, 3));
  const [sent, setSent] = useState(false);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="flex items-center gap-1.5 font-semibold text-ink">
          <Sparkles className="size-4 text-accent" aria-hidden />
          Suggested triage
        </span>
        <Badge>For you to check</Badge>
      </div>
      <div className="overflow-hidden rounded-lg border border-line">
        <TriageDetails result={result}>
          {tenant && !result.emergency && result.questions.length ? (
            <div>
              <h3 className="text-sm font-semibold">Follow-up questions</h3>
              <Questions questions={result.questions} chosen={chosen} onChange={setChosen} />
              <Button
                size="sm"
                className="mt-2"
                disabled={!chosen.length || sent}
                onClick={() => {
                  void actions.addNote(item.id, draftReply(result, chosen), "tenant").then((x) => x?.ok && setSent(true));
                }}
              >
                {sent ? "Sent to tenant" : "Send to tenant"}
              </Button>
            </div>
          ) : null}
        </TriageDetails>
      </div>
    </>
  );
}

function Quotes({ item, onAdd }: { item: MaintenanceCase; onAdd: () => void }) {
  const s = useWorkspace();
  const canWork = useCan("work");
  const canSpend = useCan("spend");
  const actions = useActions();
  return (
    <Panel>
      <PanelHeader
        title="Quotations"
        action={
          item.status !== "Completed" && canWork ? (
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
              {q.status === "Pending" && canSpend ? (
                <span className="flex gap-2">
                  <Button size="sm" variant="danger" onClick={() => void actions.decideQuote(item.id, q.id, false)}>
                    Decline
                  </Button>
                  <Button size="sm" onClick={() => void actions.decideQuote(item.id, q.id, true)}>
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

function Invoices({ item, onAdd }: { item: MaintenanceCase; onAdd: () => void }) {
  const s = useWorkspace();
  const canWork = useCan("work");
  const canSpend = useCan("spend");
  const actions = useActions();
  const invoices = [...invoicesFor(s, item.id), ...s.rejectedInvoices.filter((i) => i.caseId === item.id)];
  if (!invoices.length && item.status !== "Completed") return null;
  return (
    <Panel>
      <PanelHeader
        title="Invoices"
        action={
          item.status === "Completed" && !item.noCharge && canWork ? (
            <Button size="sm" onClick={onAdd}>
              Record invoice
            </Button>
          ) : null
        }
      />
      {invoices.length ? (
        <ul className="divide-y divide-line border-t border-line">
          {invoices.map((i) => {
            const stage = invoiceStage(i);
            const late = i.status === "Rejected" ? 0 : daysOverdue(i, s.now);
            return (
              <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="text-sm font-medium text-ink">
                    <Link href={`/app/finance/invoices/${i.id}`} className="tabular-nums hover:text-accent underline underline-offset-2">
                      {i.number}
                    </Link>
                    , {contractorOf(s, i.contractorId)?.company ?? "contractor not recorded"}
                  </p>
                  <p className="text-[13px] text-muted">
                    Received {formatShort(i.receivedAt)}
                    {i.approvedAt ? `, approved ${formatShort(i.approvedAt)}` : ""}
                    {i.paidAt ? `, paid ${formatShort(i.paidAt)}` : `, due ${formatShort(i.dueAt)}`}
                  </p>
                </div>
                <span className="text-[15px] font-semibold text-ink tabular-nums">{money(i.amount)}</span>
                {late ? <Badge tone="danger">Overdue</Badge> : null}
                {stage === "Paid" || i.status === "Rejected" || !canSpend ? (
                  <Badge tone={stage === "Paid" ? "ok" : "neutral"}>{i.status}</Badge>
                ) : (
                  <Button size="sm" onClick={() => void (stage === "To approve" ? actions.approveInvoice(i.id) : actions.payInvoice(i.id))}>
                    {stage === "To approve" ? "Approve" : "Mark as paid"}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 pb-5 text-sm text-muted sm:px-5">{item.noCharge ? "There was no charge for this repair." : "The repair is finished, but no invoice has arrived yet."}</p>
      )}
    </Panel>
  );
}

const EVENT_ICON: Record<CaseEventKind, LucideIcon> = {
  report: Wrench, status: Check, assign: HardHat, quote: Quote, visit: CalendarDays, note: StickyNote, message: MessageSquare, edit: Pencil, invoice: ReceiptText, feedback: Smile,
};

const FILTERS = {
  all: { label: "All", kinds: undefined },
  progress: { label: "Progress", kinds: ["report", "status", "assign", "visit", "feedback", "edit"] },
  costs: { label: "Costs", kinds: ["quote", "invoice"] },
  messages: { label: "Messages", kinds: ["note", "message"] },
} as const;
type Filter = keyof typeof FILTERS;
type Audience = "private" | "tenant" | "contractor";

function History({ item }: { item: MaintenanceCase }) {
  const s = useWorkspace();
  const actions = useActions();
  const [text, setText] = useState("");
  const [to, setTo] = useState<Audience>("private");
  const [busy, run] = useBusy();
  const { toast } = useToasts();
  const canWork = useCan("work");
  const [filter, setFilter] = useState<Filter>("all");
  const tenant = propertyOf(s, item.propertyId)?.tenantName;
  const contractor = contractorOf(s, item.contractorId)?.company;
  const audiences: { value: Audience; label: ReactNode }[] = [
    { value: "private", label: <><Lock className="size-3.5" /> Private note</> },
    ...(tenant ? [{ value: "tenant" as const, label: <><Eye className="size-3.5" /> Tenant</> }] : []),
    ...(contractor ? [{ value: "contractor" as const, label: <><HardHat className="size-3.5" /> Contractor</> }] : []),
  ];
  const kinds: readonly CaseEventKind[] | undefined = FILTERS[filter].kinds;
  const events = [...item.events].reverse().filter((e) => !kinds || kinds.includes(e.kind));

  return (
    <Panel>
      <PanelHeader title="Case history" description="Every change, newest first" />
      {canWork ? (
        <form
          className="border-b border-line px-4 pb-4 sm:px-5"
          onSubmit={(e) => {
            e.preventDefault();
            const message = text.trim();
            if (!message) return;
            if (message.length > 2000) return toast("Messages can be up to 2,000 characters.", "problem");
            void run(async () => {
              const result = await actions.addNote(item.id, message, to);
              if (result?.ok) setText("");
            });
          }}
        >
          <Textarea aria-label={to === "private" ? "Private note" : `Message to ${to}`} className="min-h-18!" value={text} placeholder={to === "private" ? "Add a private note" : `Write to ${to === "tenant" ? tenant : contractor}`} onChange={(e) => setText(e.target.value)} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            {audiences.length > 1 ? <Segmented label="Who can see this" value={to} onChange={setTo} options={audiences} /> : <span className="text-[13px] text-muted">Only your team can see notes.</span>}
            <Button type="submit" size="sm" variant="primary" disabled={!text.trim() || busy}>
              {to === "private" ? "Add note" : `Send to ${to}`}
            </Button>
          </div>
        </form>
      ) : null}
      <div className="px-4 pt-4 sm:px-5">
        <Segmented label="Filter history" value={filter} onChange={setFilter} options={(Object.keys(FILTERS) as Filter[]).map((k) => ({ value: k, label: FILTERS[k].label }))} />
      </div>
      <ol className="px-4 py-4 sm:px-5" aria-label="Case history">
        {events.map((e, i) => {
          const Icon = EVENT_ICON[e.kind];
          const quoted = e.kind === "note" || e.kind === "message";
          return (
            <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
              {i < events.length - 1 ? <span className="absolute top-7 bottom-0 left-3 w-px bg-line" aria-hidden /> : null}
              <span className={clsx("flex size-6 shrink-0 items-center justify-center rounded-full", e.change?.to === "Completed" ? "bg-ok-tint text-ok" : e.change ? "bg-accent-tint text-accent" : "bg-sunken text-navy-600")}>
                <Icon className="size-3.5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-sm">
                  <span className={quoted || e.change ? "font-medium text-ink" : "text-ink"}>{quoted ? e.author : e.text}</span>
                  {e.kind === "message" ? <span className="text-muted">, {e.contractorId ? `with ${contractorOf(s, e.contractorId)?.company ?? "the contractor"}` : "visible to tenant"}</span> : null}
                  {e.kind === "note" ? <span className="text-muted">, private note</span> : null}
                </p>
                {e.change ? (
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px]">
                    <StatusLabel status={e.change.from} className="text-muted" />
                    <ArrowRight className="size-3.5 text-muted" aria-label="to" />
                    <StatusLabel status={e.change.to} className="text-ink" />
                  </p>
                ) : null}
                {quoted ? <p className="mt-1 max-w-[68ch] rounded-md bg-canvas px-3 py-2 text-sm whitespace-pre-line text-ink">{e.text}</p> : null}
                <p className="mt-0.5 text-[13px] text-muted">
                  {quoted ? "" : `${e.author}, `}
                  {formatShort(e.at)} at {formatTime(e.at)}
                </p>
              </div>
            </li>
          );
        })}
        {!events.length ? <li className="text-sm text-muted">Nothing here yet.</li> : null}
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
  const s = useWorkspace();
  const actions = useActions();
  const canWork = useCan("work");
  const p = propertyOf(s, item.propertyId);
  const cost = caseCost(s, item);
  const payment = paymentStage(s, item);
  const booked = bookedVisit(item);
  const visits = [...item.visits].reverse();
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
          <Row label="Area">{item.area}</Row>
          <Row label="Contractor">
            <ContractorControl item={item} />
          </Row>
          {contractor && item.assignment ? (
            <Row label="Job">
              <Badge tone={item.assignment === "Accepted" ? "ok" : "neutral"}>{item.assignment === "Accepted" ? "Accepted" : "Not accepted yet"}</Badge>
            </Row>
          ) : null}
          {contractor?.phone ? <Row label="Phone">{contractor.phone}</Row> : null}
          <Row label="Estimate">
            {canWork ? <EstimateInput key={item.estimate} item={item} /> : item.estimate === undefined ? "Not set" : money(item.estimate)}
          </Row>
          {cost !== undefined ? <Row label="Invoiced">{money(cost)}</Row> : null}
          {payment ? (
            <Row label="Payment">
              <PaymentBadge stage={payment} />
            </Row>
          ) : null}
          {item.completedAt ? <Row label="Completed">{formatDate(item.completedAt)}</Row> : null}
        </dl>
      </Panel>
      <Panel>
        <PanelHeader
          title="Contractor visits"
          action={
            item.status !== "Completed" && canWork ? (
              <span className="flex gap-1.5">
                {booked ? (
                  <Button size="sm" variant="ghost" onClick={() => void actions.cancelVisit(item.id)}>
                    Cancel
                  </Button>
                ) : null}
                <Button size="sm" onClick={onVisit}>
                  {booked ? "Change" : "Book visit"}
                </Button>
              </span>
            ) : null
          }
        />
        {visits.length ? (
          <ul className="divide-y divide-line border-t border-line text-sm">
            {visits.map((v) => (
              <VisitRow key={v.id} visit={v} />
            ))}
          </ul>
        ) : (
          <p className="px-4 pb-4 text-sm text-muted sm:px-5">No visits yet.</p>
        )}
      </Panel>
      {p ? (
        <Panel className="overflow-hidden">
          <PropertyPicture property={p} className="h-28 w-full" />
          <div className="px-4 py-3.5 text-sm sm:px-5">
            <Link href={`/app/properties/${p.id}`} className="font-medium text-ink hover:text-accent underline underline-offset-2">
              {p.address}
            </Link>
            <p className="text-muted">
              {p.city} {p.postcode}
            </p>
            {p.tenants.map((t) => (
              <div key={t.id} className="mt-3 border-t border-line pt-3">
                <p className="font-medium text-ink">{t.name}</p>
                <p className="text-muted">{t.phone}</p>
                <p className="truncate text-muted">{t.email}</p>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

function VisitRow({ visit: v }: { visit: Visit }) {
  const s = useWorkspace();
  return (
    <li className="px-4 py-3 sm:px-5">
      <div className="flex items-start justify-between gap-3">
        <p className={clsx("font-medium", v.state === "Cancelled" ? "text-muted line-through" : "text-ink")}>{formatLong(v.date)}</p>
        <Badge tone={v.state === "Attended" ? "ok" : v.state === "Booked" ? "accent" : "neutral"}>{v.state}</Badge>
      </div>
      <p className="mt-0.5">
        {v.window}, {contractorOf(s, v.contractorId)?.company}
      </p>
      {v.state === "Booked" ? (
        <p className="mt-0.5 text-[13px] text-muted">
          {relativeDay(v.date, s.now)}
          {v.tenantConfirmed ? ". Confirmed by the tenant" : ""}
        </p>
      ) : null}
    </li>
  );
}

function EstimateInput({ item }: { item: MaintenanceCase }) {
  const actions = useActions();
  const [value, setValue] = useState(item.estimate === undefined ? "" : String(item.estimate));
  const save = () => {
    const n = Number(value);
    if (value.trim() === "") void actions.setEstimate(item.id, undefined);
    else if (n >= 0) void actions.setEstimate(item.id, n);
    else setValue(item.estimate === undefined ? "" : String(item.estimate));
  };
  return (
    <span className="relative block w-28">
      <PoundSterling className="absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
      <Input aria-label="Estimated cost in pounds" inputMode="decimal" className="h-9! pl-7! sm:h-8!" value={value} placeholder="Not set" onChange={(e) => setValue(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
    </span>
  );
}
