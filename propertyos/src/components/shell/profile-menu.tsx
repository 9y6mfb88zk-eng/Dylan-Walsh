"use client";

import { ArrowLeftRight, Check, ChevronDown, LogOut, Settings } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Popover } from "@/components/ui/menu";
import { authClient } from "@/lib/auth-client";
import { useToasts } from "@/lib/toasts";
import { switchAccount } from "@/server/account-actions";

const row = "flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm text-ink hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none sm:min-h-9";

export function ProfileMenu({ name, email, settings, areas, accounts = [], current }: { name: string; email: string; settings: string; areas: { href: string; label: string }[]; accounts?: { id: string; name: string }[]; current?: string }) {
  const router = useRouter();
  const { track, toast } = useToasts();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const signOut = () =>
    track(async () => {
      await authClient.signOut();
      // A full load, so nothing about this account stays in the page.
      window.location.assign("/sign-in");
    });
  const change = (id: string) =>
    track(async () => {
      const result = await switchAccount(id);
      if (result.ok) window.location.assign("/app");
      else toast(result.message, "problem");
    });

  return (
    <>
      <button ref={trigger} type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="flex h-10 items-center gap-2 rounded-md px-1.5 hover:bg-sunken sm:h-9">
        <Avatar name={name} className="size-7! bg-navy-800! text-white!" />
        <span className="hidden max-w-44 truncate text-sm font-medium text-ink md:block" aria-hidden>
          {name}
        </span>
        <span className="sr-only">Account menu for {name}</span>
        <ChevronDown className="hidden size-3.5 text-muted md:block" aria-hidden />
      </button>
      {open ? (
        <Popover anchor={trigger} onClose={close} align="end" label="Account" role="menu" className="w-64 p-1">
          <div className="border-b border-line px-2.5 pt-2 pb-2.5">
            <p className="truncate text-sm font-semibold text-ink">{name}</p>
            <p className="truncate text-[13px] text-muted">{email}</p>
          </div>
          {current && accounts.length ? (
            <div className="border-b border-line py-1">
              <p className={row}>
                <Check className="size-4 text-accent" aria-hidden />
                <span className="truncate font-medium">{current}</span>
              </p>
              {accounts.map((a) => (
                <button key={a.id} type="button" role="menuitem" className={row} onClick={() => void change(a.id)}>
                  <span className="size-4" />
                  <span className="truncate">{a.name}</span>
                </button>
              ))}
            </div>
          ) : null}
          <div className="pt-1">
            {areas.map((a) => (
              <button
                key={a.href}
                type="button"
                role="menuitem"
                className={row}
                onClick={() => {
                  close();
                  router.push(a.href);
                }}
              >
                <ArrowLeftRight className="size-4 text-muted" strokeWidth={1.75} aria-hidden />
                {a.label}
              </button>
            ))}
            <button
              type="button"
              role="menuitem"
              className={row}
              onClick={() => {
                close();
                router.push(settings);
              }}
            >
              <Settings className="size-4 text-muted" strokeWidth={1.75} aria-hidden />
              Settings
            </button>
            <button type="button" role="menuitem" className={row} onClick={() => void signOut()}>
              <LogOut className="size-4 text-muted" strokeWidth={1.75} aria-hidden />
              Sign out
            </button>
          </div>
        </Popover>
      ) : null}
    </>
  );
}
