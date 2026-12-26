"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import type { Notification } from "@/lib/types";
import { useToasts } from "@/lib/toasts";
import { markNotifications } from "@/server/account-actions";
import { ProfileMenu } from "./profile-menu";
import { NotificationsMenu } from "./topbar";

/** The simple frame around the tenant and contractor portals. */
export function PortalShell({ home, title, nav, me, notifications, now, wide, children }: { home: string; title: string; nav?: { href: string; label: string }[]; me: { name: string; email: string; areas: { href: string; label: string }[] }; notifications: Notification[]; now: string; wide?: boolean; children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { track } = useToasts();
  const width = wide ? "max-w-5xl" : "max-w-2xl";
  return (
    <div className="min-h-dvh pb-16">
      <a href="#main" className="sr-only z-50 rounded-md bg-surface px-4 py-2 font-medium text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <header className="print:hidden border-b border-line bg-surface">
        <div className={clsx("mx-auto flex h-15 items-center justify-between gap-3 px-4", width)}>
          <Link href={home} className="flex min-w-0 items-center gap-2.5 rounded-sm">
            <LogoMark />
            <span className="truncate text-[17px] font-semibold text-ink">{title}</span>
          </Link>
          <div className="flex items-center gap-1">
            <NotificationsMenu
              notifications={notifications}
              now={now}
              onRead={(id) =>
                void track(async () => {
                  await markNotifications(id);
                  router.refresh();
                })
              }
            />
            <ProfileMenu name={me.name} email={me.email} settings={`${home}/settings`} areas={me.areas} />
          </div>
        </div>
        {nav ? (
          <nav aria-label="Main" className={clsx("mx-auto flex gap-5 overflow-x-auto px-4 [scrollbar-width:none]", width)}>
            {nav.map((n) => {
              const on = n.href === home ? path === home || path.startsWith(`${home}/jobs`) : path.startsWith(n.href);
              return (
                <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={clsx("flex h-11 shrink-0 items-center border-b-2 text-sm font-medium focus-visible:-outline-offset-2", on ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink")}>
                  {n.label}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </header>
      <main id="main" tabIndex={-1} className={clsx("mx-auto px-4 pt-6", width)}>
        {children}
      </main>
    </div>
  );
}
