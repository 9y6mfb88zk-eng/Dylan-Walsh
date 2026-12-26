import type { Metadata } from "next";
import { CaseDetail } from "@/features/maintenance/case-detail";

export const metadata: Metadata = { title: "Maintenance case" };

export default function Page() {
  return <CaseDetail />;
}
