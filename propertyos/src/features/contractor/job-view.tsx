"use client";

import clsx from "clsx";
import { ArrowLeft, Camera, CircleCheck, FileText, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type ReactNode } from "react";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormModal } from "@/components/ui/form-modal";
import { Modal } from "@/components/ui/modal";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { PhotoPicker } from "@/components/ui/photo-picker";
import { Badge, PriorityLabel, StatusLabel } from "@/components/ui/status";
import { addDays, formatDate, formatLong, formatShort, formatTime, isoDate, money } from "@/lib/format";
import { describeAvailability, invoiceState } from "@/lib/selectors";
import { VISIT_WINDOWS, type Photo } from "@/lib/types";
import { PHOTO_TYPES, useUpload } from "@/lib/upload";
import { useBusy } from "@/lib/use-busy";
import type { Job } from "@/server/actions/contractor";
import { jobVisit } from "./jobs-list";
import { useJobAction } from "./use-job";

type Open = "decline" | "price" | "times" | "finish";
const READY = ["Approved", "Scheduled", "In progress"];

export function JobView({ job, now, me }: { job: Job; now: string; me: string }) {
  const act = useJobAction(job.key);
  const [busy, run] = useBusy();
  const [open, setOpen] = useState<Open>();
  const [photo, setPhoto] = useState<Photo>();
  const visit = jobVisit(job);
  const pending = job.quotes.find((q) => q.status === "Pending");
  const approved = job.quotes.find((q) => q.status === "Approved");
  const live = job.status !== "Completed";
  const ready = READY.includes(job.status);
  const close = () => setOpen(undefined);

  let text: string;
  let buttons: ReactNode = null;
  if (!job.accepted) {
    text = "Can you take this job? You will see the full address and who lives there once you accept.";
    buttons = (
      <>
        <Button variant="primary" size="lg" disabled={busy} onClick={() => void run(() => act("accept"))}>
          Accept the job
        </Button>
        <Button size="lg" onClick={() => setOpen("decline")}>
          I can&apos;t take it
        </Button>
      </>
    );
  } else if (!live) {
    text = job.invoices.length ? "This job is finished." : "This job is finished. Send your invoice when you are ready.";
  } else if (ready) {
    text = visit ? `You are booked for ${formatLong(visit.date)}, ${visit.window}.` : job.status === "In progress" ? "Work is under way." : job.proposedTimes?.length ? "The landlord has your suggested times and will choose one." : "This job is approved. Suggest when you can come.";
    buttons = (
      <>
        {job.status === "In progress" ? null : visit ? (
          <Button size="lg" variant="primary" disabled={busy} onClick={() => void run(() => act("start"))}>
            Start work
          </Button>
        ) : (
          <Button size="lg" variant={job.proposedTimes?.length ? "secondary" : "primary"} onClick={() => setOpen("times")}>
            {job.proposedTimes?.length ? "Suggest other times" : "Suggest times"}
          </Button>
        )}
        <Button size="lg" variant={job.status === "In progress" ? "primary" : "secondary"} onClick={() => setOpen("finish")}>
          Finish the job
        </Button>
      </>
    );
  } else if (pending) {
    text = `You quoted ${money(pending.amount)}. The landlord has not decided yet.`;
    buttons = (
      <>
        <Button size="lg" onClick={() => setOpen("price")}>
          Change my price
        </Button>
        <Button size="lg" variant="ghost" disabled={busy} onClick={() => void run(() => act("withdrawQuote", pending.id))}>
          Withdraw it
        </Button>
      </>
    );
  } else {
    text = "Send the landlord your price. They need to approve it before you start.";
    buttons = (
      <Button size="lg" variant="primary" onClick={() => setOpen("price")}>
        Send a price
      </Button>
    );
  }

  return (
    <>
      <Link href="/contractor" className="mb-3 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden />
        Jobs
      </Link>
      <h1 className="text-2xl font-semibold tracking-[-0.01em]">{job.title}</h1>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <StatusLabel status={job.status} />
        <PriorityLabel priority={job.priority} />
        <span className="text-muted">
          {job.ref}, from {job.landlord}
        </span>
      </p>

      <section aria-label="What to do next" className="mt-5 rounded-lg border border-accent-soft bg-accent-tint p-4 sm:p-5">
        <p className="text-[15px] text-ink">{text}</p>
        {buttons ? <div className="mt-3.5 flex flex-wrap gap-2.5">{buttons}</div> : null}
        {live && job.accepted && !ready ? (
          <button type="button" className="mt-3 text-sm font-medium text-muted hover:text-ink hover:underline" onClick={() => setOpen("decline")}>
            I can no longer take this job
          </button>
        ) : null}
      </section>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <Panel>
            <PanelHeader title="The problem" />
            <div className="px-4 pb-5 sm:px-5">
              <p className="text-[15px] leading-relaxed whitespace-pre-line text-ink">{job.description}</p>
              <p className="mt-2 text-sm text-muted">
                {job.category}, {job.area.toLowerCase()}
              </p>
              <Photos photos={job.photos} onOpen={setPhoto} />
            </div>
          </Panel>
          {job.accepted ? <Finished job={job} onOpen={setPhoto} /> : null}
          {job.accepted && (ready || !live) ? <Invoices job={job} now={now} /> : null}
          <Messages job={job} me={me} />
        </div>
        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Where and when" />
            <dl className="space-y-3 px-4 pb-5 text-sm sm:px-5">
              <Row label={job.accepted ? "Address" : "Area"}>
                {job.accepted ? (
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(job.place)}`} target="_blank" rel="noreferrer noopener" className="text-accent hover:underline">
                    {job.place}
                  </a>
                ) : (
                  job.place
                )}
              </Row>
              {job.tenant ? (
                <Row label="Tenant">
                  {job.tenant.name}
                  {job.tenant.phone ? (
                    <a href={`tel:${job.tenant.phone.replace(/\s/g, "")}`} className="block text-accent hover:underline">
                      {job.tenant.phone}
                    </a>
                  ) : null}
                </Row>
              ) : null}
              <Row label="Tenant can do">{job.availability ? describeAvailability(job.availability) : "Not said yet"}</Row>
              <Row label="Visit">
                {visit ? `${formatLong(visit.date)}, ${visit.window}` : "Not booked"}
                {visit ? <span className="mt-0.5 block text-[13px] text-muted">{visit.needsNewTime ? "The tenant has asked for another time" : visit.tenantConfirmed ? "Confirmed by the tenant" : "Not confirmed by the tenant yet"}</span> : null}
              </Row>
              {job.proposedTimes?.length ? <Row label="Times you suggested">{job.proposedTimes.map((t) => `${formatShort(t.date)}, ${t.window}`).join("; ")}</Row> : null}
              {ready && visit ? (
                <Button size="sm" onClick={() => setOpen("times")}>
                  Suggest another time
                </Button>
              ) : null}
            </dl>
          </Panel>
          {job.quotes.length ? (
            <Panel>
              <PanelHeader title="Your prices" />
              <ul className="divide-y divide-line px-4 pb-3 text-sm sm:px-5">
                {[...job.quotes].reverse().map((q) => (
                  <li key={q.id} className="flex items-start justify-between gap-3 py-2.5">
                    <span>
                      <span className="block font-medium text-ink tabular-nums">{money(q.amount)}</span>
                      <span className="block text-[13px] text-muted">
                        {formatDate(q.receivedAt)}
                        {q.notes ? `. ${q.notes}` : ""}
                      </span>
                    </span>
                    <Badge tone={q.status === "Approved" ? "ok" : q.status === "Pending" ? "accent" : "neutral"}>{q.status}</Badge>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
          {job.documents.length ? (
            <Panel>
              <PanelHeader title="Shared documents" />
              <ul className="divide-y divide-line px-4 pb-3 text-sm sm:px-5">
                {job.documents.map((d) => (
                  <li key={d.id} className="flex items-center gap-2.5 py-2.5">
                    <FileText className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
                    {d.url ? (
                      <a href={d.url} download className="min-w-0 truncate text-accent hover:underline">
                        {d.name}
                      </a>
                    ) : (
                      d.name
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
      </div>

      {open === "decline" ? <Decline job={job} onClose={close} /> : null}
      {open === "price" ? <Price job={job} current={pending?.amount ?? approved?.amount} onClose={close} /> : null}
      {open === "times" ? <Times job={job} now={now} onClose={close} /> : null}
      {open === "finish" ? <Finish job={job} onClose={close} /> : null}
      {photo ? (
        <Modal title="Photo" description={photo.name} size="lg" onClose={() => setPhoto(undefined)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route */}
          <img src={photo.url} alt={`Larger view of ${photo.name}`} className="mx-auto max-h-[70dvh] rounded-md" />
        </Modal>
      ) : null}
    </>
  );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-[13px] text-muted">{label}</dt>
    <dd className="mt-0.5 break-words text-ink">{children}</dd>
  </div>
);

function Photos({ photos, onOpen }: { photos: Photo[]; onOpen: (p: Photo) => void }) {
  if (!photos.length) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {photos.map((p) => (
        <li key={p.id}>
          <button type="button" onClick={() => onOpen(p)} className="block cursor-zoom-in overflow-hidden rounded-md border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route */}
            <img src={p.url} alt={`Photo: ${p.name}`} loading="lazy" className="h-24 w-32 object-cover" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Finished({ job, onOpen }: { job: Job; onOpen: (p: Photo) => void }) {
  const upload = useUpload();
  const router = useRouter();
  const [busy, run] = useBusy();
  const input = useRef<HTMLInputElement>(null);
  if (!["In progress", "Completed"].includes(job.status)) return null;
  return (
    <Panel>
      <PanelHeader
        title="Photos of the finished work"
        description="The landlord and the tenant can see these"
        action={
          <Button size="sm" disabled={busy} onClick={() => input.current?.click()}>
            <Camera className="size-4" aria-hidden />
            {busy ? "Adding" : "Add"}
          </Button>
        }
      />
      <div className="px-4 pb-5 sm:px-5">{job.completionPhotos.length ? <Photos photos={job.completionPhotos} onOpen={onOpen} /> : <p className="text-sm text-muted">None added yet.</p>}</div>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept={PHOTO_TYPES}
        aria-label="Add photos of the finished work"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          void run(async () => {
            for (const f of files) if (!(await upload(f, { purpose: "completion_photo", case: job.key }))) break;
            router.refresh();
          });
        }}
      />
    </Panel>
  );
}

function Invoices({ job, now }: { job: Job; now: string }) {
  return (
    <Panel>
      <PanelHeader
        title="Invoices"
        action={
          <ButtonLink size="sm" variant={job.status === "Completed" && !job.invoices.length ? "primary" : "secondary"} href={`/contractor/invoices/new?job=${job.key}`}>
            <Plus className="size-4" aria-hidden />
            New invoice
          </ButtonLink>
        }
      />
      {job.invoices.length ? (
        <ul className="divide-y divide-line border-t border-line">
          {job.invoices.map((i) => (
            <li key={i.id}>
              <Link href={`/contractor/invoices/${i.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
                <span>
                  <span className="block font-medium text-ink">{i.number}</span>
                  <span className="block text-[13px] text-muted">Due {formatDate(i.dueAt)}</span>
                </span>
                <span className="flex items-center gap-3">
                  <Badge tone={i.status === "Paid" ? "ok" : i.status === "Rejected" ? "danger" : i.status === "Draft" ? "warn" : "neutral"}>{invoiceState(i, now)}</Badge>
                  <span className="font-medium text-ink tabular-nums">{money(i.amount)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 pb-5 text-sm text-muted sm:px-5">None yet.</p>
      )}
    </Panel>
  );
}

function Messages({ job, me }: { job: Job; me: string }) {
  const act = useJobAction(job.key);
  const [busy, run] = useBusy();
  const id = useId();
  const [text, setText] = useState("");
  const list = [...job.events].reverse();
  return (
    <Panel>
      <PanelHeader title="Messages and history" description={`Between you and ${job.landlord}. The tenant can't see this.`} />
      <form
        className="border-b border-line px-4 pb-4 sm:px-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          void run(async () => {
            if (await act("message", text.trim())) setText("");
          });
        }}
      >
        <label htmlFor={id} className="sr-only">
          Message to {job.landlord}
        </label>
        <Textarea id={id} className="min-h-18!" maxLength={2000} placeholder={`Write to ${job.landlord}`} value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" variant="primary" className="mt-2" disabled={busy || !text.trim()}>
          Send message
        </Button>
      </form>
      <ol className="space-y-4 px-4 py-4 sm:px-5">
        {list.map((e) => (
          <li key={e.id} className="text-sm">
            {e.kind === "message" ? (
              <div className={clsx("max-w-[88%] rounded-lg px-3.5 py-2.5 text-ink", e.author === me ? "ml-auto bg-accent-tint" : "bg-canvas")}>
                <p className="whitespace-pre-line">{e.text}</p>
                <p className="mt-1 text-[13px] text-muted">
                  {e.author}, {formatShort(e.at)} at {formatTime(e.at)}
                </p>
              </div>
            ) : (
              <p className="text-ink">
                {e.text}
                <span className="block text-[13px] text-muted">
                  {formatShort(e.at)} at {formatTime(e.at)}
                </span>
              </p>
            )}
          </li>
        ))}
        {!list.length ? <li className="text-sm text-muted">Nothing yet.</li> : null}
      </ol>
    </Panel>
  );
}

