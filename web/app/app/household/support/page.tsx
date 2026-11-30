import type { Metadata } from "next";
import { SupportPage } from "@/components/waste/household/FamilyPages";

export const metadata: Metadata = { title: "Contact support | KlimateX Waste", description: "Ask KlimateX Waste for help with your recycling." };

export default function Page() {
  return <SupportPage />;
}
