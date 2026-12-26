"use client";

import clsx from "clsx";
import { Check, ExternalLink } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/form";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Badge } from "@/components/ui/status";
import { PLANS, planOf, type Interval } from "@/config/plans";
import { useOutcome } from "@/features/account/profile";
import { daysBetween, formatDate, money, plural } from "@/lib/format";
import { useBusy } from "@/lib/use-busy";
import { useWorkspace } from "@/lib/workspace";
import { openBilling } from "@/server/account-actions";
import type { Settings } from "@/server/settings";

const go = (to?: string) => to && window.location.assign(to);

export function Billing({ settings }: { settings: Settings }) {
  const s = useWorkspace();
  const router = useRouter();
  const settle = useOutcome();
  const checkout = useSearchParams().get("checkout");
  const b = settings.billing;
  const [busy, run] = useBusy();
  const [interval, setInterval] = useState<Interval>(b.interval ?? "month");
  const plan = planOf(b.plan);
  const waiting = checkout === "done" && !b.subscribed;

  // Coming back from Stripe does not mean the payment worked. Keep looking until Stripe has told the server.
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => router.refresh(), 3000);
    return () => window.clearInterval(timer);
  }, [waiting, router]);

  const left = b.trialEndsAt ? daysBetween(s.now, b.trialEndsAt) : 0;
  const status = !b.ready
    ? { tone: "neutral" as const, label: "Payments not set up", text: "This server is not connected to a payment provider, so nobody can be charged and nothing is limited by time." }
    : b.status === "active"
      ? { tone: "ok" as const, label: b.ending ? "Ending" : "Active", text: b.renewsAt ? (b.ending ? `Your plan ends on ${formatDate(b.renewsAt)} and will not renew.` : `Renews on ${formatDate(b.renewsAt)}.`) : "" }
      : b.status === "trialing"
        ? { tone: "accent" as const, label: "Free trial", text: left >= 0 ? `${plural(left, "day")} left. Choose a plan before then to carry on making changes.` : "Your trial has ended. Your records are safe, and you can carry on once you choose a plan." }
        : b.status === "past_due"
          ? { tone: "danger" as const, label: "Payment failed", text: "Stripe could not take your last payment. Update your card to keep the account running." }
          : { tone: "danger" as const, label: "Not active", text: b.locked ?? "Choose a plan to make changes." };

  const choose = (id: string) =>
    run(async () => {
      const done = await settle(() => openBilling(s.account.id, { plan: id, interval }));
      go(done?.to);
    });
  const manage = () => run(async () => go((await settle(() => openBilling(s.account.id)))?.to));

  return (
    <>
      {waiting ? (
        <p role="status" className="rounded-lg bg-accent-tint px-4 py-3 text-sm text-ink">
          Waiting for Stripe to confirm your payment. This usually takes a few seconds. Your plan changes here once it is confirmed.
        </p>
      ) : null}
      {checkout === "cancelled" ? (
        <p role="status" className="rounded-lg bg-sunken px-4 py-3 text-sm text-ink">
          You left the payment page, so nothing was charged and your plan has not changed.
        </p>
      ) : null}
      <Panel className="p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-72">
            <h2 className="flex flex-wrap items-center gap-2.5 text-[15px] font-semibold">
              {plan.name}
              <Badge tone={status.tone}>{status.label}</Badge>
              {b.testMode ? <Badge>Test mode</Badge> : null}
            </h2>
            <p className="mt-1 text-sm">{status.text}</p>
            <p className="mt-2 text-[13px] text-muted">
              {settings.usage.properties} of {plan.properties} properties, {settings.usage.people} of {plan.members} on your team
            </p>
            {b.testMode ? <p className="mt-2 text-[13px] text-muted">Payments are in Stripe&apos;s test mode. No real money is taken.</p> : null}
          </div>
          {b.customer && b.ready ? (
            <Button disabled={busy} onClick={() => void manage()}>
              Card, receipts and cancelling
              <ExternalLink className="size-4" aria-hidden />
            </Button>
          ) : null}
        </div>
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <h2 className="text-[15px] font-semibold">Plans</h2>
        <Segmented
          label="Pay"
          value={interval}
          onChange={setInterval}
          options={[
            { value: "month", label: "Monthly" },
            { value: "year", label: "Yearly" },
          ]}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((p) => {
          const current = b.subscribed && p.id === b.plan;
          const offered = b.offers.find((o) => o.id === p.id)?.[interval];
          const small = settings.usage.properties > p.properties || settings.usage.people > p.members;
          return (
            <Panel key={p.id} className={clsx("flex flex-col p-5", current && "ring-2 ring-accent")}>
              <h3 className="font-semibold">{p.name}</h3>
              <p className="mt-2 text-2xl font-semibold text-ink">
                {money(interval === "month" ? p.monthly : p.yearly)}
                <span className="text-sm font-normal text-muted"> a {interval}, plus VAT if it applies</span>
              </p>
              <ul className="mt-4 mb-5 space-y-1.5 text-sm">
                {[`Up to ${p.properties} properties`, p.members === 1 ? "One person" : `Up to ${p.members} people`].map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>
              <div className="mt-auto">
                {current ? (
                  <p className="text-sm font-medium text-ink">Your plan</p>
                ) : small ? (
                  <p className="text-[13px] text-muted">Too small for what you have now.</p>
                ) : (
                  <Button className="w-full" variant={p.main && !b.subscribed ? "primary" : "secondary"} disabled={busy || !b.ready || !offered} onClick={() => void choose(p.id)}>
                    {b.subscribed ? `Change to ${p.name}` : `Choose ${p.name}`}
                  </Button>
                )}
              </div>
            </Panel>
          );
        })}
      </div>
      <p className="text-[13px] text-muted">{b.ready ? "You enter your card on Stripe's own page. PropertyOS never sees or stores it." : "Plans can be chosen here once the person running this server connects Stripe."}</p>

      {b.history.length ? (
        <Panel className="overflow-hidden">
          <PanelHeader title="Billing history" />
          <ul className="divide-y divide-line border-t border-line">
            {b.history.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm sm:px-5">
                <span>
                  <span className="block font-medium text-ink">{h.number}</span>
                  <span className="block text-[13px] text-muted">{formatDate(h.at)}</span>
                </span>
                <span className="flex items-center gap-4">
                  <Badge tone={h.status === "paid" ? "ok" : h.status === "failed" ? "danger" : "neutral"}>{h.status === "paid" ? "Paid" : h.status === "failed" ? "Payment failed" : h.status === "open" ? "Not paid yet" : h.status}</Badge>
                  <span className="font-medium text-ink tabular-nums">{money(h.total)}</span>
                  {h.url ? (
                    <a href={h.url} target="_blank" rel="noreferrer noopener" className="text-accent hover:underline">
                      Receipt
                    </a>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </>
  );
}
