import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { money } from "@/lib/format";

/** Difference from an earlier figure. Uses an arrow as well as words, and no colour, because more spend is not always bad. */
export function Change({ now, before, className }: { now: number; before?: number; className?: string }) {
  if (before === undefined) return <span className={className}>No earlier period</span>;
  const diff = now - before;
  const Icon = diff > 0 ? ArrowUpRight : diff < 0 ? ArrowDownRight : ArrowRight;
  const percent = before > 0 ? ` (${Math.abs(Math.round((diff / before) * 100))}%)` : "";
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap ${className ?? ""}`}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {diff ? `${money(Math.abs(diff))} ${diff > 0 ? "more" : "less"}${percent}` : "No change"}
    </span>
  );
}
