import type { ReactNode } from "react";
import { TenantShell } from "@/features/tenant/tenant-shell";

export default function Layout({ children }: { children: ReactNode }) {
  return <TenantShell>{children}</TenantShell>;
}
