import clsx from "clsx";

/** Two stacked rooflines over a base: a house, and layers of a system. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={clsx("size-7", className)} aria-hidden>
      <rect width="32" height="32" rx="7" fill="#2A5BD7" />
      <path d="M7 14.6 16 7.4l9 7.2" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10.2 18.4 16 13.8l5.8 4.6V24H10.2z" fill="#fff" />
    </svg>
  );
}

export function Logo({ light, className }: { light?: boolean; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className={clsx("text-[17px] font-semibold tracking-[-0.015em]", light ? "text-white" : "text-ink")}>PropertyOS</span>
    </span>
  );
}
