"use client";

import { BarList } from "@/components/charts/charts";
import { useDemo } from "@/lib/demo-context";
import { money } from "@/lib/format";
import { groupSpend, inRange, propertyOf } from "@/lib/selectors";

/** The three highest-spending properties, from the same demo data as the Finance page. */
export function CostsFragment() {
  const s = useDemo();
  const top = groupSpend(s.invoices.filter((i) => inRange(i.receivedAt, "12m", s.now)), (i) => i.propertyId).slice(0, 3);
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-4 shadow-raise" aria-hidden>
      <BarList format={money} items={top.map((g) => ({ key: g.key, label: propertyOf(s, g.key)?.address ?? "", value: g.amount }))} />
    </div>
  );
}
