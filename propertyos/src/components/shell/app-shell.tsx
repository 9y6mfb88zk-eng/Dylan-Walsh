"use client";

import clsx from "clsx";
import { useEffect, useState, type ReactNode } from "react";
import { CommandSearch } from "./command-search";
import { CaseFormModal } from "@/features/maintenance/case-form";
import { Notices } from "./notices";
import { MobileNav, Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";
import { Topbar } from "./topbar";

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!document.querySelector("dialog[open]")) setSearchOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-60 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      <Sidebar collapsed={collapsed} />
      <div className={clsx("transition-[padding] duration-150 print:p-0!", collapsed ? "lg:pl-16" : "lg:pl-60")}>
        <Topbar onMenu={() => setNavOpen(true)} onCollapse={() => setCollapsed(!collapsed)} onSearch={() => setSearchOpen(true)} />
        <main id="main" tabIndex={-1} className="mx-auto max-w-[1320px] px-4 pt-6 pb-28 sm:px-6 md:pb-16 lg:px-8">
          <Notices />
          {children}
        </main>
      </div>
      <TabBar onNew={() => setCreating(true)} onMore={() => setNavOpen(true)} />
      {creating ? <CaseFormModal onClose={() => setCreating(false)} /> : null}
      {navOpen ? <MobileNav onClose={() => setNavOpen(false)} /> : null}
      {searchOpen ? <CommandSearch onClose={() => setSearchOpen(false)} /> : null}
    </div>
  );
}
