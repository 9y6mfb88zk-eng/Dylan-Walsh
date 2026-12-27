"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { AUDIENCES, SECTIONS } from "./sections";

export function SiteNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 border-b border-navy-800 bg-navy-950 text-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5 lg:px-8">
        <Link href="/" aria-label="PropertyOS home" className="rounded-sm focus-visible:outline-accent-soft">
          <Logo light />
        </Link>
        <nav aria-label="Site" className="hidden gap-1 md:flex">
          {SECTIONS.map((s) => (
            <Link key={s.href} href={s.href} className="rounded-md px-3 py-2 text-sm font-medium text-navy-200 hover:text-white focus-visible:outline-accent-soft">
              {s.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <Link href="/sign-in" className="rounded-md px-3 py-2 text-sm font-medium text-navy-200 hover:text-white focus-visible:outline-accent-soft">
            Sign in
          </Link>
          <ButtonLink href="/register" variant="light" className="max-sm:hidden">
            Start free trial
          </ButtonLink>
          <button type="button" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)} className="-mr-2 flex size-10 items-center justify-center rounded-md md:hidden">
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open ? (
        <nav aria-label="Site, mobile" className="border-t border-navy-800 px-5 py-2 md:hidden">
          {[...SECTIONS, ...AUDIENCES, { href: "/register", label: "Start free trial" }].map((s) => (
            <Link key={s.href} href={s.href} onClick={() => setOpen(false)} className="flex h-12 items-center border-b border-navy-800 text-[15px] font-medium last:border-0">
              {s.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
