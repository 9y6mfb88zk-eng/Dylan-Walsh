import type { Metadata } from "next";
import { IntelligenceView } from "@/features/intelligence/intelligence-view";

export const metadata: Metadata = { title: "Property intelligence" };

export default function Page() {
  return <IntelligenceView />;
}
