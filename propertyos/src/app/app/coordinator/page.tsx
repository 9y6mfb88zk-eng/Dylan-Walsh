import type { Metadata } from "next";
import { CoordinatorView } from "@/features/coordinator/coordinator-view";

export const metadata: Metadata = { title: "AI coordinator" };

export default function Page() {
  return <CoordinatorView />;
}