function Decline({ job, onClose }: { job: Job; onClose: () => void }) {
  const act = useJobAction(job.key);
  const router = useRouter();
  const [reason, setReason] = useState("");
  return (
    <FormModal
      title="Turn this job down?"
      description={job.title}
      button="Turn it down"
      danger
      onClose={onClose}
      onSubmit={async () => {
        const done = await act("decline", reason.trim() || undefined);
        if (done) router.push("/contractor");
        return done;
      }}
    >
      <p className="text-sm">The landlord will choose someone else, and you won&apos;t see this job any more.</p>
      <Field label="Reason" optional>
        {(p) => <Input {...p} value={reason} maxLength={300} placeholder="Fully booked this month" onChange={(e) => setReason(e.target.value)} />}
      </Field>
    </FormModal>
  );
}

function Price({ job, current, onClose }: { job: Job; current?: number; onClose: () => void }) {
  const act = useJobAction(job.key);
  const [amount, setAmount] = useState(current ? String(current) : "");
  const [notes, setNotes] = useState("");
  const good = Number(amount) > 0;
  return (
    <FormModal title={current ? "Change your price" : "Send a price"} description={job.title} button="Send price" disabled={!good} onClose={onClose} onSubmit={() => act("sendQuote", Number(amount), notes.trim() || undefined)}>
      <Field label="Price in pounds" hint="The total the landlord will pay, including any VAT.">
        {(p) => <Input {...p} inputMode="decimal" value={amount} placeholder="180" onChange={(e) => setAmount(e.target.value)} />}
      </Field>
      <Field label="What it covers" optional>
        {(p) => <Textarea {...p} value={notes} maxLength={1000} placeholder="New cartridge, fitting and testing. About two hours." onChange={(e) => setNotes(e.target.value)} />}
      </Field>
    </FormModal>
  );
}

