import type { Metadata } from "next";
import { EarningsPage } from "@/components/waste/household/FamilyPages";

export const metadata: Metadata = { title: "Earnings | KlimateX Waste", description: "What your recycling has paid you." };

export default function Page() {
  return <EarningsPage />;
}
