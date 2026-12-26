import { groupSpend, inRange, propertyOf } from "@/lib/selectors";
import { MoneyBars } from "./money-bars";
import { sampleWorkspace } from "./sample";

/** The three highest-spending properties in the sample data. */
export function CostsFragment() {
  const s = sampleWorkspace();
  const top = groupSpend(s.invoices.filter((i) => inRange(i.receivedAt, "12m", s.now)), (i) => i.propertyId).slice(0, 3);
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-4 shadow-raise" aria-hidden>
      <MoneyBars items={top.map((g) => ({ key: g.key, label: propertyOf(s, g.key)?.address ?? "", value: g.amount }))} />
    </div>
  );
}
