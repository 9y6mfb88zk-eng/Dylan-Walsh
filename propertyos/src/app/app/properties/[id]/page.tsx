import type { Metadata } from "next";
import { PropertyDetail } from "@/features/properties/property-detail";

export const metadata: Metadata = { title: "Property" };

export default function Page() {
  return <PropertyDetail />;
}
