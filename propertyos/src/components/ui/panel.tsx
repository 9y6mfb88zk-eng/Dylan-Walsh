import clsx from "clsx";
import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={clsx("min-w-0 rounded-lg border border-line bg-surface shadow-raise", className)}>{children}</section>;
}

export function PanelHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx("flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-4 pb-3 sm:px-5", className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="-my-1 inline-flex items-center gap-0.5 rounded-sm py-1 text-[13px] font-medium text-accent hover:text-accent-strong hover:underline"
    >
      {children}
      <ChevronRight className="size-3.5" aria-hidden />
    </Link>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[22px] leading-7 font-semibold tracking-[-0.01em]">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <Icon className="size-6 text-navy-300" strokeWidth={1.5} aria-hidden />
      <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-[13px] text-muted">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** A row of headline figures inside one bordered strip. */
export function StatStrip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={clsx(
        "grid gap-px overflow-hidden rounded-lg border border-line bg-line shadow-raise [&>*]:bg-surface",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Stat({
  label,
  value,
  detail,
  href,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <p className="text-[13px] text-muted">{label}</p>
      <p className="mt-1.5 text-2xl leading-7 font-semibold tracking-[-0.01em] text-ink">{value}</p>
      {detail ? <div className="mt-1.5 text-[13px] text-muted">{detail}</div> : null}
    </>
  );
  return href ? (
    <Link href={href} className="block px-4 py-4 transition-colors duration-100 hover:bg-canvas focus-visible:-outline-offset-2 sm:px-5">
      {body}
    </Link>
  ) : (
    <div className="px-4 py-4 sm:px-5">{body}</div>
  );
}
