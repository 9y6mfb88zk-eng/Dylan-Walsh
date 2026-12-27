import type { Metadata } from "next";
import { ReportForm } from "@/features/tenant/report-form";

export const metadata: Metadata = { title: "Report a problem" };

export default function Page() {
  return <ReportForm />;
}
