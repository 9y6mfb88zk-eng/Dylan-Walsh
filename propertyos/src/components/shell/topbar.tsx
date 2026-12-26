"use client";

import clsx from "clsx";
import { Bell, Building2, CalendarDays, ChevronDown, FileText, Home, Menu, PanelLeft, Quote, ReceiptText, RotateCcw, Search, Smartphone, Wrench } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { IconButton } from "@/components/ui/button";
import { Popover } from "@/components/ui/menu";
import { useActions, useDemo } from "@/lib/demo-context";
import { formatTime, relativeDay } from "@/lib/format";
import { LANDLORD, type Notification } from "@/lib/types";

const ICONS = { case: Wrench, quote: Quote, visit: CalendarDays, document: FileText, invoice: ReceiptText };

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

function Notifications() {
  const { notifications, now } = useDemo();
  const actions = useActions();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <>
      <span ref={trigger as React.RefObject<HTMLSpanElement & HTMLButtonElement>}>
        <IconButton label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-expanded={open} onClick={() => setOpen(!open)}>
          <Bell className="size-4.5" strokeWidth={1.75} />
          {unread ? (
            <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-mark px-1 text-[10px] leading-none font-semibold text-white" aria-hidden>
              {unread}
            </span>
          ) : null}
        </IconButton>
      </span>
      {open ? (
        <Popover anchor={trigger} onClose={close} align="end" label="Notifications" className="w-96">
          <div className="flex items-center justify-between border-b border-line py-2.5 pr-2.5 pl-4">
            <h2 className="text-sm font-semibold">Notifications</h2>
            <button type="button" disabled={!unread} onClick={actions.markAllRead} className="rounded-sm px-1.5 py-1 text-[13px] font-medium text-accent hover:underline disabled:text-muted disabled:no-underline">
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
                  actions.markRead(n.id);
                  close();
                  router.push(n.href);
                }}
              />
            ))}
          </div>
        </Popover>
      ) : null}
    </>
  );
}

function Profile() {
  const router = useRouter();
  const actions = useActions();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const items = [
    { label: "Your properties", icon: Building2, run: () => router.push("/app/properties") },
    { label: "Open tenant portal", icon: Smartphone, run: () => router.push("/tenant") },
    { label: "Marketing site", icon: Home, run: () => router.push("/") },
    { label: "Reset demo data", icon: RotateCcw, run: actions.reset },
  ];
  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${LANDLORD.name}`}
        onClick={() => setOpen(!open)}
        className="flex h-10 items-center gap-2 rounded-md px-1.5 hover:bg-sunken sm:h-9"
      >
        <Avatar name={LANDLORD.name} className="size-7! bg-navy-800! text-white!" />
        <span className="hidden text-sm font-medium text-ink md:block">{LANDLORD.name}</span>
        <ChevronDown className="hidden size-3.5 text-muted md:block" aria-hidden />
      </button>
      {open ? (
        <Popover anchor={trigger} onClose={close} align="end" label="Account" role="menu" className="w-60 p-1">
          <div className="border-b border-line px-2.5 pt-2 pb-2.5">
            <p className="text-sm font-semibold text-ink">{LANDLORD.name}</p>
            <p className="truncate text-[13px] text-muted">{LANDLORD.email}</p>
          </div>
          <div className="pt-1">
            {items.map(({ label, icon: Icon, run }) => (
              <button
                key={label}
                type="button"
                role="menuitem"
                className="flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm text-ink hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none sm:min-h-9"
                onClick={() => {
                  close();
                  run();
                }}
              >
                <Icon className="size-4 text-muted" strokeWidth={1.75} aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </Popover>
      ) : null}
    </>
  );
}

export function Topbar({ onMenu, onCollapse, onSearch }: { onMenu: () => void; onCollapse: () => void; onSearch: () => void }) {
  return (
    <header className="sticky top-0 z-20 flex h-15 items-center gap-1.5 border-b border-line bg-surface px-3 sm:gap-2 sm:px-5">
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
