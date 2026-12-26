"use client";

import clsx from "clsx";
import { ArrowRight, Check, CircleCheck, Pause, Play, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Button, ButtonLink } from "@/components/ui/button";
import { Badge, PriorityLabel, StatusLabel } from "@/components/ui/status";
import type { CaseStatus } from "@/lib/types";

/**
 * One repair the visitor can play from both sides. `step` is the only state: everything on both screens follows from it.
 * It mirrors the real case steps, in a shortened form.
 */
type Side = "tenant" | "landlord";

const STEPS: { side: Side; prompt: string; action?: string }[] = [
  { side: "tenant", prompt: "You're Amelia. There's water coming through your ceiling.", action: "Send report" },
  { side: "landlord", prompt: "Now you're the landlord. The report is already sorted.", action: "Ask Halewright Plumbing" },
  { side: "landlord", prompt: "The price is in, next to your own estimate.", action: "Approve £310" },
  { side: "tenant", prompt: "Back to Amelia. The plumber can come tomorrow.", action: "This time works" },
  { side: "landlord", prompt: "Everyone has the same time. The plumber has been.", action: "Mark repair completed" },
  { side: "tenant", prompt: "Amelia gets the last word.", action: "Yes, it's fixed" },
  { side: "landlord", prompt: "Done. The cost is filed against the property." },
];
const LAST = STEPS.length - 1;

const HISTORY = [
  "Amelia reported a problem",
  "Halewright Plumbing asked for a price",
  "£310 quotation approved",
  "Amelia confirmed tomorrow, 08:00 to 10:00",
  "Repair completed",
  "Amelia says it is fixed",
];
const STATUS: CaseStatus[] = ["New", "New", "Awaiting quotation", "Approved", "Scheduled", "Completed", "Completed"];
const STAGE = ["", "Your landlord is reading your report", "A price is being agreed", "A visit has been offered", "Visit confirmed", "Repair finished", "Fixed"];

export function TryRepair() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const byHand = useRef(false);
  const now = STEPS[step];

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      setStep(step + 1);
      if (step + 1 === LAST) setPlaying(false);
    }, 2400);
    return () => clearTimeout(timer);
  }, [playing, step]);

  // Each press removes the button that was pressed, so move keyboard focus to the next one.
  useEffect(() => {
    if (!byHand.current) return;
    byHand.current = false;
    [...(root.current?.querySelectorAll<HTMLElement>("[data-next]") ?? [])].find((el) => el.offsetParent)?.focus({ preventScroll: true });
  }, [step]);

  const go = (to: number) => {
    byHand.current = true;
    setPlaying(false);
    setStep(to);
  };
  const act = (side: Side) =>
    now.side === side && now.action ? (
      <Button data-next variant="primary" size="lg" className="w-full" onClick={() => go(step + 1)}>
        {now.action}
      </Button>
    ) : null;

  return (
    <div ref={root}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-h-14">
          <p className="text-[13px] text-navy-300 tabular-nums">
            {step === LAST ? "Finished" : `Step ${step + 1} of ${LAST}`}
          </p>
          <p aria-live="polite" className="mt-1 text-xl leading-7 font-semibold text-white">
            {now.prompt}
          </p>
        </div>
        {step === LAST ? (
          <Button variant="outline-light" onClick={() => go(0)}>
            <RotateCcw className="size-4" aria-hidden />
            Play again
          </Button>
        ) : (
          <Button variant="outline-light" onClick={() => setPlaying(!playing)}>
            {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
            {playing ? "Pause" : "Play it for me"}
          </Button>
        )}
      </div>
      <div className="mt-5 flex gap-1" aria-hidden>
        {STEPS.slice(0, LAST).map((x, i) => (
          <span key={x.prompt} className={clsx("h-1 flex-1 rounded-full transition-colors duration-300", i < step ? "bg-accent" : "bg-navy-700")} />
        ))}
      </div>

      <div className="mt-8 grid items-stretch gap-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-10">
        <Phone step={step} active={now.side === "tenant"}>
          {act("tenant")}
        </Phone>
        <Desk step={step} active={now.side === "landlord"}>
          {act("landlord")}
        </Desk>
      </div>
    </div>
  );
}

