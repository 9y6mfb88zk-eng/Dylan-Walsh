"use client";

import Link from "next/link";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { consentCookie, type Consent } from "@/lib/consent";

const Open = createContext<() => void>(() => undefined);

/** Asks once about cookies we don't strictly need, and lets people change their mind later. */
export function ConsentProvider({ version, inUse, choice, children }: { version: string; inUse: boolean; choice: Consent; children: ReactNode }) {
  const [current, setCurrent] = useState(choice);
  const [managing, setManaging] = useState(false);
  const open = useMemo(() => () => setManaging(true), []);
  const save = (analytics: boolean) => {
    const before = current;
    document.cookie = consentCookie(analytics, version, window.location.protocol === "https:");
    setCurrent({ analytics });
    setManaging(false);
    // A script that has already loaded can't be unloaded, and one that has just been allowed needs the page to ask for it.
    if (inUse && Boolean(before?.analytics) !== analytics) window.location.reload();
  };
  return (
    <Open value={open}>
      {children}
      {current || managing ? null : (
        <section aria-label="Cookies" className="fixed inset-x-0 bottom-0 z-40 border-t border-line-strong bg-surface shadow-pop print:hidden">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-4 lg:px-8">
            <p className="max-w-2xl flex-1 basis-80 text-sm text-ink">
              We use cookies to keep you signed in. {inUse ? "With your agreement, we would also like to count visits so we can improve the site." : "We don't use analytics at the moment, and would only turn it on for you with your agreement."}{" "}
              <Link href="/cookies" className="text-accent underline underline-offset-2">
                About our cookies
              </Link>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => save(true)}>Accept all</Button>
              <Button onClick={() => save(false)}>Reject non-essential</Button>
              <Button variant="ghost" onClick={open}>
                Manage preferences
              </Button>
            </div>
          </div>
        </section>
      )}
      {managing ? <Preferences inUse={inUse} initial={current?.analytics ?? false} onSave={save} onClose={() => setManaging(false)} /> : null}
    </Open>
  );
}

function Preferences({ inUse, initial, onSave, onClose }: { inUse: boolean; initial: boolean; onSave: (analytics: boolean) => void; onClose: () => void }) {
  const [analytics, setAnalytics] = useState(initial);
  return (
    <Modal
      title="Cookie preferences"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => onSave(analytics)}>
            Save preferences
          </Button>
        </>
      }
    >
      <ul className="space-y-4 text-sm">
        <li>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked disabled className="mt-0.5 size-4 accent-accent" />
            <span>
              <span className="block font-medium text-ink">Essential</span>
              Keep you signed in, protect your account and remember this choice. Always on, because PropertyOS can&apos;t work without them.
            </span>
          </label>
        </li>
        <li>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} className="mt-0.5 size-4 accent-accent" />
            <span>
              <span className="block font-medium text-ink">Analytics</span>
              Count which public pages are visited. Never used inside your account. {inUse ? "" : "Not in use at the moment."}
            </span>
          </label>
        </li>
      </ul>
    </Modal>
  );
}

export function CookieSettingsButton({ className }: { className?: string }) {
  const open = useContext(Open);
  return (
    <button type="button" onClick={open} className={className}>
      Cookie preferences
    </button>
  );
}
