"use client";

import clsx from "clsx";
import { ArrowLeft, CalendarDays, Check, FileQuestion } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { EmptyState, Panel } from "@/components/ui/panel";
import { useActions, useDemo } from "@/lib/demo-context";
import { formatDate, formatLong, formatShort, formatTime } from "@/lib/format";
import { contractorOf, isOpen, tenantStage, TENANT_STAGES } from "@/lib/selectors";
import { useTenantHome } from "./tenant-shell";

export function TenantReport() {
  const { id } = useParams<{ id: string }>();
  const s = useDemo();
  const home = useTenantHome();
  const actions = useActions();
  const [text, setText] = useState("");
  const item = s.cases.find((c) => c.id === id && c.propertyId === home?.id);

  if (!item || !home) {
    return (
      <Panel>
        <EmptyState icon={FileQuestion} title="We can't find that report" body="It may belong to another demo tenant, or it was cleared when the page was refreshed." action={<ButtonLink href="/tenant">Back to my home</ButtonLink>} />
      </Panel>
    );
  }

  const stage = tenantStage(item.status);
  const contractor = contractorOf(s, item.visit?.contractorId);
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
        {item.visit && isOpen(item) ? (
          <div className="flex items-start gap-4 rounded-lg border border-accent-soft bg-accent-tint px-4 py-4">
            <CalendarDays className="mt-0.5 size-5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden />
            <div>
              <h2 className="font-semibold">{formatLong(item.visit.date)}</h2>
              <p className="text-[15px]">Arriving {item.visit.window}</p>
              {contractor ? (
                <p className="mt-1.5 text-sm">
                  {contractor.name}, {contractor.company}
                  <br />
                  {contractor.phone}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        <Panel className="p-4 sm:p-5">
          <h2 className="text-base font-semibold">Progress</h2>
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
                  <span className="sr-only">{done ? "done" : now ? "current step" : "not started"}</span>
                </li>
              );
            })}
          </ol>
        </Panel>

        <Panel className="p-4 sm:p-5">
          <h2 className="text-base font-semibold">What you told us</h2>
          <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-line text-ink">{item.description}</p>
          {item.photos.length ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {item.photos.map((p) => (
                <li key={p.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                  <img src={p.url} alt={p.name} className="size-24 rounded-lg border border-line object-cover" />
                </li>
              ))}
            </ul>
          ) : null}
        </Panel>

        <Panel className="p-4 sm:p-5">
          <h2 className="text-base font-semibold">Updates</h2>
          <ul className="mt-3 space-y-4">
            {updates.map((e) => {
              const mine = e.author === home.tenantName;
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
              actions.addNote(item.id, text.trim(), true, home.tenantName);
              setText("");
            }}
          >
            <label htmlFor="tenant-message" className="mb-1.5 block text-sm font-medium text-ink">
              Send a message
            </label>
            <Textarea id="tenant-message" className="min-h-20! text-base!" value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" variant="primary" className="mt-2.5 h-11! w-full sm:w-auto" disabled={!text.trim()}>
              Send message
            </Button>
          </form>
        </Panel>
      </div>
    </>
  );
}