/** On a phone only the side whose turn it is shows. */
const frame = (active: boolean) =>
  clsx("overflow-hidden bg-canvas text-body transition-shadow duration-300", active ? "ring-3 ring-accent" : "ring-1 ring-navy-700 max-lg:hidden");

function Phone({ step, active, children }: { step: number; active: boolean; children: ReactNode }) {
  return (
    <section aria-label="Tenant's phone" className={clsx("mx-auto flex min-h-[420px] w-full max-w-[340px] flex-col rounded-[28px] lg:max-w-none", frame(active))}>
      <header className="flex items-center gap-2.5 border-b border-line bg-surface px-5 pt-5 pb-3.5">
        <LogoMark />
        <span className="text-[15px] font-semibold text-ink">My home</span>
        <span className="ml-auto text-[13px] text-muted">Amelia</span>
      </header>
      <div key={step} className="enter-rise flex flex-1 flex-col px-5 pt-5 pb-6">
        {step === 0 ? (
          <>
            <p className="text-lg font-semibold text-ink">What has happened?</p>
            <p className="mt-3 rounded-lg border border-line-strong bg-surface px-3.5 py-3 text-[15px] leading-relaxed text-ink">Water is dripping through the kitchen ceiling, right under the bathroom. I can be home tomorrow morning.</p>
            <p className="mt-3 text-[13px] text-muted">Kitchen, 1 photo</p>
          </>
        ) : (
          <>
            <p className="text-lg font-semibold text-ink">Kitchen ceiling leak</p>
            <p className="mt-1 text-[15px]">{STAGE[step]}</p>
            <ol className="mt-5 flex gap-1" aria-hidden>
              {[1, 2, 3, 4, 5].map((n) => (
                <li key={n} className={clsx("h-1.5 flex-1 rounded-full", n <= Math.min(step, 5) ? "bg-accent" : "bg-line-strong")} />
              ))}
            </ol>
            {step === 3 || step === 4 ? (
              <div className="mt-5 rounded-lg border border-accent-soft bg-accent-tint px-4 py-3.5">
                <p className="font-semibold text-ink">Tomorrow, 08:00 to 10:00</p>
                <p className="mt-0.5 text-sm">Martin Hale, Halewright Plumbing</p>
                {step === 4 ? (
                  <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-ok">
                    <Check className="size-4" aria-hidden />
                    You confirmed this time
                  </p>
                ) : null}
              </div>
            ) : null}
            {step === 5 ? <p className="mt-5 text-lg font-semibold text-ink">Is it fixed?</p> : null}
            {step === 6 ? (
              <p className="mt-5 flex items-center gap-2 rounded-lg bg-ok-tint px-4 py-3.5 text-[15px] text-ok">
                <CircleCheck className="size-5 shrink-0" aria-hidden />
                Thanks for letting us know
              </p>
            ) : null}
          </>
        )}
        <div className="mt-auto pt-6">{children}</div>
      </div>
    </section>
  );
}

