"use client";

import clsx from "clsx";
import { ChevronRight, CircleCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Segmented } from "@/components/ui/form";
import { EmptyState, Panel, PanelHeader } from "@/components/ui/panel";
import { InvoiceModal, QuoteModal, VisitModal } from "@/features/maintenance/case-modals";
import { useActions, useCan, useWorkspace } from "@/lib/workspace";
import { plural } from "@/lib/format";
import { tasks, type Task } from "@/lib/tasks";
import type { MaintenanceCase } from "@/lib/types";

const FORMS = { visit: VisitModal, invoice: InvoiceModal, quote: QuoteModal };
const SHORT = 6;

/** Everything that needs the landlord, with the decision on the row, and everything that is with someone else. */
export function WorkQueue() {
  const s = useWorkspace();
  const [view, setView] = useState<"you" | "others">("you");
  const [all, setAll] = useState(false);
  const [form, setForm] = useState<{ kind: keyof typeof FORMS; item: MaintenanceCase }>();
  const { needsYou, waiting } = tasks(s);
  const list = all ? needsYou : needsYou.slice(0, SHORT);
  const Form = form && FORMS[form.kind];

  return (
    <Panel className="overflow-hidden">
      <PanelHeader
        title={view === "you" ? "Needs you" : "With other people"}
        description={view === "you" ? (
            <>
              Most pressing first. <Sparkles className="inline size-3.5 text-accent" aria-hidden /> marks a suggestion for you to check
            </>
          ) : "Nothing to do here until they get back to you"}
        action={
          <Segmented
            label="Work list"
            value={view}
            onChange={setView}
            options={[
              { value: "you", label: `Needs you ${needsYou.length}` },
              { value: "others", label: `Waiting ${waiting.length}` },
            ]}
          />
        }
      />
      {view === "others" ? (
        <ul aria-label="With other people" className="divide-y divide-line border-t border-line">
          {waiting.map((w) => (
            <li key={w.id}>
              <Link href={w.href} className="flex items-center gap-4 px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
                <span className="min-w-0 flex-1 sm:grid sm:grid-cols-2 sm:items-center sm:gap-4">
                  <span className="block min-w-0">
                    <span className="block text-sm font-medium text-ink">{w.title}</span>
                    <span className="block text-[13px] text-muted">{w.place}</span>
                  </span>
                  <span className="mt-1 block text-[13px] sm:mt-0">{w.detail}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
          {!waiting.length ? <li className="px-5 py-8 text-center text-sm text-muted">You are not waiting on anyone.</li> : null}
        </ul>
      ) : (
        <>
          <ul aria-label="Needs you" className="divide-y divide-line border-t border-line">
            {list.map((t) => (
              <Row key={t.id} task={t} onForm={(kind) => t.item && setForm({ kind, item: t.item })} />
            ))}
          </ul>
          {!needsYou.length ? (
            <EmptyState icon={CircleCheck} title="You're up to date" body={waiting.length ? `${plural(waiting.length, "thing is", "things are")} with other people. You will see them here when it is your turn.` : "Nothing is waiting on you or anyone else."} />
          ) : null}
          {needsYou.length > SHORT ? (
            <div className="border-t border-line px-4 py-2 sm:px-5">
              <Button size="sm" variant="ghost" className="-ml-3" onClick={() => setAll(!all)}>
                {all ? "Show fewer" : `Show ${needsYou.length - SHORT} more`}
              </Button>
            </div>
          ) : null}
        </>
      )}
      {form && Form ? <Form item={form.item} onClose={() => setForm(undefined)} /> : null}
    </Panel>
  );
}

const DOT = { danger: "bg-danger-mark", warn: "bg-warn-mark", accent: "bg-navy-300" };
const URGENCY = { danger: "Pressing. ", warn: "", accent: "" };

function Row({ task: t, onForm }: { task: Task; onForm: (kind: keyof typeof FORMS) => void }) {
  const actions = useActions();
  const canWork = useCan("work");
  const canSpend = useCan("spend");
  const buttons = t.buttons.filter((b) => (b.spend ? canSpend : canWork));
  return (
    <li className="enter-rise gap-x-6 px-4 py-3.5 sm:px-5 md:flex md:items-center md:justify-between">
      <div className="flex min-w-0 gap-3">
        <span className={clsx("mt-[7px] size-2 shrink-0 rounded-full", DOT[t.tone])} aria-hidden />
        <div className="min-w-0">
          <Link href={t.href} className="block text-sm leading-snug font-medium text-ink hover:text-accent hover:underline">
            <span className="sr-only">{URGENCY[t.tone]}</span>
            {t.title}
          </Link>
          <p className="mt-0.5 text-[13px] leading-snug text-muted">
            <span className="text-body">{t.place}.</span> {t.detail}
          </p>
          {t.hint ? (
            <p className="mt-1 flex items-start gap-1.5 text-[13px] leading-snug text-body">
              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
              {t.hint}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex shrink-0 flex-wrap gap-2 pl-5 md:mt-0 md:flex-row-reverse md:pl-0">
        {buttons.map((b, i) => (
          <Button key={b.label} size="sm" variant={i ? "ghost" : "secondary"} aria-label={`${b.label}: ${t.title}`} onClick={() => (b.run ? void b.run(actions) : b.open && onForm(b.open))}>
            {b.label}
          </Button>
        ))}
        {!buttons.length ? (
          <ButtonLink size="sm" href={t.href} aria-label={`Open: ${t.title}`}>
            Open
          </ButtonLink>
        ) : null}
      </div>
    </li>
  );
}
