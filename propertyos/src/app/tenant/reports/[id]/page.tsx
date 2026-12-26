import type { Metadata } from "next";
import { TenantReport } from "@/features/tenant/tenant-report";

export const metadata: Metadata = { title: "Your report" };

export default function Page() {
  return <TenantReport />;
}
