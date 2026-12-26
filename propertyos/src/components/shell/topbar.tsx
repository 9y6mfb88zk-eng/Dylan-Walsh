"use client";

import clsx from "clsx";
import { Bell, CalendarDays, CreditCard, FileText, Menu, PanelLeft, Quote, ReceiptText, Search, Wrench } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { LogoMark } from "@/components/brand/logo";
import { IconButton } from "@/components/ui/button";
import { Popover } from "@/components/ui/menu";
import { useActions, useWorkspace } from "@/lib/workspace";
import { formatTime, relativeDay } from "@/lib/format";
import type { Notification, NotificationKind } from "@/lib/types";
import { ProfileMenu } from "./profile-menu";

const ICONS: Record<NotificationKind, typeof Wrench> = { case: Wrench, quote: Quote, visit: CalendarDays, document: FileText, invoice: ReceiptText, account: CreditCard };

export function NotificationRow({ n, now, onOpen }: { n: Notification; now: string; onOpen: () => void }) {
  const Icon = ICONS[n.kind];
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-canvas focus-visible:-outline-offset-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className={clsx("block text-sm text-ink", n.read ? "" : "font-semibold")}>{n.title}</span>
        <span className="block truncate text-[13px] text-muted">{n.body}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2 pt-0.5 text-xs text-muted">
        {relativeDay(n.at, now) === "Today" ? formatTime(n.at) : relativeDay(n.at, now)}
        <span className={clsx("size-2 rounded-full", n.read ? "bg-transparent" : "bg-accent")} aria-label={n.read ? undefined : "Unread"} role={n.read ? undefined : "img"} />
      </span>
    </button>
  );
}

/** The bell and its list. Used by all three portals. */
export function NotificationsMenu({ notifications, now, onRead }: { notifications: Notification[]; now: string; onRead: (id?: string) => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLSpanElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <>
      <span ref={trigger}>
        <IconButton label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-expanded={open} onClick={() => setOpen(!open)}>
          <Bell className="size-4.5" strokeWidth={1.75} />
          {unread ? (
            <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-mark px-1 text-[10px] leading-none font-semibold text-white" aria-hidden>
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </IconButton>
      </span>
      {open ? (
        <Popover anchor={trigger} onClose={close} align="end" label="Notifications" className="w-96">
          <div className="flex items-center justify-between border-b border-line py-2.5 pr-2.5 pl-4">
            <h2 className="text-sm font-semibold">Notifications</h2>
            <button type="button" disabled={!unread} onClick={() => onRead()} className="rounded-sm px-1.5 py-1 text-[13px] font-medium text-accent hover:underline disabled:text-muted disabled:no-underline">
              Mark all as read
            </button>
          </div>
          <div className="scroll-slim max-h-96 divide-y divide-line overflow-y-auto">
            {notifications.map((n) => (
              <NotificationRow
                key={n.id}
                n={n}
                now={now}
                onOpen={() => {
                  if (!n.read) onRead(n.id);
                  close();
                  router.push(n.href);
                }}
              />
            ))}
            {!notifications.length ? <p className="px-4 py-8 text-center text-sm text-muted">Nothing yet. News about repairs, visits and invoices appears here.</p> : null}
          </div>
        </Popover>
      ) : null}
    </>
  );
}

function Notifications() {
  const { notifications, now } = useWorkspace();
  const actions = useActions();
  return <NotificationsMenu notifications={notifications} now={now} onRead={(id) => (id ? actions.markRead(id) : actions.markAllRead())} />;
}

function Profile() {
  const { me, account } = useWorkspace();
  return (
    <ProfileMenu
      name={me.name}
      email={me.email}
      settings="/app/settings"
      areas={me.areas}
      accounts={account.others}
      current={account.name}
    />
  );
}

export function Topbar({ onMenu, onCollapse, onSearch }: { onMenu: () => void; onCollapse: () => void; onSearch: () => void }) {
  return (
    <header className="print:hidden sticky top-0 z-20 flex h-15 items-center gap-1.5 border-b border-line bg-surface px-3 sm:gap-2 sm:px-5">
      <Link href="/app" aria-label="PropertyOS dashboard" className="mr-1 rounded-sm md:hidden">
        <LogoMark />
      </Link>
      <IconButton label="Open navigation" className="hidden! md:inline-flex! lg:hidden!" onClick={onMenu}>
        <Menu className="size-5" strokeWidth={1.75} />
      </IconButton>
      <IconButton label="Toggle sidebar" className="hidden! lg:inline-flex!" onClick={onCollapse}>
        <PanelLeft className="size-4.5" strokeWidth={1.75} />
      </IconButton>
      <button
        type="button"
        onClick={onSearch}
        className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-md border border-line bg-canvas px-3 text-left text-sm text-muted hover:border-line-strong sm:h-9 sm:max-w-md"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate">Search or ask a question</span>
        <kbd className="hidden rounded-sm border border-line bg-surface px-1.5 font-sans text-xs leading-5 sm:block">Ctrl K</kbd>
      </button>
      <div className="ml-auto flex items-center gap-0.5 sm:gap-1.5">
        <Notifications />
        <Profile />
      </div>
    </header>
  );
}
