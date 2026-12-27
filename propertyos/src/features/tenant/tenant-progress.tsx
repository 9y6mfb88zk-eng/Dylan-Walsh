import clsx from "clsx";
import { TENANT_STAGES } from "@/lib/selectors";

export function StageBar({ stage }: { stage: number }) {
  return (
    <span className="flex gap-1" role="img" aria-label={`Step ${stage + 1} of ${TENANT_STAGES.length}: ${TENANT_STAGES[stage]}`}>
      {TENANT_STAGES.map((s, i) => (
        <span key={s} className={clsx("h-1.5 flex-1 rounded-full", i > stage ? "bg-sunken" : stage === TENANT_STAGES.length - 1 ? "bg-ok-mark" : "bg-accent")} />
      ))}
    </span>
  );
}
