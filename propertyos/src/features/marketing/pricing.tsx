"use client";

import clsx from "clsx";
import { Check } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Segmented } from "@/components/ui/form";
import { PLANS, TRIAL_DAYS } from "@/config/plans";

export function Pricing({ onSale, heading: H = "h2" }: { onSale: boolean; heading?: "h1" | "h2" }) {
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");
  return (
    <section id="pricing" className="border-t border-line bg-canvas py-20 lg:py-24">
      <div className="mx-auto max-w-6xl px-5 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <H className="text-3xl font-semibold tracking-[-0.02em]">Priced by portfolio size</H>
            <p className="mt-3 max-w-lg text-base">Try everything free for {TRIAL_DAYS} days, no card needed. Tenants and contractors never pay. Pay yearly and you get twelve months for the price of ten.</p>
          </div>
          <Segmented
            label="Billing period"
            value={billing}
            onChange={setBilling}
            options={[
              { value: "monthly", label: "Pay monthly" },
              { value: "annual", label: "Pay yearly" },
            ]}
          />
        </div>
        <ul className="mt-10 grid gap-4 md:grid-cols-3">
          {PLANS.map((p) => (
            <li key={p.id} className={clsx("flex flex-col rounded-xl border bg-surface p-6", p.main ? "border-accent ring-1 ring-accent" : "border-line")}>
              <h3 className="text-base font-semibold">{p.name}</h3>
              <p className="mt-0.5 text-sm text-muted">Up to {p.properties} properties</p>
              <p className="mt-5 text-ink">
                <span className="text-4xl font-semibold tracking-[-0.02em]">£{billing === "monthly" ? p.monthly : p.yearly}</span>
                <span className="text-sm text-muted"> {billing === "monthly" ? "a month" : "a year"}</span>
              </p>
              <ul className="mt-6 mb-7 space-y-2.5 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>
              <ButtonLink href="/register" variant={p.main ? "primary" : "secondary"} className="mt-auto w-full">
                Start free trial
              </ButtonLink>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-[13px] text-muted">{onSale ? "VAT is added where it applies. Change plan or cancel at any time from your billing settings." : "VAT is added where it applies. Plans can't be bought yet, so you will not be asked to pay, and nothing is charged when a trial ends."}</p>
      </div>
    </section>
  );
}
