"use client";

import clsx from "clsx";
import { Building2, LayoutDashboard, Menu, Plus, Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWorkspace } from "@/lib/workspace";
import { tasks } from "@/lib/tasks";
import { isActive } from "./nav";

const item = "flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-medium focus-visible:-outline-offset-2";

/** Main destinations within reach of a thumb. Phones only. */
export function TabBar({ onNew, onMore }: { onNew: () => void; onMore: () => void }) {
  const path = usePathname();
  const waiting = tasks(useWorkspace()).needsYou.length;
  const link = (href: string, label: string, Icon: typeof Wrench, badge?: number) => {
    const on = isActive(href, path);
    return (
      <Link href={href} aria-current={on ? "page" : undefined} className={clsx(item, on ? "text-accent" : "text-muted")}>
        <span className="relative">
          <Icon className="size-5.5" strokeWidth={1.75} aria-hidden />
          {badge ? (
            <span className="absolute -top-1.5 left-3.5 min-w-4.5 rounded-full bg-accent px-1 text-center text-[10px] leading-4.5 font-semibold text-white" aria-label={`${badge} things need you`}>
              {badge}
            </span>
          ) : null}
        </span>
        {label}
      </Link>
    );
  };
  return (
    <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
      <ul className="grid h-15 grid-cols-5">
        <li>{link("/app", "Home", LayoutDashboard, waiting)}</li>
        <li>{link("/app/properties", "Properties", Building2)}</li>
        <li className="flex items-center justify-center">
          <button type="button" onClick={onNew} aria-label="Report a new case" className="flex size-11 items-center justify-center rounded-lg bg-accent text-white active:bg-accent-strong">
            <Plus className="size-5.5" aria-hidden />
          </button>
        </li>
        <li>{link("/app/maintenance", "Cases", Wrench)}</li>
        <li>
          <button type="button" onClick={onMore} className={clsx(item, "text-muted")}>
            <Menu className="size-5.5" strokeWidth={1.75} aria-hidden />
            More
            <span className="sr-only"> pages</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
