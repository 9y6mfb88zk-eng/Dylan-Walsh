import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "light" | "outline-light";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-colors duration-100 disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-white hover:bg-accent-strong",
  secondary: "border border-line-strong bg-surface text-ink shadow-raise hover:bg-canvas",
  ghost: "text-body hover:bg-sunken hover:text-ink",
  danger: "border border-line-strong bg-surface text-danger hover:bg-danger-tint",
  light: "bg-white text-navy-900 hover:bg-navy-200",
  "outline-light": "border border-navy-600 text-white hover:bg-navy-800",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-[13px] sm:h-8",
  md: "h-10 px-3.5 text-sm sm:h-9",
  lg: "h-12 px-5 text-[15px]",
};

export const buttonClass = (variant: Variant = "secondary", size: Size = "md", className?: string) =>
  clsx(base, variants[variant], sizes[size], className);

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

export function IconButton({
  label,
  children,
  className,
  ...props
}: ComponentProps<"button"> & { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx(
        "relative inline-flex size-10 shrink-0 items-center justify-center rounded-md text-muted transition-colors duration-100 hover:bg-sunken hover:text-ink sm:size-9",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
