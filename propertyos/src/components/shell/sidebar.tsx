"use client";

import clsx from "clsx";
import { ExternalLink, Smartphone, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { useDemo } from "@/lib/demo-context";
import { openCases } from "@/lib/selectors";
import { isActive, NAV } from "./nav";

function NavLinks({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  const open = openCases(useDemo()).length;

  const row = (active: boolean) =>
    clsx(
      "flex h-11 items-center gap-3 rounded-md text-sm font-medium transition-colors duration-100 focus-visible:outline-accent-soft lg:h-9",
      collapsed ? "justify-center" : "px-2.5",
      active ? "bg-navy-700 text-white" : "text-navy-200 hover:bg-navy-800 hover:text-white",
    );

  return (
    <nav aria-label="Main" className="flex flex-1 flex-col px-3 pb-4">
      <ul className="space-y-0.5">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(href, path);
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined} title={collapsed ? label : undefined} aria-label={collapsed ? label : undefined} className={row(active)} onClick={onNavigate}>
                <Icon className={clsx("size-4.5 shrink-0", active ? "text-white" : "text-navy-300")} strokeWidth={1.75} aria-hidden />
                {collapsed ? null : <span className="flex-1">{label}</span>}
                {!collapsed && label === "Maintenance" && open ? (
                  <span className="rounded-sm bg-navy-600/60 px-1.5 text-xs leading-5 text-white tabular-nums" aria-label={`${open} open cases`}>
                    {open}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto space-y-0.5 border-t border-navy-700 pt-3">
        {[
          { href: "/tenant", label: "Tenant portal", icon: Smartphone },
          { href: "/", label: "Marketing site", icon: ExternalLink },
        ].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={row(false)} title={collapsed ? label : undefined} aria-label={collapsed ? label : undefined} onClick={onNavigate}>
            <Icon className="size-4.5 shrink-0 text-navy-300" strokeWidth={1.75} aria-hidden />
            {collapsed ? null : label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function Sidebar({ collapsed }: { collapsed: boolean }) {
  return (
    <aside
      className={clsx(
        "fixed inset-y-0 left-0 z-30 hidden flex-col overflow-x-hidden overflow-y-auto bg-navy-900 transition-[width] duration-150 lg:flex",
        collapsed ? "w-16" : "w-60",
      )}
    >
      <Link href="/app" aria-label="PropertyOS dashboard" className={clsx("flex h-15 shrink-0 items-center focus-visible:outline-accent-soft", collapsed ? "justify-center" : "px-5")}>
        {collapsed ? <LogoMark /> : <Logo light />}
      </Link>
      <div className="flex flex-1 flex-col pt-3">
        <NavLinks collapsed={collapsed} />
      </div>
    </aside>
  );
}

export function MobileNav({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Navigation"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="enter-left mr-auto ml-0 h-dvh w-72 max-w-[85vw] bg-navy-900"
    >
      <div className="flex h-full flex-col">
        <div className="flex h-15 shrink-0 items-center justify-between pr-3 pl-5">
          <Logo light />
          <button type="button" aria-label="Close navigation" onClick={onClose} className="flex size-10 items-center justify-center rounded-md text-navy-200 hover:bg-navy-800 hover:text-white">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-2">
          <NavLinks onNavigate={onClose} />
        </div>
      </div>
    </dialog>
  );
}
