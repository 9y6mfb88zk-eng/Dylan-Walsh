"use client";

import clsx from "clsx";
import { Check } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Segmented } from "@/components/ui/form";

const PLANS = [
  { name: "Starter", monthly: 12, fit: "Up to 5 properties", features: ["Maintenance cases and tenant portal", "Contractor directory", "Document expiry reminders"] },
  { name: "Portfolio", monthly: 29, fit: "Up to 25 properties", features: ["Everything in Starter", "AI maintenance coordinator", "Cost reports and CSV export", "2 team members"], main: true },
  { name: "Agency", monthly: 79, fit: "Up to 100 properties", features: ["Everything in Portfolio", "Separate reporting for each landlord", "10 team members", "Priority support"] },
];

export function Pricing() {
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");
  return (
    <section id="pricing" className="border-t border-line bg-canvas py-20 lg:py-24">
      <div className="mx-auto max-w-6xl px-5 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="text-3xl font-semibold tracking-[-0.02em]">Priced by portfolio size</h2>
            <p className="mt-3 max-w-lg text-base">Tenants and contractors are always free. Pay yearly and get two months at no charge.</p>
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
            <li key={p.name} className={clsx("flex flex-col rounded-xl border bg-surface p-6", p.main ? "border-accent ring-1 ring-accent" : "border-line")}>
              <h3 className="text-base font-semibold">{p.name}</h3>
              <p className="mt-0.5 text-sm text-muted">{p.fit}</p>
              <p className="mt-5 text-ink">
                <span className="text-4xl font-semibold tracking-[-0.02em]">£{billing === "monthly" ? p.monthly : p.monthly * 10}</span>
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
              <ButtonLink href="/app" variant={p.main ? "primary" : "secondary"} className="mt-auto w-full">
                Try the demo
              </ButtonLink>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-[13px] text-muted">Indicative launch pricing, excluding VAT. PropertyOS is not on sale yet.</p>
      </div>
    </section>
  );
}
