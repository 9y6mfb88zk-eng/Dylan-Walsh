import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";

export function Table({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className="scroll-slim overflow-x-auto">
      <table aria-label={label} className={clsx("w-full border-collapse text-left text-sm", className)}>
        {children}
      </table>
    </div>
  );
}

export const Th = ({ className, ...props }: ComponentProps<"th">) => (
  <th
    scope="col"
    className={clsx("border-y border-line bg-canvas px-3 py-2 text-xs font-medium whitespace-nowrap text-muted first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5", className)}
    {...props}
  />
);

export const Td = ({ className, ...props }: ComponentProps<"td">) => (
  <td className={clsx("border-b border-line px-3 py-3 align-middle first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5", className)} {...props} />
);

/** Last row drops its border so it does not double up with the panel edge. */
export const Tbody = ({ children }: { children: ReactNode }) => <tbody className="[&>tr:last-child>td]:border-b-0">{children}</tbody>;