function Times({ job, now, onClose }: { job: Job; now: string; onClose: () => void }) {
  const act = useJobAction(job.key);
  const today = isoDate(now);
  const [list, setList] = useState([{ key: 0, date: isoDate(addDays(now, 1)), window: VISIT_WINDOWS[0] as (typeof VISIT_WINDOWS)[number] }]);
  const bad = list.some((t) => !t.date || t.date < today);
  return (
    <FormModal title="When could you come?" description={job.availability ? `Tenant: ${describeAvailability(job.availability)}` : undefined} button="Send times" disabled={bad} onClose={onClose} onSubmit={() => act("proposeTimes", list.map(({ date, window }) => ({ date, window })))}>
      <ul className="space-y-3">
        {list.map((t, i) => (
          <li key={t.key} className="flex items-end gap-2">
            <Field label={`Day ${i + 1}`} className="min-w-0 flex-1">
              {(p) => <Input {...p} type="date" min={today} value={t.date} onChange={(e) => setList(list.map((x) => (x === t ? { ...x, date: e.target.value } : x)))} />}
            </Field>
            <Field label="Arriving" className="min-w-0 flex-1">
              {(p) => (
                <Select {...p} value={t.window} onChange={(e) => setList(list.map((x) => (x === t ? { ...x, window: e.target.value as typeof t.window } : x)))}>
                  {VISIT_WINDOWS.map((w) => (
                    <option key={w}>{w}</option>
                  ))}
                </Select>
              )}
            </Field>
            {list.length > 1 ? (
              <IconButton label={`Remove day ${i + 1}`} onClick={() => setList(list.filter((x) => x !== t))}>
                <X className="size-4" />
              </IconButton>
            ) : null}
          </li>
        ))}
      </ul>
      {list.length < 6 ? (
        <Button size="sm" onClick={() => setList([...list, { ...list.at(-1)!, key: list.at(-1)!.key + 1, date: isoDate(addDays(`${list.at(-1)!.date || today}T12:00:00Z`, 1)) }])}>
          <Plus className="size-4" aria-hidden />
          Add another time
        </Button>
      ) : null}
      <p className="text-[13px] text-muted">The landlord picks one. Nothing is booked until they do.</p>
    </FormModal>
  );
}

function Finish({ job, onClose }: { job: Job; onClose: () => void }) {
  const act = useJobAction(job.key);
  const upload = useUpload();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  return (
    <FormModal
      title="Finish the job"
      description={job.title}
      button="Mark as finished"
      onClose={onClose}
      onSubmit={async () => {
        // The job has to be under way or finished before photos can be added, so it is finished first.
        const done = await act("complete", note.trim() || undefined);
        if (!done) return undefined;
        for (const f of photos) await upload(f, { purpose: "completion_photo", case: job.key });
        router.refresh();
        return done;
      }}
    >
      <Field label="What you did" optional hint="The landlord sees this. The tenant is told the repair is finished.">
        {(p) => <Textarea {...p} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <PhotoPicker files={photos} onChange={setPhotos} label="Add photos" />
      <p className="flex items-start gap-2 text-[13px] text-muted">
        <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        You can send your invoice straight afterwards.
      </p>
    </FormModal>
  );
}

