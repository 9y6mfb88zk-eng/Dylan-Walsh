"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { PortalShell } from "@/components/shell/portal-shell";
import { useToasts } from "@/lib/toasts";
import { chooseHome } from "@/server/account-actions";
import { useTenant } from "./tenant-context";

export function TenantShell({ homes, children }: { homes: { id: string; address: string }[]; children: ReactNode }) {
  const { s, homeId } = useTenant();
  const router = useRouter();
  const { track } = useToasts();
  return (
    <PortalShell home="/tenant" title="My home" me={s.me} notifications={s.notifications} now={s.now}>
      {homes.length > 1 ? (
        <label className="mb-5 flex flex-wrap items-center gap-2 text-sm">
          Showing
          <select
            className="control select-arrow w-auto!"
            value={homeId}
            onChange={(e) => {
              const id = e.target.value;
              void track(async () => {
                await chooseHome(id);
                router.push("/tenant");
                router.refresh();
              });
            }}
          >
            {homes.map((h) => (
              <option key={h.id} value={h.id}>
                {h.address}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {children}
    </PortalShell>
  );
}
