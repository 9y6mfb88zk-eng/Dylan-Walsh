import type { Metadata } from "next";
import { ContractorsView } from "@/features/contractors/contractors-view";

export const metadata: Metadata = { title: "Contractors" };

export default function Page() {
  return <ContractorsView />;
}