function Desk({ step, active, children }: { step: number; active: boolean; children: ReactNode }) {
  return (
    <section aria-label="Landlord's screen" className={clsx("flex min-h-[420px] flex-col rounded-xl", frame(active))}>
      <header className="flex items-center justify-between gap-4 border-b border-line bg-surface px-5 py-3.5 sm:px-6">
        {step === 0 ? (
          <p className="text-[15px] font-semibold text-ink">Maintenance</p>
        ) : (
          <div>
            <p className="text-[15px] font-semibold text-ink">Kitchen ceiling leak</p>
            <p className="text-[13px] text-muted">24 Victoria Road, Manchester</p>
          </div>
        )}
        {step ? <StatusLabel status={STATUS[step]} className="text-sm" /> : null}
      </header>
      {step === 0 ? (
        <p className="m-auto px-6 text-center text-[15px] text-muted">Nothing new. Amelia hasn&apos;t pressed send yet.</p>
      ) : (
        <div className="grid flex-1 gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_230px] sm:p-6">
          <div key={step} className="enter-rise flex flex-col">
            <Now step={step} />
            <div className="mt-auto pt-6 sm:max-w-xs">
              {children}
              {step === LAST ? (
                <ButtonLink data-next href="/app" variant="primary" size="lg" className="w-full">
                  Try it with a full portfolio
                  <ArrowRight className="size-4" aria-hidden />
                </ButtonLink>
              ) : null}
            </div>
          </div>
          <div className="border-line max-sm:border-t max-sm:pt-5 sm:border-l sm:pl-5">
            <p className="text-[13px] font-medium text-ink">Case history</p>
            <ol className="mt-3 space-y-3">
              {HISTORY.slice(0, step).map((h, i) => (
                <li key={h} className={clsx("flex gap-2 text-[13px] leading-snug", i === step - 1 && "enter-rise")}>
                  <Check className="mt-0.5 size-3.5 shrink-0 text-ok-mark" aria-hidden />
                  {h}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-[13px] text-muted">{label}</dt>
    <dd className="mt-0.5 text-[15px] font-medium text-ink">{children}</dd>
  </div>
);

/** The part of the landlord's screen that changes at each step. */
function Now({ step }: { step: number }) {
  if (step === 1) {
    return (
      <>
        <p className="text-[15px] leading-relaxed text-ink">&ldquo;Water is dripping through the kitchen ceiling, right under the bathroom.&rdquo;</p>
        <p className="mt-5 flex items-center gap-2 text-[13px] text-muted">
          <Sparkles className="size-3.5 text-accent" aria-hidden />
          Suggested, for you to check
          <Badge>Simulated</Badge>
        </p>
        <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-3">
          <Fact label="Urgency">
            <PriorityLabel priority="Urgent" />
          </Fact>
          <Fact label="Trade">Plumber</Fact>
          <Fact label="Amelia is home">Tomorrow morning</Fact>
        </dl>
      </>
    );
  }
  if (step === 2) {
    return (
      <>
        <p className="text-[13px] text-muted">Quotation from Halewright Plumbing</p>
        <p className="mt-1 text-4xl font-semibold tracking-[-0.02em] text-ink">£310</p>
        <p className="mt-2 text-[15px]">£10 under your £320 estimate. Trace the leak, replace the shower waste seal and test.</p>
      </>
    );
  }
  if (step === 3 || step === 4) {
    return (
      <>
        <p className="text-[13px] text-muted">Visit</p>
        <p className="mt-1 text-2xl font-semibold tracking-[-0.01em] text-ink">Tomorrow, 08:00 to 10:00</p>
        <p className="mt-2 text-[15px]">{step === 3 ? "Offered to Amelia. Waiting for a reply." : "Amelia confirmed, and Halewright Plumbing has been to fix the leak."}</p>
      </>
    );
  }
  if (step === 5) {
    return (
      <>
        <p className="text-2xl font-semibold tracking-[-0.01em] text-ink">Repair completed</p>
        <p className="mt-2 text-[15px]">Amelia has been asked whether it is fixed. The invoice comes next.</p>
      </>
    );
  }
  return (
    <>
      <p className="text-[13px] text-muted">Invoice received</p>
      <p className="mt-1 text-4xl font-semibold tracking-[-0.02em] text-ink">£310</p>
      <p className="mt-2 text-[15px]">Matches the quotation you approved. It now counts towards spending at 24 Victoria Road for this tax year.</p>
    </>
  );
}
