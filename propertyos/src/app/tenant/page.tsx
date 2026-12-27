import type { Metadata } from "next";
import { TenantHome } from "@/features/tenant/tenant-home";

export const metadata: Metadata = { title: "My home" };

export default function Page() {
  return <TenantHome />;
}
