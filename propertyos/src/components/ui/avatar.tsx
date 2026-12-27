import clsx from "clsx";
import { initials } from "@/lib/format";

export function Avatar({ name, className, dark }: { name: string; className?: string; dark?: boolean }) {
  return (
    <span
      aria-hidden
      className={clsx(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        dark ? "bg-navy-700 text-white" : "bg-sunken text-navy-700",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
