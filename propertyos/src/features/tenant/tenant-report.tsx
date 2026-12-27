"use client";

import clsx from "clsx";
import { ArrowLeft, CalendarDays, Check, CircleCheck, FileQuestion } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { EmptyState, Panel } from "@/components/ui/panel";
import { Modal } from "@/components/ui/modal";
import { AvailabilityPicker, hasTimes, NO_TIMES } from "@/features/maintenance/availability-picker";
import { useBusy } from "@/lib/use-busy";
import { formatDate, formatLong, formatShort, formatTime } from "@/lib/format";
import { awaitingFeedback, contractorOf, describeAvailability, isOpen, tenantStage, tenantStageDates, TENANT_NEXT, TENANT_STAGES } from "@/lib/selectors";
import type { Availability, MaintenanceCase } from "@/lib/types";
import { bookedVisit } from "@/lib/workflow";
import { useTenant } from "./tenant-context";

export function TenantReport() {
  const { id } = useParams<{ id: string }>();
  const { s, act } = useTenant();
  const home = s.property;
  const [busy, run] = useBusy();
  const [text, setText] = useState("");
  const item = s.cases.find((c) => c.id === id);

  if (!item) {
    return (
      <Panel>
        <EmptyState icon={FileQuestion} title="We can't find that report" body="It may have been removed by your landlord, or the link is out of date." action={<ButtonLink href="/tenant">Back to my home</ButtonLink>} />
      </Panel>
    );
  }

  const stage = tenantStage(item.status);
  const dates = tenantStageDates(item);
  const updates = item.events.filter((e) => e.tenantVisible).reverse();

  return (
    <>
      <Link href="/tenant" className="mb-3 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        My home
      </Link>
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">{item.title}</h1>
      <p className="mt-1 text-sm text-muted">
        Reference {item.id}, reported {formatDate(item.reportedAt)}
      </p>

      <div className="mt-6 space-y-5">
        <VisitCard item={item} />
        {awaitingFeedback(item, s.now) || item.tenantFeedback === "fixed" ? <Feedback item={item} /> : null}

        <Panel className="p-4 sm:p-5">
          <h2 className="text-base font-semibold">Progress</h2>
          <p className="mt-1 text-[15px]">{TENANT_NEXT[stage]}</p>
          <ol className="mt-4">
            {TENANT_STAGES.map((label, i) => {
              const done = i < stage || stage === TENANT_STAGES.length - 1;
              const now = i === stage && !done;
              return (
                <li key={label} aria-current={now ? "step" : undefined} className="relative flex items-center gap-3 pb-5 last:pb-0">
                  {i < TENANT_STAGES.length - 1 ? <span className={clsx("absolute top-6 bottom-0 left-3 w-0.5 -translate-x-1/2", i < stage ? "bg-ok-mark" : "bg-line-strong")} aria-hidden /> : null}
                  <span className={clsx("flex size-6 shrink-0 items-center justify-center rounded-full", done ? "bg-ok-mark text-white" : now ? "bg-accent ring-4 ring-accent-soft" : "border-2 border-line-strong bg-surface")}>
                    {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : now ? <span className="size-2 rounded-full bg-white" /> : null}
                  </span>
                  <span className={clsx("text-[15px]", now ? "font-semibold text-ink" : done ? "text-ink" : "text-muted")}>{label}</span>
                  {dates[i] && (done || now) ? <span className="ml-auto text-sm text-muted">{formatShort(dates[i])}</span> : null}
                  <span className="sr-only">{done ? "done" : now ? "current step" : "not started"}</span>
                </li>
              );
            })}
          </ol>
        </Panel>

        <Panel className="p-4 sm:p-5">
          <h2 className="text-base font-semibold">What you told us</h2>
          <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-line text-ink">{item.description}</p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex gap-2">
              <dt className="shrink-0 text-muted">Where</dt>
              <dd className="text-ink">{item.area}</dd>
            </div>
            {item.availability ? (
              <div className="flex gap-2">
                <dt className="shrink-0 text-muted">Times you offered</dt>
                <dd className="text-ink">{describeAvailability(item.availability)}</dd>
              </div>
            ) : null}
          </dl>
          {item.photos.length ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {item.photos.map((p) => (
                <li key={p.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route */}
                  <img src={p.url} alt={p.name} className="size-24 rounded-lg border border-line object-cover" />
                </li>
              ))}
            </ul>
          ) : null}
          {item.completionPhotos.length ? (
            <>
              <h3 className="mt-5 text-sm font-semibold">Photos of the finished work</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {item.completionPhotos.map((p) => (
                  <li key={p.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route */}
                    <img src={p.url} alt={p.name} className="size-24 rounded-lg border border-line object-cover" />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Panel>

        <Panel className="p-4 sm:p-5">
          <h2 className="text-base font-semibold">Updates</h2>
          <ul className="mt-3 space-y-4">
            {updates.map((e) => {
              const mine = e.author === s.me.name || e.author === home.tenantName;
              return (
                <li key={e.id}>
                  {e.kind === "message" ? (
                    <div className={clsx("max-w-[88%] rounded-lg px-3.5 py-2.5 text-[15px] text-ink", mine ? "ml-auto bg-accent-tint" : "bg-canvas")}>
                      <p className="whitespace-pre-line">{e.text}</p>
                      <p className="mt-1 text-[13px] text-muted">
                        {mine ? "You" : e.author}, {formatShort(e.at)} at {formatTime(e.at)}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[15px] text-ink">
                      {e.text}
                      <span className="block text-[13px] text-muted">
                        {formatShort(e.at)} at {formatTime(e.at)}
                      </span>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <form
            className="mt-5 border-t border-line pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              void run(async () => {
                if (await act("message", item.id, text.trim())) setText("");
              });
            }}
          >
            <label htmlFor="tenant-message" className="mb-1.5 block text-sm font-medium text-ink">
              Send a message
            </label>
            <Textarea id="tenant-message" className="min-h-20! text-base!" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" variant="primary" className="mt-2.5 h-11! w-full sm:w-auto" disabled={!text.trim() || busy}>
              Send message
            </Button>
          </form>
        </Panel>
      </div>
    </>
  );
}

/** The booked visit, with a reply the landlord sees on the case. */
function VisitCard({ item }: { item: MaintenanceCase }) {
  const { s, act } = useTenant();
  const [busy, run] = useBusy();
  const [changing, setChanging] = useState(false);
  const visit = bookedVisit(item);
  if (!visit || !isOpen(item)) return null;
  const contractor = contractorOf(s, visit.contractorId);
  return (
    <div className="rounded-lg border border-accent-soft bg-accent-tint px-4 py-4">
      <div className="flex items-start gap-4">
        <CalendarDays className="mt-0.5 size-5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden />
        <div>
          <h2 className="font-semibold">{formatLong(visit.date)}</h2>
          <p className="text-[15px]">Arriving {visit.window}</p>
          {contractor ? (
            <p className="mt-1.5 text-sm">
              {contractor.name}, {contractor.company}
            </p>
          ) : null}
        </div>
      </div>
      {visit.tenantConfirmed ? (
        <p className="mt-4 flex items-center gap-2 text-[15px] font-medium text-ok">
          <CircleCheck className="size-5" aria-hidden />
          You confirmed this time
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Button variant="primary" className="h-11!" disabled={busy} onClick={() => void run(() => act("confirmVisit", item.id))}>
            This time works
          </Button>
          <Button className="h-11!" onClick={() => setChanging(true)}>
            I can&apos;t make it
          </Button>
        </div>
      )}
      {changing ? <NewTimes item={item} onClose={() => setChanging(false)} /> : null}
    </div>
  );
}

function NewTimes({ item, onClose }: { item: MaintenanceCase; onClose: () => void }) {
  const { s, act } = useTenant();
  const [busy, run] = useBusy();
  const [times, setTimes] = useState<Availability>(NO_TIMES);
  return (
    <Modal
      title="When could you do instead?"
      description="The visit stays booked until your landlord changes it."
      size="sm"
      onClose={onClose}
      footer={
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={!hasTimes(times) || busy}
          onClick={() =>
            void run(async () => {
              if (await act("offerTimes", item.id, times)) onClose();
            })
          }
        >
          Send these times
        </Button>
      }
    >
      <AvailabilityPicker now={s.now} value={times} onChange={setTimes} />
    </Modal>
  );
}

function Feedback({ item }: { item: MaintenanceCase }) {
  const { act } = useTenant();
  const [busy, run] = useBusy();
  const [telling, setTelling] = useState(false);
  const [text, setText] = useState("");
  if (item.tenantFeedback === "fixed") {
    return (
      <p className="flex items-center gap-2.5 rounded-lg bg-ok-tint px-4 py-3.5 text-[15px] text-ok">
        <CircleCheck className="size-5 shrink-0" aria-hidden />
        Thanks. You told us this is fixed.
      </p>
    );
  }
  return (
    <Panel className="p-4 sm:p-5">
      <h2 className="text-base font-semibold">Is it fixed?</h2>
      <p className="mt-1 text-[15px]">If it still needs work, your landlord will reopen the report.</p>
      {telling ? (
        <form
          className="mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) void run(() => act("feedback", item.id, false, text.trim()));
          }}
        >
          <label htmlFor="still-wrong" className="mb-1.5 block text-sm font-medium text-ink">
            What is still wrong?
          </label>
          <Textarea id="still-wrong" className="min-h-20! text-base!" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <Button className="h-11!" onClick={() => setTelling(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" className="h-11!" disabled={!text.trim() || busy}>
              Reopen report
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Button variant="primary" className="h-11!" disabled={busy} onClick={() => void run(() => act("feedback", item.id, true, undefined))}>
            Yes, it&apos;s fixed
          </Button>
          <Button className="h-11!" onClick={() => setTelling(true)}>
            No, not yet
          </Button>
        </div>
      )}
    </Panel>
  );
}
