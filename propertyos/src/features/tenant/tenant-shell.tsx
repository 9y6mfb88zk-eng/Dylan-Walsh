"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import { useDemo } from "@/lib/demo-context";
import type { Property } from "@/lib/types";

const TenantContext = createContext<Property | undefined>(undefined);
export const useTenantHome = () => useContext(TenantContext);

/** The tenant picker stands in for sign-in. A real tenant would only ever see their own home. */
export function TenantShell({ children }: { children: ReactNode }) {
  const { properties } = useDemo();
  const homes = properties.filter((p) => p.tenantName);
  const [id, setId] = useState(homes[0]?.id);
  const home = homes.find((p) => p.id === id) ?? homes[0];
  const path = usePathname();
  const router = useRouter();

  return (
    <TenantContext value={home}>
      <div className="min-h-dvh pb-16">
        <div className="bg-navy-900 text-navy-200">
          <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 text-[13px]">
            <label className="flex min-w-0 items-center gap-2">
              Viewing as
              <select
                className="select-arrow h-9 min-w-0 rounded-md border border-navy-600 bg-navy-800 pl-2.5 text-base text-white sm:h-7 sm:text-[13px]"
                value={home?.id}
                onChange={(e) => {
                  setId(e.target.value);
                  if (path !== "/tenant") router.push("/tenant");
                }}
              >
                {homes.map((p) => (
                  <option key={p.id} value={p.id} className="text-ink">
                    {p.tenantName}
                  </option>
                ))}
              </select>
            </label>
            <Link href="/app" className="rounded-sm py-1.5 font-medium text-white hover:underline sm:py-0">
              Landlord view
            </Link>
          </div>
        </div>
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex h-15 max-w-2xl items-center gap-2.5 px-4">
            <Link href="/tenant" className="flex items-center gap-2.5 rounded-sm">
              <LogoMark />
              <span className="text-[17px] font-semibold text-ink">My home</span>
            </Link>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-2xl px-4 pt-6">
          {children}
        </main>
      </div>
    </TenantContext>
  );
}
